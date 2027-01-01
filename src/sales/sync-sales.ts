import type { LocalDeviceAuthorization } from "@/devices/local-authorization";
import type { BackendClient } from "@/business/business-types";
import { salesStorage } from "./storage";
import type { Receipt } from "./sales-model";

/**
 * Sends every pending sales operation of this device, in order, applying review decisions.
 * Throws on the first failure; operations already sent stay sent.
 */
export async function pushPendingSales({
  client,
  business,
  authorization,
  currentAuthorization,
  device,
  actorId,
  onReviewQueueChange,
  onReceipt,
}: {
  client: BackendClient;
  business: { id: string };
  authorization: LocalDeviceAuthorization;
  currentAuthorization: LocalDeviceAuthorization;
  device: string;
  actorId: string;
  onReviewQueueChange: () => void;
  onReceipt: (receipt: Receipt, accountId?: string) => void;
}) {
  const [pending, snapshot] = await Promise.all([
    salesStorage.pending(business.id),
    salesStorage.readSnapshot(business.id),
  ]);
  let nextSnapshot = snapshot;
  for (const operation of pending) {
    let payload = operation.payload;
    const accountId = String(payload.localAccountId ?? "");
    let failure: Error | null = null;
    let paymentConflictRecorded = false;
    const reviewSource =
      operation.kind === "move_item"
        ? "item"
        : operation.kind === "prepared"
          ? "delivery"
          : operation.kind === "rename"
            ? "account"
            : operation.kind;
    const reviewCheck = await client.rpc("submit_business_operation_for_review", {
      p_business_id: business.id,
      p_operation_id: operation.operationId,
      p_device_id: operation.deviceId,
      p_actor_id: operation.actorId,
      p_source: reviewSource,
      p_payload: payload as unknown as import("@/backend/database-types").Json,
      p_recorded_at: operation.createdAt,
      p_authorization_id: operation.authorizationId ?? authorization?.authorizationId ?? null,
    });
    if (reviewCheck.error) failure = reviewCheck.error;
    const review = reviewCheck.data?.[0];
    if (!failure && review?.review_required) {
      if (review.status === "pending") {
        await salesStorage.updateOperation(operation.operationId, { status: "review" });
        onReviewQueueChange();
        continue;
      }
      if (review.status === "rejected") {
        await salesStorage.updateOperation(operation.operationId, { status: "rejected" });
        onReviewQueueChange();
        continue;
      }
      if (review.status === "applied") {
        await salesStorage.updateOperation(operation.operationId, { status: "sent" });
        continue;
      }
      if (review.status === "accepted" || review.status === "corrected") {
        if (
          currentAuthorization.status !== "authorized" ||
          currentAuthorization.expiresAt <= Date.now()
        ) {
          await salesStorage.updateOperation(operation.operationId, {
            status: "review",
            error:
              "Vuelve a preparar este celular para aplicar la operación conservada dentro de su vigencia.",
          });
          onReviewQueueChange();
          continue;
        }
        if (operation.deviceId !== device || operation.actorId !== actorId) {
          failure = new Error(
            "La operación aprobada debe sincronizarse desde el celular original.",
          );
        } else if (
          !review.approved_payload ||
          typeof review.approved_payload !== "object" ||
          Array.isArray(review.approved_payload)
        ) {
          failure = new Error("La operación aprobada no contiene datos válidos.");
        } else {
          payload = review.approved_payload as Record<string, string | number | boolean | null>;
          await salesStorage.updateOperation(operation.operationId, { payload });
        }
      }
    }
    if (failure) {
      await salesStorage.updateOperation(operation.operationId, {
        status: "failed",
        error: failure.message,
      });
      throw failure;
    }
    if (operation.kind === "cash_movement") {
      const { error } = await client.rpc("create_business_cash_movement", {
        p_operation_id: operation.operationId,
        p_business_id: business.id,
        p_register_id: String(payload.registerId),
        p_device_id: operation.deviceId,
        p_actor_id: operation.actorId,
        p_direction: String(payload.direction),
        p_amount: String(payload.amount),
        p_reason: String(payload.reason),
        p_recorded_at: operation.createdAt,
      });
      if (error) failure = error;
    } else if (operation.kind === "account") {
      const linked = payload.linkedFrom
        ? nextSnapshot?.paidAccounts.find(
            (item) =>
              item.id === String(payload.linkedFrom) ||
              item.serverId === String(payload.linkedFrom),
          )
        : null;
      const { data, error } = await client.rpc("create_business_account", {
        p_operation_id: operation.operationId,
        p_business_id: business.id,
        p_device_id: operation.deviceId,
        p_actor_id: operation.actorId,
        p_name: String(payload.name),
        p_service_mode: String(payload.serviceMode),
        p_linked_from: linked?.serverId ?? (payload.linkedFrom ? String(payload.linkedFrom) : null),
        p_table_id: payload.tableId ? String(payload.tableId) : null,
      });
      if (error) failure = error;
      else if (nextSnapshot) {
        nextSnapshot = {
          ...nextSnapshot,
          accounts: nextSnapshot.accounts.map((account) =>
            account.id === accountId ? { ...account, serverId: data.id } : account,
          ),
          accountIds: { ...nextSnapshot.accountIds, [accountId]: data.id },
          paidAccounts: nextSnapshot.paidAccounts.map((account) =>
            account.id === accountId ? { ...account, serverId: data.id } : account,
          ),
        };
        await salesStorage.writeSnapshot(nextSnapshot);
      }
    } else {
      const account =
        nextSnapshot?.accounts.find((candidate) => candidate.id === accountId) ??
        nextSnapshot?.paidAccounts.find((candidate) => candidate.id === accountId);
      const serverAccountId = String(
        payload.serverAccountId ?? account?.serverId ?? nextSnapshot?.accountIds?.[accountId] ?? "",
      );
      if (!serverAccountId) failure = new Error("La cuenta anterior aún no está sincronizada.");
      else if (operation.kind === "move_item") {
        const destinationLocalAccountId = String(payload.destinationLocalAccountId ?? "");
        const sourceItem = Object.values(nextSnapshot?.items ?? {})
          .flat()
          .find((candidate) => candidate.id === String(payload.localItemId));
        const destinationAccount = nextSnapshot?.accounts.find(
          (candidate) => candidate.id === destinationLocalAccountId,
        );
        const destinationServerId =
          destinationAccount?.serverId ??
          nextSnapshot?.accountIds?.[destinationLocalAccountId] ??
          "";
        if (!sourceItem?.serverId || !destinationServerId)
          failure = new Error("Sincroniza primero la cuenta y el producto que se van a separar.");
        else {
          const { error } = await client.rpc("move_business_account_item", {
            p_operation_id: operation.operationId,
            p_business_id: business.id,
            p_device_id: operation.deviceId,
            p_actor_id: operation.actorId,
            p_source_item_id: sourceItem.serverId,
            p_destination_account_id: destinationServerId,
            p_quantity: payload.quantity === null ? null : Number(payload.quantity),
          });
          if (error) failure = error;
        }
      } else if (operation.kind === "item") {
        if (typeof payload.recipeSnapshotKnown !== "boolean")
          failure = new Error(
            "Esta venta no conserva la captura de receta que conocía el celular; requiere revisión manual.",
          );
        else {
          const { data, error } = await client.rpc("add_business_account_item", {
            p_operation_id: operation.operationId,
            p_business_id: business.id,
            p_device_id: operation.deviceId,
            p_actor_id: operation.actorId,
            p_account_id: serverAccountId,
            p_product_id: String(payload.productId),
            p_quantity: payload.quantity === null ? null : Number(payload.quantity),
            p_amount: payload.amount === null ? null : String(payload.amount),
            p_delivered: Boolean(payload.delivered),
            p_recipe_id: payload.recipeId ? String(payload.recipeId) : null,
            p_recipe_version:
              payload.recipeVersion === null || payload.recipeVersion === undefined
                ? null
                : Number(payload.recipeVersion),
            p_recipe_snapshot_known: payload.recipeSnapshotKnown,
          });
          if (error) failure = error;
          else if (nextSnapshot) {
            nextSnapshot = {
              ...nextSnapshot,
              items: {
                ...nextSnapshot.items,
                [accountId]: (nextSnapshot.items[accountId] ?? []).map((item) =>
                  item.id === operation.operationId ? { ...item, serverId: data.id } : item,
                ),
              },
            };
            await salesStorage.writeSnapshot(nextSnapshot);
          }
        }
      } else if (operation.kind === "delivery" || operation.kind === "prepared") {
        const item = nextSnapshot?.items[accountId]?.find(
          (candidate) => candidate.id === String(payload.localItemId),
        );
        if (!item?.serverId) failure = new Error("El producto anterior aún no está sincronizado.");
        else {
          const rpc =
            operation.kind === "prepared"
              ? "mark_business_item_prepared"
              : "mark_business_item_delivered";
          const { error } = await client.rpc(rpc, {
            p_operation_id: operation.operationId,
            p_business_id: business.id,
            p_device_id: operation.deviceId,
            p_actor_id: operation.actorId,
            p_item_id: item.serverId,
            p_quantity: payload.quantity === null ? null : Number(payload.quantity),
            p_recorded_at: operation.createdAt,
          });
          if (error) failure = error;
        }
      } else if (operation.kind === "rename") {
        const { error } = await client.rpc("rename_business_account", {
          p_business_id: business.id,
          p_device_id: operation.deviceId,
          p_actor_id: operation.actorId,
          p_account_id: serverAccountId,
          p_name: String(payload.name),
        });
        if (error) failure = error;
      } else if (operation.kind === "cancel") {
        const { error } = await client.rpc("cancel_empty_business_account", {
          p_operation_id: operation.operationId,
          p_business_id: business.id,
          p_device_id: operation.deviceId,
          p_actor_id: operation.actorId,
          p_account_id: serverAccountId,
          p_reason: String(payload.reason),
        });
        if (error) failure = error;
      } else if (operation.kind === "refund") {
        const paymentId = String(payload.paymentId ?? nextSnapshot?.paymentIds?.[accountId] ?? "");
        if (!paymentId) failure = new Error("El cobro original aún no está sincronizado.");
        else {
          const localItemId = payload.localItemId ? String(payload.localItemId) : null;
          const item = localItemId
            ? Object.values(nextSnapshot?.items ?? {})
                .flat()
                .find(
                  (candidate) => candidate.id === localItemId || candidate.serverId === localItemId,
                )
            : null;
          const serverItemId = String(payload.serverItemId ?? item?.serverId ?? "") || null;
          if (localItemId && !serverItemId)
            failure = new Error("El producto original aún no está sincronizado.");
          else {
            const { error } = await client.rpc("create_business_refund", {
              p_operation_id: operation.operationId,
              p_business_id: business.id,
              p_device_id: operation.deviceId,
              p_actor_id: operation.actorId,
              p_payment_id: paymentId,
              p_item_id: serverItemId,
              p_quantity: payload.quantity === null ? null : Number(payload.quantity),
              p_reason: String(payload.reason),
              p_recorded_at: operation.createdAt,
            });
            if (error) failure = error;
            else {
              const { data: receiptData, error: receiptError } = await client.rpc(
                "get_business_receipt",
                { p_account_id: String(payload.serverAccountId ?? serverAccountId) },
              );
              if (receiptError) failure = receiptError;
              else if (nextSnapshot) {
                const parsed = receiptData as unknown as Receipt;
                nextSnapshot = {
                  ...nextSnapshot,
                  receipts: {
                    ...nextSnapshot.receipts,
                    [accountId]: { ...parsed, syncStatus: "sent" },
                  },
                };
                await salesStorage.writeSnapshot(nextSnapshot);
                onReceipt({ ...parsed, syncStatus: "sent" });
              }
            }
          }
        }
      } else if (operation.kind === "correction") {
        const paymentId = nextSnapshot?.paymentIds?.[accountId];
        if (!paymentId) failure = new Error("El cobro original aún no está sincronizado.");
        else {
          const { error } = await client.rpc("correct_business_payment", {
            p_operation_id: operation.operationId,
            p_business_id: business.id,
            p_device_id: operation.deviceId,
            p_actor_id: operation.actorId,
            p_payment_id: paymentId,
            p_received: String(payload.received),
            p_reason: String(payload.reason),
            p_recorded_at: operation.createdAt,
          });
          if (error) failure = error;
          else {
            const { data: receiptData, error: receiptError } = await client.rpc(
              "get_business_receipt",
              { p_account_id: serverAccountId },
            );
            if (receiptError) failure = receiptError;
            else if (nextSnapshot) {
              const parsed = receiptData as unknown as Receipt;
              nextSnapshot = {
                ...nextSnapshot,
                receipts: {
                  ...nextSnapshot.receipts,
                  [accountId]: { ...parsed, syncStatus: "sent" },
                },
              };
              await salesStorage.writeSnapshot(nextSnapshot);
              onReceipt({ ...parsed, syncStatus: "sent" });
            }
          }
        }
      } else if (operation.kind === "cancel_item") {
        const localItemId = String(payload.localItemId);
        const item = Object.values(nextSnapshot?.items ?? {})
          .flat()
          .find((candidate) => candidate.id === localItemId || candidate.serverId === localItemId);
        if (!item?.serverId) failure = new Error("El producto pagado aún no está sincronizado.");
        else {
          const { error } = await client.rpc("cancel_paid_business_item", {
            p_operation_id: operation.operationId,
            p_business_id: business.id,
            p_device_id: operation.deviceId,
            p_actor_id: operation.actorId,
            p_item_id: item.serverId,
            p_reason: String(payload.reason),
            p_recorded_at: operation.createdAt,
          });
          if (error) failure = error;
          else {
            const { data: receiptData, error: receiptError } = await client.rpc(
              "get_business_receipt",
              { p_account_id: serverAccountId },
            );
            if (receiptError) failure = receiptError;
            else if (nextSnapshot) {
              const parsed = receiptData as unknown as Receipt;
              nextSnapshot = {
                ...nextSnapshot,
                receipts: {
                  ...nextSnapshot.receipts,
                  [accountId]: { ...parsed, syncStatus: "sent" },
                },
              };
              await salesStorage.writeSnapshot(nextSnapshot);
              onReceipt({ ...parsed, syncStatus: "sent" });
            }
          }
        }
      } else {
        const { data: paymentData, error } = await client.rpc("pay_business_account", {
          p_operation_id: operation.operationId,
          p_business_id: business.id,
          p_device_id: operation.deviceId,
          p_actor_id: operation.actorId,
          p_account_id: serverAccountId,
          p_received: String(payload.received),
          p_recorded_at: operation.createdAt,
        });
        if (error) {
          failure = error;
          const conflict = await client.rpc("record_business_account_payment_conflict", {
            p_operation_id: operation.operationId,
            p_business_id: business.id,
            p_device_id: operation.deviceId,
            p_actor_id: operation.actorId,
            p_account_id: serverAccountId,
            p_received: String(payload.received),
          });
          if (!conflict.error) {
            paymentConflictRecorded = true;
            await salesStorage.updateOperation(operation.operationId, {
              status: "review",
              error: "Cobro de esta cuenta en conflicto: requiere conciliación.",
            });
            onReviewQueueChange();
          }
        } else {
          const { data: receiptData, error: receiptError } = await client.rpc(
            "get_business_receipt",
            { p_account_id: serverAccountId },
          );
          if (receiptError) failure = receiptError;
          else if (nextSnapshot && account) {
            const parsed = receiptData as unknown as Receipt;
            const paid = nextSnapshot.paidAccounts.filter((item) => item.id !== accountId);
            nextSnapshot = {
              ...nextSnapshot,
              paidAccounts: [
                {
                  id: accountId,
                  serverId: serverAccountId,
                  name: account.name,
                  paid_at: parsed.paidAt,
                },
                ...paid,
              ],
              paymentIds: { ...nextSnapshot.paymentIds, [accountId]: paymentData.id },
              receipts: {
                ...nextSnapshot.receipts,
                [accountId]: { ...parsed, syncStatus: "sent" },
              },
            };
            await salesStorage.writeSnapshot(nextSnapshot);
            onReceipt({ ...parsed, syncStatus: "sent" }, serverAccountId);
          }
        }
      }
    }
    if (paymentConflictRecorded) continue;
    if (failure) {
      await salesStorage.updateOperation(operation.operationId, {
        status: "failed",
        error: failure.message,
      });
      throw failure;
    }
    if (
      review?.review_required &&
      (review.status === "accepted" || review.status === "corrected")
    ) {
      const { error: reviewCompleteError } = await client.rpc(
        "complete_business_unverified_operation",
        {
          p_business_id: business.id,
          p_operation_id: operation.operationId,
          p_reason: "Aplicada tras sincronización manual del celular original",
        },
      );
      if (reviewCompleteError) {
        await salesStorage.updateOperation(operation.operationId, {
          status: "failed",
          error: reviewCompleteError.message,
        });
        throw reviewCompleteError;
      }
      onReviewQueueChange();
    }
    await salesStorage.updateOperation(operation.operationId, {
      status: "sent",
      error: undefined,
    });
  }
}
