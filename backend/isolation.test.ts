import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import type { Database, Json } from "../src/backend/database.types.ts";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NOMOS_TEST_URL!;
const key = process.env.NOMOS_TEST_PUBLIC_KEY!;
const client = () =>
  createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

test("an authenticated person creates and reads a synthetic operation for their business", async (t) => {
  const person = client();
  const email = `nomos-${randomUUID()}@example.test`;
  const password = `Local-${randomUUID()}!`;
  const signup = await person.auth.signUp({ email, password });
  assert.equal(signup.error, null);
  await person.auth.signOut();
  const login = await person.auth.signInWithPassword({ email, password });
  assert.equal(login.error, null);
  const business = await person.rpc("create_test_business", { p_name: "Negocio sintético A" });
  assert.equal(
    business.error?.code ?? null,
    null,
    "server creates a business for its authenticated member",
  );
  const businessId = business.data;
  assert.ok(businessId);
  const owner = await person
    .from("business_members")
    .select("permissions")
    .eq("business_id", businessId)
    .single();
  assert.ok(owner.data);
  assert.equal((owner.data.permissions as Record<string, boolean>)["devices.authorize"], true);
  await t.test(
    "business setup preserves module dependencies, exact catalog prices and explicit permissions",
    async () => {
      const setup = await person.rpc("update_business_setup", {
        p_business_id: businessId,
        p_name: "Negocio con reglas",
        p_accent: "ciruela",
        p_currency: "USD",
        p_locale: "es-CO",
        p_time_zone: "America/Bogota",
        p_day_start: "04:00:00",
        p_enabled_modules: ["pedidos", "mesas", "gastos"],
      });
      assert.equal(setup.error, null);
      assert.equal(
        (
          await person.rpc("update_business_cash_entry_mode", {
            p_business_id: businessId,
            p_mode: "exact",
          })
        ).error,
        null,
      );
      const row = await person
        .from("test_businesses")
        .select(
          "accent,currency,locale,time_zone,operational_day_start,enabled_modules,cash_entry_mode",
        )
        .eq("id", businessId)
        .single();
      assert.deepEqual(row.data, {
        accent: "ciruela",
        currency: "USD",
        locale: "es-CO",
        time_zone: "America/Bogota",
        operational_day_start: "04:00:00",
        enabled_modules: ["pedidos", "mesas", "gastos"],
        cash_entry_mode: "exact",
      });
      assert.equal(
        (
          await person.rpc("update_business_setup", {
            p_business_id: businessId,
            p_name: "Negocio con reglas",
            p_accent: "ciruela",
            p_currency: "USD",
            p_locale: "es-CO",
            p_time_zone: "America/Bogota",
            p_day_start: "04:00:00",
            p_enabled_modules: ["pedidos", "mesas"],
          })
        ).error,
        null,
        "module deactivation is safe before any device is prepared",
      );
      assert.ok(
        (
          await person.rpc("update_business_setup", {
            p_business_id: businessId,
            p_name: "Inválido",
            p_accent: "menta",
            p_currency: "USD",
            p_locale: "es-CO",
            p_time_zone: "America/Bogota",
            p_day_start: "00:00:00",
            p_enabled_modules: ["mesas"],
          })
        ).error,
        "Mesas cannot be enabled without Pedidos",
      );

      const product = await person.rpc("save_business_product", {
        p_business_id: businessId,
        p_product_id: null,
        p_name: "Precio preciso",
        p_price_minor_units: "9007199254740993",
        p_sale_mode: "amount",
        p_active: true,
      });
      assert.equal(product.error, null);
      const savedProduct = await person
        .from("business_products")
        .select("price_minor_units,sale_mode")
        .eq("id", product.data!)
        .single();
      assert.equal(String(savedProduct.data?.price_minor_units), "9007199254740993");
      assert.equal(savedProduct.data?.sale_mode, "amount");

      const deviceId = randomUUID();
      const turnEnd = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
      const authorization = await person.rpc("prepare_business_device", {
        p_business_id: businessId,
        p_device_id: deviceId,
        p_name: "Mostrador Android",
        p_user_ids: [login.data.user!.id],
        p_turn_ends_at: turnEnd,
      });
      const secondDeviceId = randomUUID();
      const secondDeviceAuthorization = await person.rpc("prepare_business_device", {
        p_business_id: businessId,
        p_device_id: secondDeviceId,
        p_name: "Segundo mostrador",
        p_user_ids: [login.data.user!.id],
        p_turn_ends_at: turnEnd,
      });
      assert.equal(authorization.error, null);
      assert.equal(secondDeviceAuthorization.error, null);
      const pendingConfigDevices = await person.rpc("list_business_device_sync_status", {
        p_business_id: businessId,
      });
      assert.deepEqual(pendingConfigDevices.data?.map((row) => row.name).sort(), [
        "Mostrador Android",
        "Segundo mostrador",
      ]);
      const sensitiveUpdate = await person.rpc("update_business_configuration", {
        p_business_id: businessId,
        p_name: "Negocio con reglas",
        p_accent: "ciruela",
        p_currency: "USD",
        p_locale: "es-CO",
        p_time_zone: "America/Guayaquil",
        p_day_start: "04:00:00",
        p_enabled_modules: ["pedidos", "mesas", "gastos"],
        p_margin_hours: 12,
        p_hard_limit_hours: 72,
        p_cash_mode: "exact",
        p_counter_timing: "after_service",
        p_takeout_timing: "after_service",
        p_refund_mode: "disabled",
        p_counter_service_tracking: true,
        p_takeout_service_tracking: true,
      });
      assert.equal(
        sensitiveUpdate.error?.code,
        "55000",
        sensitiveUpdate.error?.message ??
          "sensitive configuration waits for every prepared phone to sync",
      );
      assert.equal(
        (
          await person.rpc("update_offline_authorization_limits", {
            p_business_id: businessId,
            p_margin_hours: 14,
            p_hard_limit_hours: 72,
          })
        ).error?.code,
        "55000",
        "offline authorization limits reuse the same device-sync barrier",
      );
      assert.equal(
        (
          await person.rpc("update_business_payment_timing", {
            p_business_id: businessId,
            p_service_mode: "counter",
            p_timing: "before_service",
          })
        ).error?.code,
        "55000",
        "legacy payment-timing updates lock and check the same barrier",
      );
      assert.equal(
        (
          await person.rpc("update_business_cash_entry_mode", {
            p_business_id: businessId,
            p_mode: "received",
          })
        ).error?.code,
        "55000",
      );
      assert.equal(
        (
          await person.rpc("update_business_refund_mode", {
            p_business_id: businessId,
            p_mode: "total_only",
          })
        ).error?.code,
        "55000",
      );
      assert.equal(
        (
          await person.rpc("update_business_sales_rules", {
            p_business_id: businessId,
            p_cash_mode: "received",
            p_counter_timing: "before_service",
            p_takeout_timing: "after_service",
            p_refund_mode: "total_only",
          })
        ).error?.code,
        "55000",
      );
      assert.ok(authorization.data);
      assert.deepEqual(authorization.data.authorized_user_ids, [login.data.user!.id]);
      assert.equal(authorization.data.status, "authorized");
      assert.equal(
        (authorization.data.authorization_snapshot as { business: { currency: string } }).business
          .currency,
        "USD",
      );
      assert.equal(
        (authorization.data.authorization_snapshot as { resources: { scope: string } }).resources
          .scope,
        "business",
      );
      assert.ok(
        Date.parse(authorization.data.expires_at) > Date.parse(turnEnd),
        "the 12-hour margin extends the shift",
      );
      const cash = await person.rpc("open_business_cash", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_opening_amount: "5000",
        p_participating_device_ids: [deviceId, secondDeviceId],
      });
      assert.equal(cash.error, null);
      assert.equal(
        (await person.rpc("get_open_business_cash", { p_business_id: businessId })).data?.[0].id,
        cash.data?.id,
      );
      assert.equal(
        (await person.rpc("list_cash_participant_devices", { p_business_id: businessId })).data?.[0]
          .device_id,
        deviceId,
      );
      const accountOperationId = randomUUID();
      const account = await person.rpc("create_business_account", {
        p_operation_id: accountOperationId,
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_name: "Mostrador",
        p_service_mode: "counter",
      });
      assert.equal(account.error, null);
      const saleOperationId = randomUUID();
      const saleItem = await person.rpc("add_business_account_item", {
        p_operation_id: saleOperationId,
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_account_id: account.data!.id,
        p_product_id: product.data!,
        p_quantity: null,
        p_amount: "2000",
        p_delivered: false,
      });
      assert.equal(saleItem.error, null, "amount-based bread is sold without a physical quantity");
      assert.equal(saleItem.data?.line_total_minor_units, "2000");
      const delivery = await person.rpc("mark_business_item_delivered", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_item_id: saleItem.data!.id,
      });
      assert.equal(delivery.error, null, "a pending product can be marked delivered later");
      assert.equal(delivery.data?.service_status, "delivered");
      const accountSnapshot = await person.rpc("get_business_device_snapshot", {
        p_business_id: businessId,
        p_device_id: deviceId,
      });
      const openAccounts = (
        accountSnapshot.data as {
          snapshot: { openAccounts: { id: string; items: { product_name: string }[] }[] };
        }
      ).snapshot.openAccounts;
      assert.equal(
        openAccounts.find((item) => item.id === account.data!.id)?.items[0]?.product_name,
        "Precio preciso",
        "prepared devices receive open accounts with their line items",
      );
      assert.equal(
        (accountSnapshot.data as { snapshot: { openCash: { id: string } } }).snapshot.openCash.id,
        cash.data!.id,
        "prepared devices receive the open cash register",
      );
      assert.ok(
        (
          await person.rpc("pay_business_account", {
            p_operation_id: randomUUID(),
            p_business_id: businessId,
            p_device_id: deviceId,
            p_actor_id: login.data.user!.id,
            p_account_id: account.data!.id,
            p_received: "5000",
          })
        ).error,
        "exact mode rejects extra cash rather than bypassing its business setting",
      );
      const insufficient = await person.rpc("pay_business_account", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_account_id: account.data!.id,
        p_received: "1999",
      });
      assert.ok(insufficient.error, "insufficient cash cannot confirm a payment");
      const paymentOperationId = randomUUID();
      const paymentRecordedAt = new Date().toISOString();
      const payment = await person.rpc("pay_business_account", {
        p_operation_id: paymentOperationId,
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_account_id: account.data!.id,
        p_received: "2000",
        p_recorded_at: paymentRecordedAt,
      });
      assert.equal(payment.error, null);
      assert.deepEqual(
        {
          total: payment.data?.total_minor_units,
          received: payment.data?.received_minor_units,
          change: payment.data?.change_minor_units,
        },
        { total: "2000", received: "2000", change: "0" },
      );
      assert.equal(
        (
          await person.rpc("pay_business_account", {
            p_operation_id: paymentOperationId,
            p_business_id: businessId,
            p_device_id: deviceId,
            p_actor_id: login.data.user!.id,
            p_account_id: account.data!.id,
            p_received: "2000",
            p_recorded_at: paymentRecordedAt,
          })
        ).error,
        null,
        "retry does not create a second payment",
      );
      const receipt = await person.rpc("get_business_receipt", { p_account_id: account.data!.id });
      assert.equal(receipt.error, null);
      assert.equal(
        (receipt.data as { payment: { change_minor_units: string } }).payment.change_minor_units,
        "0",
      );
      assert.ok(
        (receipt.data as { paidAt: string }).paidAt,
        "reissued receipts retain the original payment time",
      );
      assert.ok(
        (
          await person
            .from("test_businesses")
            .select("first_amount_at")
            .eq("id", businessId)
            .single()
        ).data?.first_amount_at,
      );
      const linkedAccount = await person.rpc("create_business_account", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_name: "Mostrador · continuación",
        p_service_mode: "counter",
        p_linked_from: account.data!.id,
      });
      assert.equal(
        linkedAccount.error,
        null,
        "new consumption gets a linked account after payment",
      );
      assert.equal((receipt.data as { account: { status: string } }).account.status, "paid");
      const latestSnapshot = await person.rpc("get_business_device_snapshot", {
        p_business_id: businessId,
        p_device_id: deviceId,
      });
      const latest = latestSnapshot.data as { revision: number; snapshot: Json };
      assert.equal(
        (
          await person.rpc("acknowledge_business_device_sync", {
            p_business_id: businessId,
            p_device_id: deviceId,
            p_revision: latest.revision,
            p_snapshot: latest.snapshot,
          })
        ).error,
        null,
      );
      const secondLatestSnapshot = await person.rpc("get_business_device_snapshot", {
        p_business_id: businessId,
        p_device_id: secondDeviceId,
      });
      const secondLatest = secondLatestSnapshot.data as { revision: number; snapshot: Json };
      assert.equal(
        (
          await person.rpc("acknowledge_business_device_sync", {
            p_business_id: businessId,
            p_device_id: secondDeviceId,
            p_revision: secondLatest.revision,
            p_snapshot: secondLatest.snapshot,
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await person.rpc("update_business_cash_entry_mode", {
            p_business_id: businessId,
            p_mode: "received",
          })
        ).error,
        null,
      );
      const cashModeSnapshot = await person.rpc("get_business_device_snapshot", {
        p_business_id: businessId,
        p_device_id: deviceId,
      });
      const cashModeLatest = cashModeSnapshot.data as { revision: number; snapshot: Json };
      assert.equal(
        (
          await person.rpc("acknowledge_business_device_sync", {
            p_business_id: businessId,
            p_device_id: deviceId,
            p_revision: cashModeLatest.revision,
            p_snapshot: cashModeLatest.snapshot,
          })
        ).error,
        null,
      );
      const secondCashModeSnapshot = await person.rpc("get_business_device_snapshot", {
        p_business_id: businessId,
        p_device_id: secondDeviceId,
      });
      const secondCashModeLatest = secondCashModeSnapshot.data as {
        revision: number;
        snapshot: Json;
      };
      assert.equal(
        (
          await person.rpc("acknowledge_business_device_sync", {
            p_business_id: businessId,
            p_device_id: secondDeviceId,
            p_revision: secondCashModeLatest.revision,
            p_snapshot: secondCashModeLatest.snapshot,
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await person.rpc("update_business_payment_timing", {
            p_business_id: businessId,
            p_service_mode: "counter",
            p_timing: "before_service",
          })
        ).error,
        null,
      );
      const beforeServiceAccount = await person.rpc("create_business_account", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_name: "Cobro antes de entregar",
        p_service_mode: "counter",
      });
      assert.equal(beforeServiceAccount.error, null);
      const beforeServiceItem = await person.rpc("add_business_account_item", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_account_id: beforeServiceAccount.data!.id,
        p_product_id: product.data!,
        p_quantity: null,
        p_amount: "2000",
        p_delivered: false,
      });
      assert.equal(beforeServiceItem.error, null);
      assert.ok(
        (
          await person.rpc("mark_business_item_delivered", {
            p_operation_id: randomUUID(),
            p_business_id: businessId,
            p_device_id: deviceId,
            p_actor_id: login.data.user!.id,
            p_item_id: beforeServiceItem.data!.id,
          })
        ).error,
        "before-service mode blocks delivery before payment",
      );
      const beforeServicePayment = await person.rpc("pay_business_account", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_account_id: beforeServiceAccount.data!.id,
        p_received: "2000",
      });
      assert.equal(beforeServicePayment.error, null);
      assert.equal(
        (
          await person.rpc("mark_business_item_delivered", {
            p_operation_id: randomUUID(),
            p_business_id: businessId,
            p_device_id: deviceId,
            p_actor_id: login.data.user!.id,
            p_item_id: beforeServiceItem.data!.id,
          })
        ).error,
        null,
        "the paid account can finish service afterward",
      );
      const receivedAccount = await person.rpc("create_business_account", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_name: "Mostrador con cambio",
        p_service_mode: "takeout",
        p_linked_from: account.data!.id,
      });
      assert.equal(receivedAccount.error, null);
      const receivedItem = await person.rpc("add_business_account_item", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_account_id: receivedAccount.data!.id,
        p_product_id: product.data!,
        p_quantity: null,
        p_amount: "2000",
        p_delivered: true,
      });
      assert.equal(receivedItem.error, null);
      const changePayment = await person.rpc("pay_business_account", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_account_id: receivedAccount.data!.id,
        p_received: "5000",
      });
      assert.deepEqual(
        {
          total: changePayment.data?.total_minor_units,
          received: changePayment.data?.received_minor_units,
          change: changePayment.data?.change_minor_units,
        },
        { total: "2000", received: "5000", change: "3000" },
      );
      const refundSetupSnapshot = await person.rpc("get_business_device_snapshot", {
        p_business_id: businessId,
        p_device_id: deviceId,
      });
      const refundSetupLatest = refundSetupSnapshot.data as { revision: number; snapshot: Json };
      assert.equal(
        (
          await person.rpc("acknowledge_business_device_sync", {
            p_business_id: businessId,
            p_device_id: deviceId,
            p_revision: refundSetupLatest.revision,
            p_snapshot: refundSetupLatest.snapshot,
          })
        ).error,
        null,
      );
      const secondRefundSetupSnapshot = await person.rpc("get_business_device_snapshot", {
        p_business_id: businessId,
        p_device_id: secondDeviceId,
      });
      const secondRefundSetupLatest = secondRefundSetupSnapshot.data as {
        revision: number;
        snapshot: Json;
      };
      assert.equal(
        (
          await person.rpc("acknowledge_business_device_sync", {
            p_business_id: businessId,
            p_device_id: secondDeviceId,
            p_revision: secondRefundSetupLatest.revision,
            p_snapshot: secondRefundSetupLatest.snapshot,
          })
        ).error,
        null,
      );
      const disabledCancellation = await person.rpc("cancel_paid_business_item", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_item_id: receivedItem.data!.id,
        p_reason: "Cancelar sin permiso de devolución",
      });
      assert.match(
        disabledCancellation.error?.message ?? "",
        /deshabilita reembolsos/,
        "disabled refunds explain why a paid product cannot be cancelled",
      );
      assert.equal(
        (
          await person.rpc("update_business_refund_mode", {
            p_business_id: businessId,
            p_mode: "total_only",
          })
        ).error,
        null,
      );
      const noItemRefund = await person.rpc("create_business_refund", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_payment_id: changePayment.data!.id,
        p_item_id: receivedItem.data!.id,
        p_quantity: null,
        p_reason: "Configuración solo permite total",
      });
      assert.ok(noItemRefund.error, "total-only setting rejects a line refund");
      assert.ok(
        (
          await person.rpc("cancel_paid_business_item", {
            p_operation_id: randomUUID(),
            p_business_id: businessId,
            p_device_id: deviceId,
            p_actor_id: login.data.user!.id,
            p_item_id: receivedItem.data!.id,
            p_reason: "Sin reembolso",
          })
        ).error,
        "cannot cancel a paid product before its refund",
      );
      const refundOperationId = randomUUID();
      const refundRecordedAt = new Date(Date.now() - 60_000).toISOString();
      const refund = await person.rpc("create_business_refund", {
        p_operation_id: refundOperationId,
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_payment_id: changePayment.data!.id,
        p_item_id: null,
        p_quantity: null,
        p_reason: "Cliente devolvió el pedido",
        p_recorded_at: refundRecordedAt,
      });
      assert.equal(refund.error, null);
      assert.equal(
        refund.data?.amount_minor_units,
        "2000",
        "net refund is the paid total, not the tendered cash",
      );
      assert.equal(
        refund.data?.register_id,
        cash.data!.id,
        "refund leaves through the currently open register",
      );
      assert.equal(refund.data?.device_id, deviceId, "refund retains the originating device");
      assert.equal(
        Date.parse(refund.data!.recorded_at),
        Date.parse(refundRecordedAt),
        "offline operation time survives synchronization",
      );
      assert.ok(
        Date.parse(refund.data!.created_at) > Date.parse(refundRecordedAt),
        "server receipt time remains separately recorded",
      );
      const cancellationOperationId = randomUUID();
      const cancellationRecordedAt = new Date(Date.now() - 60_000).toISOString();
      const cancellation = await person.rpc("cancel_paid_business_item", {
        p_operation_id: cancellationOperationId,
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_item_id: receivedItem.data!.id,
        p_reason: "Cliente devolvió el producto",
        p_recorded_at: cancellationRecordedAt,
      });
      assert.equal(cancellation.error, null);
      assert.equal(
        (
          await person.rpc("cancel_paid_business_item", {
            p_operation_id: cancellationOperationId,
            p_business_id: businessId,
            p_device_id: deviceId,
            p_actor_id: login.data.user!.id,
            p_item_id: receivedItem.data!.id,
            p_reason: "Cliente devolvió el producto",
            p_recorded_at: cancellationRecordedAt,
          })
        ).data?.id,
        cancellation.data?.id,
        "retry does not duplicate a cancellation",
      );
      assert.equal(
        (
          await person.rpc("create_business_refund", {
            p_operation_id: refundOperationId,
            p_business_id: businessId,
            p_device_id: deviceId,
            p_actor_id: login.data.user!.id,
            p_payment_id: changePayment.data!.id,
            p_item_id: null,
            p_quantity: null,
            p_reason: "Cliente devolvió el pedido",
            p_recorded_at: refundRecordedAt,
          })
        ).data?.id,
        refund.data?.id,
        "retry reuses one physical cash outflow",
      );
      assert.ok(
        (
          await person.rpc("create_business_refund", {
            p_operation_id: randomUUID(),
            p_business_id: businessId,
            p_device_id: deviceId,
            p_actor_id: login.data.user!.id,
            p_payment_id: changePayment.data!.id,
            p_item_id: null,
            p_quantity: null,
            p_reason: "Duplicado",
          })
        ).error,
        "cannot refund more than the amount paid",
      );
      const correction = await person.rpc("correct_business_payment", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_payment_id: changePayment.data!.id,
        p_received: "6000",
        p_reason: "Se capturó mal el efectivo recibido",
      });
      assert.equal(correction.error, null);
      const correctedReceipt = await person.rpc("get_business_receipt", {
        p_account_id: receivedAccount.data!.id,
      });
      assert.equal(
        (correctedReceipt.data as { payment: { received_minor_units: string } }).payment
          .received_minor_units,
        "5000",
        "record correction does not overwrite the original or issue cash",
      );
      const auditedReceipt = correctedReceipt.data as {
        refunds: { id: string; actor: string; permission: string; device_id: string }[];
        corrections: {
          received_minor_units: string;
          actor: string;
          permission: string;
          device_id: string;
        }[];
      };
      assert.equal(auditedReceipt.refunds.length, 1);
      assert.equal(auditedReceipt.refunds[0].actor, login.data.user!.email);
      assert.equal(auditedReceipt.refunds[0].permission, "cash.collect");
      assert.equal(auditedReceipt.refunds[0].device_id, deviceId);
      assert.equal(auditedReceipt.corrections[0].received_minor_units, "6000");
      assert.equal(auditedReceipt.corrections[0].actor, login.data.user!.email);
      assert.equal(auditedReceipt.corrections[0].permission, "cash.collect");
      assert.equal(auditedReceipt.corrections[0].device_id, deviceId);
      const afterRefundSnapshot = await person.rpc("get_business_device_snapshot", {
        p_business_id: businessId,
        p_device_id: deviceId,
      });
      const afterRefundLatest = afterRefundSnapshot.data as { revision: number; snapshot: Json };
      assert.equal(
        (
          await person.rpc("acknowledge_business_device_sync", {
            p_business_id: businessId,
            p_device_id: deviceId,
            p_revision: afterRefundLatest.revision,
            p_snapshot: afterRefundLatest.snapshot,
          })
        ).error,
        null,
      );
      const secondAfterRefundSnapshot = await person.rpc("get_business_device_snapshot", {
        p_business_id: businessId,
        p_device_id: secondDeviceId,
      });
      const secondAfterRefundLatest = secondAfterRefundSnapshot.data as {
        revision: number;
        snapshot: Json;
      };
      assert.equal(
        (
          await person.rpc("acknowledge_business_device_sync", {
            p_business_id: businessId,
            p_device_id: secondDeviceId,
            p_revision: secondAfterRefundLatest.revision,
            p_snapshot: secondAfterRefundLatest.snapshot,
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await person.rpc("update_business_refund_mode", {
            p_business_id: businessId,
            p_mode: "total_and_items",
          })
        ).error,
        null,
      );
      const quantityProduct = await person.rpc("save_business_product", {
        p_business_id: businessId,
        p_product_id: null,
        p_name: "Café por unidad",
        p_price_minor_units: "500",
        p_sale_mode: "quantity",
        p_active: true,
      });
      assert.equal(quantityProduct.error, null);
      const quantityAccount = await person.rpc("create_business_account", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_name: "Devolución parcial",
        p_service_mode: "takeout",
      });
      const quantityItem = await person.rpc("add_business_account_item", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_account_id: quantityAccount.data!.id,
        p_product_id: quantityProduct.data!,
        p_quantity: 3,
        p_amount: null,
        p_delivered: true,
      });
      const quantityPayment = await person.rpc("pay_business_account", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_account_id: quantityAccount.data!.id,
        p_received: "1500",
      });
      assert.equal(quantityPayment.error, null);
      const partialRefund = await person.rpc("create_business_refund", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_payment_id: quantityPayment.data!.id,
        p_item_id: quantityItem.data!.id,
        p_quantity: 2,
        p_reason: "Dos unidades devueltas",
      });
      assert.equal(partialRefund.data?.amount_minor_units, "1000");
      assert.ok(
        (
          await person.rpc("create_business_refund", {
            p_operation_id: randomUUID(),
            p_business_id: businessId,
            p_device_id: deviceId,
            p_actor_id: login.data.user!.id,
            p_payment_id: quantityPayment.data!.id,
            p_item_id: quantityItem.data!.id,
            p_quantity: 2,
            p_reason: "Supera las unidades restantes",
          })
        ).error,
        "partial refunds cannot exceed unrefunded quantity",
      );
      const remainderRefund = await person.rpc("create_business_refund", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_payment_id: quantityPayment.data!.id,
        p_item_id: null,
        p_quantity: null,
        p_reason: "Se devuelve el resto",
      });
      assert.equal(
        remainderRefund.data?.amount_minor_units,
        "500",
        "total refund uses the remaining paid amount only",
      );
      const conflictAccount = await person.rpc("create_business_account", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_name: "Reembolsos offline",
        p_service_mode: "takeout",
      });
      const conflictItem = await person.rpc("add_business_account_item", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_account_id: conflictAccount.data!.id,
        p_product_id: quantityProduct.data!,
        p_quantity: 3,
        p_amount: null,
        p_delivered: true,
      });
      const conflictPayment = await person.rpc("pay_business_account", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_account_id: conflictAccount.data!.id,
        p_received: "1500",
      });
      assert.equal(
        (
          await person.rpc("create_business_refund", {
            p_operation_id: randomUUID(),
            p_business_id: businessId,
            p_device_id: deviceId,
            p_actor_id: login.data.user!.id,
            p_payment_id: conflictPayment.data!.id,
            p_item_id: conflictItem.data!.id,
            p_quantity: 1,
            p_reason: "Primera devolución offline",
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await person.rpc("create_business_refund", {
            p_operation_id: randomUUID(),
            p_business_id: businessId,
            p_device_id: secondDeviceId,
            p_actor_id: login.data.user!.id,
            p_payment_id: conflictPayment.data!.id,
            p_item_id: conflictItem.data!.id,
            p_quantity: 1,
            p_reason: "Segunda devolución offline",
          })
        ).error,
        null,
      );
      const conflictReceipt = await person.rpc("get_business_receipt", {
        p_account_id: conflictAccount.data!.id,
      });
      const conflictingRefunds = (
        conflictReceipt.data as { refunds: { needs_review: boolean; device_id: string }[] }
      ).refunds;
      assert.equal(
        conflictingRefunds.every((row) => row.needs_review),
        true,
        "refunds originating from different devices are flagged for human review",
      );
      assert.deepEqual(
        new Set(conflictingRefunds.map((row) => row.device_id)),
        new Set([deviceId, secondDeviceId]),
      );
      const refundReviewQueue = await person.rpc("list_business_refund_review_queue", {
        p_business_id: businessId,
      });
      assert.equal(
        refundReviewQueue.data?.length,
        1,
        "cross-device refund conflicts enter the review queue",
      );
      const duplicateOperationId = refundReviewQueue.data![0].refunds as { operation_id: string }[];
      assert.equal(
        (
          await person.rpc("review_business_refund_conflict", {
            p_business_id: businessId,
            p_payment_id: conflictPayment.data!.id,
            p_outcome: "duplicate",
            p_duplicate_operation_id: duplicateOperationId[0].operation_id,
            p_reason: "Un solo reembolso físico",
          })
        ).error,
        null,
      );
      assert.equal(
        (await person.rpc("list_business_refund_review_queue", { p_business_id: businessId })).data
          ?.length,
        0,
        "review removes the conflict from the active queue",
      );
      const refundHistory = await person.rpc("list_business_refund_review_history", {
        p_business_id: businessId,
      });
      assert.equal(refundHistory.data?.[0].outcome, "duplicate");
      assert.equal(refundHistory.data?.[0].permission, "operations.review");
      assert.equal(
        (await person.rpc("get_business_receipt", { p_account_id: conflictAccount.data!.id }))
          .error,
        null,
        "both original refund records remain readable after review",
      );
      const emptyAccount = await person.rpc("create_business_account", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_name: "Cuenta sin cobro",
        p_service_mode: "takeout",
      });
      assert.equal(emptyAccount.error, null);
      const cancelled = await person.rpc("cancel_empty_business_account", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_account_id: emptyAccount.data!.id,
        p_reason: "El cliente se retiró antes de pedir",
      });
      assert.equal(cancelled.error, null);
      assert.equal(
        cancelled.data?.status,
        "cancelled",
        "an empty account can close without creating a payment",
      );
      assert.equal(cancelled.data?.cancellation_reason, "El cliente se retiró antes de pedir");
      const stillOpenItem = await person.rpc("add_business_account_item", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_account_id: linkedAccount.data!.id,
        p_product_id: product.data!,
        p_quantity: null,
        p_amount: "2000",
        p_delivered: true,
      });
      assert.equal(stillOpenItem.error, null);
      const entryOperationId = randomUUID();
      const entryRecordedAt = new Date().toISOString();
      const cashEntry = await person.rpc("create_business_cash_movement", {
        p_operation_id: entryOperationId,
        p_business_id: businessId,
        p_register_id: cash.data!.id,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_direction: "in",
        p_amount: "1000",
        p_reason: "Añadir cambio",
        p_recorded_at: entryRecordedAt,
      });
      assert.equal(cashEntry.error, null);
      assert.equal(cashEntry.data?.time_zone_at_operation, "America/Bogota");
      assert.equal(cashEntry.data?.day_start_at_operation, "04:00:00");
      assert.equal(
        cashEntry.data?.operational_day,
        new Date(Date.parse(entryRecordedAt) - 9 * 60 * 60_000).toISOString().slice(0, 10),
      );
      assert.equal(
        (
          await person.rpc("create_business_cash_movement", {
            p_operation_id: entryOperationId,
            p_business_id: businessId,
            p_register_id: cash.data!.id,
            p_device_id: deviceId,
            p_actor_id: login.data.user!.id,
            p_direction: "in",
            p_amount: "1000",
            p_reason: "Añadir cambio",
            p_recorded_at: entryRecordedAt,
          })
        ).data?.id,
        cashEntry.data?.id,
        "retry does not count a movement twice",
      );
      assert.equal(
        (
          await person.rpc("create_business_cash_movement", {
            p_operation_id: randomUUID(),
            p_business_id: businessId,
            p_register_id: cash.data!.id,
            p_device_id: secondDeviceId,
            p_actor_id: login.data.user!.id,
            p_direction: "out",
            p_amount: "500",
            p_reason: "Retirar cambio",
          })
        ).error,
        null,
      );
      const cashSummary = await person.rpc("get_business_cash_summary", {
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
      });
      assert.equal(
        (cashSummary.data as { expected_amount_minor_units: string }).expected_amount_minor_units,
        "10500",
        "a reviewed duplicate remains in history but is excluded from net cash",
      );
      assert.equal(
        (
          await person.rpc("review_business_refund_conflict", {
            p_business_id: businessId,
            p_payment_id: conflictPayment.data!.id,
            p_outcome: "two_returns",
            p_duplicate_operation_id: null,
            p_reason: "Confirmadas dos devoluciones físicas",
          })
        ).error,
        null,
      );
      const twoReturnSummary = await person.rpc("get_business_cash_summary", {
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
      });
      assert.equal(
        (twoReturnSummary.data as { expected_amount_minor_units: string })
          .expected_amount_minor_units,
        "10000",
        "two physical refunds both remain in expected cash",
      );
      const movement = (
        cashSummary.data as {
          movements: Array<{
            created_by: string;
            device_id: string;
            actor: string;
            permission: string;
          }>;
        }
      ).movements[0];
      assert.equal(
        movement.created_by,
        login.data.user!.id,
        "cash history identifies its responsible person",
      );
      assert.equal(
        movement.actor,
        login.data.user!.email,
        "cash history exposes the responsible person in the UI",
      );
      assert.equal(
        movement.device_id,
        deviceId,
        "cash history identifies the participating device",
      );
      assert.equal(
        movement.permission,
        "cash.collect",
        "cash history preserves the permission used",
      );
      const doubtfulMovementIds = [randomUUID(), randomUUID()];
      for (const [index, operationId] of doubtfulMovementIds.entries()) {
        const recordedAt = new Date(Date.now() - (10 + index * 10) * 60_000).toISOString();
        assert.equal(
          (
            await person.rpc("create_business_cash_movement", {
              p_operation_id: operationId,
              p_business_id: businessId,
              p_register_id: cash.data!.id,
              p_device_id: deviceId,
              p_actor_id: login.data.user!.id,
              p_direction: "in",
              p_amount: "1",
              p_reason: `Hora dudosa ${index + 1}`,
              p_recorded_at: recordedAt,
            })
          ).error,
          null,
        );
      }
      assert.ok(
        (
          await person.rpc("close_business_cash", {
            p_operation_id: randomUUID(),
            p_business_id: businessId,
            p_device_id: deviceId,
            p_actor_id: login.data.user!.id,
            p_counted_amount: "10000",
          })
        ).error,
        "partial close is blocked while participants can still operate",
      );
      assert.equal(
        (
          await person.rpc("finish_business_cash_participation", {
            p_register_id: cash.data!.id,
            p_device_id: deviceId,
            p_actor_id: login.data.user!.id,
          })
        ).error,
        null,
      );
      assert.ok(
        (
          await person.rpc("close_business_cash", {
            p_operation_id: randomUUID(),
            p_business_id: businessId,
            p_device_id: deviceId,
            p_actor_id: login.data.user!.id,
            p_counted_amount: "10000",
          })
        ).error,
        "one finished device does not close a shared register",
      );
      assert.equal(
        (
          await person.rpc("finish_business_cash_participation", {
            p_register_id: cash.data!.id,
            p_device_id: secondDeviceId,
            p_actor_id: login.data.user!.id,
          })
        ).error,
        null,
      );
      assert.match(
        (
          await person.rpc("create_business_cash_movement", {
            p_operation_id: randomUUID(),
            p_business_id: businessId,
            p_register_id: cash.data!.id,
            p_device_id: deviceId,
            p_actor_id: login.data.user!.id,
            p_direction: "out",
            p_amount: "1",
            p_reason: "Movimiento después de terminar",
          })
        ).error?.message ?? "",
        /no puede registrar más movimientos/,
      );
      const timeReviewQueue = await person.rpc("list_business_time_review_queue", {
        p_business_id: businessId,
      });
      assert.equal(
        timeReviewQueue.data?.length,
        2,
        "the five-minute threshold surfaces doubtful operation times",
      );
      assert.equal(
        (
          await person.rpc("close_business_cash", {
            p_operation_id: randomUUID(),
            p_business_id: businessId,
            p_device_id: secondDeviceId,
            p_actor_id: login.data.user!.id,
            p_counted_amount: "9502",
          })
        ).error?.message,
        "Hay horas dudosas pendientes de revisar",
        "the server blocks close until time review is complete",
      );
      const acceptedTime = timeReviewQueue.data!.find(
        (item) => item.operation_id === doubtfulMovementIds[0],
      )!;
      const correctedTime = timeReviewQueue.data!.find(
        (item) => item.operation_id === doubtfulMovementIds[1],
      )!;
      assert.equal(
        (
          await person.rpc("review_business_operation_time", {
            p_business_id: businessId,
            p_source: acceptedTime.source,
            p_operation_id: acceptedTime.operation_id,
            p_decision: "accepted",
            p_corrected_at: null,
            p_reason: "Hora confirmada con responsable",
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await person.rpc("review_business_operation_time", {
            p_business_id: businessId,
            p_source: correctedTime.source,
            p_operation_id: correctedTime.operation_id,
            p_decision: "corrected",
            p_corrected_at: new Date().toISOString(),
            p_reason: "Hora ajustada según recibo",
          })
        ).error,
        null,
      );
      assert.equal(
        (await person.rpc("list_business_time_review_queue", { p_business_id: businessId })).data
          ?.length,
        0,
      );
      assert.equal(
        (
          await person.rpc("list_business_operation_time_review_history", {
            p_business_id: businessId,
          })
        ).data?.length,
        2,
        "both time decisions remain auditable",
      );
      assert.equal(
        (
          await person.rpc("list_business_operation_time_review_history", {
            p_business_id: businessId,
          })
        ).data?.every((row) => row.permission === "operations.review"),
        true,
      );
      const closeOperationId = randomUUID();
      const closedCash = await person.rpc("close_business_cash", {
        p_operation_id: closeOperationId,
        p_business_id: businessId,
        p_device_id: secondDeviceId,
        p_actor_id: login.data.user!.id,
        p_counted_amount: "9502",
      });
      assert.equal(
        closedCash.error,
        null,
        "a different participating device with close permission can close",
      );
      assert.equal(closedCash.data?.expected_amount_minor_units, "10002");
      assert.equal(closedCash.data?.difference_minor_units, "-500");
      assert.equal(
        (
          await person.rpc("close_business_cash", {
            p_operation_id: closeOperationId,
            p_business_id: businessId,
            p_device_id: secondDeviceId,
            p_actor_id: login.data.user!.id,
            p_counted_amount: "9502",
          })
        ).data?.id,
        cash.data!.id,
        "retry preserves one close and its difference",
      );
      assert.ok(
        (await person.rpc("list_business_accounts", { p_business_id: businessId })).data?.some(
          (row) => row.id === linkedAccount.data!.id,
        ),
        "closing cash leaves the unpaid account open",
      );
      for (const participantDeviceId of [deviceId, secondDeviceId]) {
        const fresh = await person.rpc("get_business_device_snapshot", {
          p_business_id: businessId,
          p_device_id: participantDeviceId,
        });
        const latest = fresh.data as { revision: number; snapshot: Json };
        assert.equal(
          (
            await person.rpc("acknowledge_business_device_sync", {
              p_business_id: businessId,
              p_device_id: participantDeviceId,
              p_revision: latest.revision,
              p_snapshot: latest.snapshot,
            })
          ).error,
          null,
        );
      }
      const nextRegister = await person.rpc("open_business_cash", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: secondDeviceId,
        p_actor_id: login.data.user!.id,
        p_opening_amount: "1000",
        p_participating_device_ids: [deviceId, secondDeviceId],
      });
      assert.equal(nextRegister.error, null);
      const nextTurnPayment = await person.rpc("pay_business_account", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: secondDeviceId,
        p_actor_id: login.data.user!.id,
        p_account_id: linkedAccount.data!.id,
        p_received: "2000",
      });
      assert.equal(
        nextTurnPayment.error,
        null,
        "an unpaid account can be paid from the next open register",
      );
      assert.equal(nextTurnPayment.data?.register_id, nextRegister.data?.id);
      const offlineId = randomUUID();
      const offlineBody = {
        label: "Creada con PIN local",
        originUserId: login.data.user!.id,
        originDeviceId: deviceId,
        reportedCreatedAt: new Date().toISOString(),
      };
      const offlineOperation = await person.rpc("create_test_operation", {
        p_operation_id: offlineId,
        p_business_id: businessId,
        p_body: offlineBody,
      });
      assert.equal(offlineOperation.error, null);
      assert.deepEqual(
        offlineOperation.data?.body,
        offlineBody,
        "the synced record preserves its offline person and device",
      );
      const spoofedActor = await person.rpc("create_test_operation", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_body: { ...offlineBody, originUserId: randomUUID() },
      });
      assert.equal(
        spoofedActor.error?.code,
        "42501",
        "the actor must appear in this device authorization",
      );
      assert.equal(
        (
          await person.rpc("create_test_operation", {
            p_operation_id: randomUUID(),
            p_business_id: businessId,
            p_body: {
              ...offlineBody,
              reportedCreatedAt: new Date(
                Date.parse(authorization.data.expires_at) + 1000,
              ).toISOString(),
            },
          })
        ).error?.code,
        "42501",
        "an operation created after the device authorization expired is rejected",
      );
      assert.equal(
        (
          await person.rpc("create_test_operation", {
            p_operation_id: randomUUID(),
            p_business_id: businessId,
            p_body: { label: "Origen incompleto", originUserId: login.data.user!.id },
          })
        ).error?.code,
        "23514",
        "origin actor and device must be supplied together",
      );
      assert.equal(
        (
          await person.rpc("update_business_setup", {
            p_business_id: businessId,
            p_name: "Negocio con reglas",
            p_accent: "ciruela",
            p_currency: "USD",
            p_locale: "es-CO",
            p_time_zone: "America/Bogota",
            p_day_start: "04:00:00",
            p_enabled_modules: ["pedidos", "mesas", "gastos"],
          })
        ).error?.code,
        "55000",
        "module activation waits for the prepared devices to sync",
      );
      const refreshedDeviceSnapshot = await person.rpc("get_business_device_snapshot", {
        p_business_id: businessId,
        p_device_id: deviceId,
      });
      assert.equal(refreshedDeviceSnapshot.error, null);
      const currentRevision = await person
        .from("test_businesses")
        .select("configuration_revision")
        .eq("id", businessId)
        .single();
      assert.equal(
        (refreshedDeviceSnapshot.data as { revision: number }).revision,
        currentRevision.data?.configuration_revision,
      );
      assert.deepEqual(
        (refreshedDeviceSnapshot.data as { snapshot: { business: { enabled_modules: string[] } } })
          .snapshot.business.enabled_modules,
        ["pedidos", "mesas"],
      );
      assert.equal(
        (
          await person.rpc("update_business_setup", {
            p_business_id: businessId,
            p_name: "Negocio con reglas",
            p_accent: "rosa",
            p_currency: "USD",
            p_locale: "es-CO",
            p_time_zone: "America/Bogota",
            p_day_start: "04:00:00",
            p_enabled_modules: ["pedidos", "mesas"],
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await person.rpc("acknowledge_business_device_sync", {
            p_business_id: businessId,
            p_device_id: deviceId,
            p_revision: (refreshedDeviceSnapshot.data as { revision: number }).revision,
            p_snapshot: (refreshedDeviceSnapshot.data as { snapshot: Record<string, unknown> })
              .snapshot as Json,
          })
        ).error?.code,
        "40001",
        "a stale snapshot cannot acknowledge a newer configuration",
      );
      const latestDeviceSnapshot = await person.rpc("get_business_device_snapshot", {
        p_business_id: businessId,
        p_device_id: deviceId,
      });
      assert.equal(
        (
          await person.rpc("acknowledge_business_device_sync", {
            p_business_id: businessId,
            p_device_id: deviceId,
            p_revision: (latestDeviceSnapshot.data as { revision: number }).revision,
            p_snapshot: (latestDeviceSnapshot.data as { snapshot: Record<string, unknown> })
              .snapshot as Json,
          })
        ).error,
        null,
      );
      const latestSecondDeviceSnapshot = await person.rpc("get_business_device_snapshot", {
        p_business_id: businessId,
        p_device_id: secondDeviceId,
      });
      assert.equal(
        (
          await person.rpc("acknowledge_business_device_sync", {
            p_business_id: businessId,
            p_device_id: secondDeviceId,
            p_revision: (latestSecondDeviceSnapshot.data as { revision: number }).revision,
            p_snapshot: (latestSecondDeviceSnapshot.data as { snapshot: Record<string, unknown> })
              .snapshot as Json,
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await person.rpc("update_business_setup", {
            p_business_id: businessId,
            p_name: "Negocio con reglas",
            p_accent: "rosa",
            p_currency: "USD",
            p_locale: "es-CO",
            p_time_zone: "America/Bogota",
            p_day_start: "04:00:00",
            p_enabled_modules: ["pedidos", "mesas", "gastos"],
          })
        ).error,
        null,
        "a sensitive module change is accepted once every prepared phone confirms the current revision",
      );
      assert.equal(
        (
          await person.rpc("update_business_setup", {
            p_business_id: businessId,
            p_name: "Negocio con reglas",
            p_accent: "rosa",
            p_currency: "USD",
            p_locale: "es-CO",
            p_time_zone: "America/Bogota",
            p_day_start: "04:00:00",
            p_enabled_modules: ["pedidos", "mesas"],
          })
        ).error?.code,
        "55000",
        "module deactivation waits until the prepared device syncs or is declared lost",
      );
      const currentDeviceSnapshot = await person.rpc("get_business_device_snapshot", {
        p_business_id: businessId,
        p_device_id: deviceId,
      });
      assert.equal(
        (
          await person.rpc("acknowledge_business_device_sync", {
            p_business_id: businessId,
            p_device_id: deviceId,
            p_revision: (currentDeviceSnapshot.data as { revision: number }).revision,
            p_snapshot: (currentDeviceSnapshot.data as { snapshot: Record<string, unknown> })
              .snapshot as Json,
          })
        ).error,
        null,
      );
      const currentSecondDeviceSnapshot = await person.rpc("get_business_device_snapshot", {
        p_business_id: businessId,
        p_device_id: secondDeviceId,
      });
      assert.equal(
        (
          await person.rpc("acknowledge_business_device_sync", {
            p_business_id: businessId,
            p_device_id: secondDeviceId,
            p_revision: (currentSecondDeviceSnapshot.data as { revision: number }).revision,
            p_snapshot: (currentSecondDeviceSnapshot.data as { snapshot: Record<string, unknown> })
              .snapshot as Json,
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await person.rpc("update_business_setup", {
            p_business_id: businessId,
            p_name: "Negocio con reglas",
            p_accent: "ciruela",
            p_currency: "USD",
            p_locale: "es-CO",
            p_time_zone: "America/Bogota",
            p_day_start: "04:00:00",
            p_enabled_modules: ["pedidos", "mesas"],
          })
        ).error,
        null,
        "a live device that synced the current configuration no longer blocks module deactivation",
      );

      const teammate = client();
      const teamEmail = `nomos-team-${randomUUID()}@example.test`;
      const teamPassword = `Local-${randomUUID()}!`;
      assert.equal(
        (await teammate.auth.signUp({ email: teamEmail, password: teamPassword })).error,
        null,
      );
      assert.equal(
        (
          await person.rpc("add_business_member_by_email", {
            p_business_id: businessId,
            p_email: teamEmail,
          })
        ).error,
        null,
      );
      const readonlyPerson = client();
      const readonlyEmail = `nomos-readonly-${randomUUID()}@example.test`;
      const readonlyPassword = `Local-${randomUUID()}!`;
      const readonlySignup = await readonlyPerson.auth.signUp({
        email: readonlyEmail,
        password: readonlyPassword,
      });
      assert.equal(readonlySignup.error, null);
      assert.equal(
        (
          await person.rpc("add_business_member_by_email", {
            p_business_id: businessId,
            p_email: readonlyEmail,
          })
        ).error,
        null,
      );
      const members = await person.rpc("list_business_members", { p_business_id: businessId });
      assert.equal(members.error, null);
      const member = members.data?.find((item) => item.email === teamEmail);
      assert.deepEqual(
        member?.permissions,
        {},
        "adding a team member grants no operational permissions",
      );
      assert.equal(
        (
          await teammate.rpc("prepare_business_device", {
            p_business_id: businessId,
            p_device_id: randomUUID(),
            p_name: "No autorizado",
            p_user_ids: [member!.user_id],
            p_turn_ends_at: turnEnd,
          })
        ).error?.code,
        "42501",
        "membership does not authorize a device",
      );
      assert.equal(
        (
          await person.rpc("set_business_member_permissions", {
            p_business_id: businessId,
            p_user_id: member!.user_id,
            p_permissions: { "inventory.write": true, "orders.write": true },
          })
        ).error,
        null,
      );
      const updatedMembers = await person.rpc("list_business_members", {
        p_business_id: businessId,
      });
      assert.deepEqual(updatedMembers.data?.find((item) => item.email === teamEmail)?.permissions, {
        "inventory.write": true,
        "orders.write": true,
      });
      assert.equal(
        (
          await teammate
            .from("business_members")
            .select("can_write")
            .eq("business_id", businessId)
            .single()
        ).data?.can_write,
        true,
        "order permission grants the legacy sync write capability",
      );
      const sharedDeviceId = randomUUID();
      const sharedAuthorization = await person.rpc("prepare_business_device", {
        p_business_id: businessId,
        p_device_id: sharedDeviceId,
        p_name: "Celular compartido",
        p_user_ids: [login.data.user!.id, member!.user_id, readonlySignup.data.user!.id],
        p_turn_ends_at: turnEnd,
      });
      assert.equal(sharedAuthorization.error, null);
      assert.equal(
        (await teammate.auth.signInWithPassword({ email: teamEmail, password: teamPassword }))
          .error,
        null,
      );
      assert.equal(
        (
          await readonlyPerson.auth.signInWithPassword({
            email: readonlyEmail,
            password: readonlyPassword,
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await readonlyPerson
            .from("business_members")
            .select("can_write")
            .eq("business_id", businessId)
            .single()
        ).data?.can_write,
        false,
      );
      assert.equal(
        (
          await readonlyPerson.rpc("review_business_refund_conflict", {
            p_business_id: businessId,
            p_payment_id: conflictPayment.data!.id,
            p_outcome: "two_returns",
            p_duplicate_operation_id: null,
            p_reason: "Sin permiso de revisión",
          })
        ).error?.code,
        "42501",
        "refund review requires its dedicated permission",
      );
      const teammateOperationId = randomUUID();
      const teammateBody = {
        label: "Guardada por persona autorizada con PIN",
        originUserId: member!.user_id,
        originDeviceId: sharedDeviceId,
        reportedCreatedAt: new Date().toISOString(),
      };
      const teammateOperation = await teammate.rpc("create_test_operation", {
        p_operation_id: teammateOperationId,
        p_business_id: businessId,
        p_body: teammateBody,
      });
      assert.equal(
        teammateOperation.error,
        null,
        "an authorized team member can sync as their local PIN session",
      );
      const sharedRetry = await readonlyPerson.rpc("create_test_operation", {
        p_operation_id: teammateOperation.data!.operation_id,
        p_business_id: businessId,
        p_body: teammateOperation.data!.body,
      });
      assert.equal(
        sharedRetry.error,
        null,
        "a read-only session can sync and retry an authorized operator’s pending operation",
      );
      assert.equal(
        (
          await person.rpc("set_business_member_permissions", {
            p_business_id: businessId,
            p_user_id: member!.user_id,
            p_permissions: { "inventory.write": true },
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await teammate.rpc("create_test_operation", {
            p_operation_id: randomUUID(),
            p_business_id: businessId,
            p_body: { ...teammateBody, label: "Creada antes de recibir el cambio" },
          })
        ).error,
        null,
        "the last synced permission snapshot remains in force until this device syncs",
      );
      const updatedSnapshot = await readonlyPerson.rpc("get_business_device_snapshot", {
        p_business_id: businessId,
        p_device_id: sharedDeviceId,
      });
      assert.deepEqual(
        (updatedSnapshot.data as { snapshot: { members: Record<string, Record<string, boolean>> } })
          .snapshot.members[member!.user_id],
        { "inventory.write": true },
      );
      assert.equal(
        (
          await readonlyPerson.rpc("acknowledge_business_device_sync", {
            p_business_id: businessId,
            p_device_id: sharedDeviceId,
            p_revision: (updatedSnapshot.data as { revision: number }).revision,
            p_snapshot: (updatedSnapshot.data as { snapshot: Record<string, unknown> })
              .snapshot as Json,
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await teammate.rpc("create_test_operation", {
            p_operation_id: randomUUID(),
            p_business_id: businessId,
            p_body: { ...teammateBody, label: "Después de revocar Pedido" },
          })
        ).error?.code,
        "42501",
        "updated permissions apply after sync",
      );
      assert.equal(
        (
          await readonlyPerson.rpc("create_test_operation", {
            p_operation_id: teammateOperation.data!.operation_id,
            p_business_id: businessId,
            p_body: teammateOperation.data!.body,
          })
        ).error,
        null,
        "a retry of the already received operation remains idempotent after permission changes",
      );
      assert.equal(
        (
          await person.rpc("finish_business_cash_participation", {
            p_register_id: nextRegister.data!.id,
            p_device_id: deviceId,
            p_actor_id: login.data.user!.id,
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await person.rpc("finish_business_cash_participation", {
            p_register_id: nextRegister.data!.id,
            p_device_id: secondDeviceId,
            p_actor_id: login.data.user!.id,
          })
        ).error,
        null,
      );
      const closedNextRegister = await person.rpc("close_business_cash", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_counted_amount: "1000",
      });
      assert.equal(closedNextRegister.error, null);
      assert.equal(
        (
          await person.rpc("revoke_business_device", {
            p_business_id: businessId,
            p_device_id: sharedAuthorization.data!.id,
            p_lost: false,
            p_reason: "",
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await readonlyPerson.rpc("acknowledge_business_device_revocation", {
            p_business_id: businessId,
            p_device_id: sharedDeviceId,
          })
        ).error,
        null,
      );

      assert.equal(
        (
          await person.rpc("revoke_business_device", {
            p_business_id: businessId,
            p_device_id: authorization.data.id,
            p_lost: false,
            p_reason: "",
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await person.rpc("revoke_business_device", {
            p_business_id: businessId,
            p_device_id: secondDeviceAuthorization.data!.id,
            p_lost: false,
            p_reason: "",
          })
        ).error,
        null,
      );
      const revokedAuthorization = await person.rpc("get_business_device_authorization", {
        p_business_id: businessId,
        p_device_id: deviceId,
      });
      assert.equal(revokedAuthorization.data?.[0].status, "revoked");
      const revokedAt = revokedAuthorization.data?.[0].revoked_at;
      assert.ok(revokedAt);
      const validBeforeRevocationId = randomUUID();
      const validBeforeRevocationPayload = {
        localAccountId: randomUUID(),
        name: "Venta registrada dentro de vigencia",
        serviceMode: "counter",
        linkedFrom: null,
      };
      const validBeforeRevocation = await person.rpc("submit_business_operation_for_review", {
        p_business_id: businessId,
        p_operation_id: validBeforeRevocationId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_source: "account",
        p_payload: validBeforeRevocationPayload,
        p_recorded_at: new Date(Date.parse(revokedAt) - 1000).toISOString(),
        p_authorization_id: authorization.data!.id,
      });
      assert.equal(validBeforeRevocation.error, null);
      assert.equal(validBeforeRevocation.data?.[0].review_required, true);
      assert.equal(
        validBeforeRevocation.data?.[0].status,
        "accepted",
        "in-vigency operation is preserved for sync after preparing the phone again",
      );
      assert.deepEqual(
        validBeforeRevocation.data?.[0].approved_payload,
        validBeforeRevocationPayload,
      );
      assert.equal(
        (
          await person.rpc("update_business_setup", {
            p_business_id: businessId,
            p_name: "Negocio con reglas",
            p_accent: "ciruela",
            p_currency: "USD",
            p_locale: "es-CO",
            p_time_zone: "America/Bogota",
            p_day_start: "04:00:00",
            p_enabled_modules: ["pedidos", "mesas", "gastos"],
          })
        ).error?.code,
        "55000",
        "revocation does not unblock a module until the device acknowledges it",
      );
      assert.equal(
        (
          await person.rpc("acknowledge_business_device_revocation", {
            p_business_id: businessId,
            p_device_id: deviceId,
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await person.rpc("acknowledge_business_device_revocation", {
            p_business_id: businessId,
            p_device_id: secondDeviceId,
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await person.rpc("update_business_setup", {
            p_business_id: businessId,
            p_name: "Negocio con reglas",
            p_accent: "ciruela",
            p_currency: "USD",
            p_locale: "es-CO",
            p_time_zone: "America/Bogota",
            p_day_start: "04:00:00",
            p_enabled_modules: ["pedidos", "mesas", "gastos"],
          })
        ).error,
        null,
        "an acknowledged revocation allows safe module activation",
      );
      const lostDevice = await person.rpc("prepare_business_device", {
        p_business_id: businessId,
        p_device_id: randomUUID(),
        p_name: "Celular perdido",
        p_user_ids: [login.data.user!.id],
        p_turn_ends_at: turnEnd,
      });
      assert.equal(lostDevice.error, null);
      assert.equal(
        (
          await person.rpc("revoke_business_device", {
            p_business_id: businessId,
            p_device_id: lostDevice.data!.id,
            p_lost: true,
            p_reason: "No aparece al cierre",
          })
        ).error,
        null,
      );
      assert.equal(
        (await person.rpc("list_business_devices", { p_business_id: businessId })).data?.[0].status,
        "lost",
      );

      const currencyChange = await person.rpc("update_business_setup", {
        p_business_id: businessId,
        p_name: "Negocio con reglas",
        p_accent: "ciruela",
        p_currency: "EUR",
        p_locale: "es-CO",
        p_time_zone: "America/Bogota",
        p_day_start: "04:00:00",
        p_enabled_modules: ["pedidos", "mesas", "gastos"],
      });
      assert.equal(
        currencyChange.error?.code,
        "22023",
        "currency cannot change after the first amount operation",
      );
      assert.equal(
        (
          await person.rpc("update_business_setup", {
            p_business_id: businessId,
            p_name: "Negocio con reglas",
            p_accent: "ciruela",
            p_currency: "USD",
            p_locale: "es-CO",
            p_time_zone: "America/New_York",
            p_day_start: "04:00:00",
            p_enabled_modules: ["pedidos", "mesas", "gastos"],
          })
        ).error,
        null,
        "confirmed revocations and lost devices do not block a sensitive change",
      );
      assert.deepEqual(
        {
          time_zone_at_operation: cashEntry.data?.time_zone_at_operation,
          day_start_at_operation: cashEntry.data?.day_start_at_operation,
        },
        { time_zone_at_operation: "America/Bogota", day_start_at_operation: "04:00:00" },
        "past operation configuration is not silently reclassified",
      );

      const closeDeviceIds = [randomUUID(), randomUUID()];
      const closeDevices = await Promise.all(
        closeDeviceIds.map((id, index) =>
          person.rpc("prepare_business_device", {
            p_business_id: businessId,
            p_device_id: id,
            p_name: `Cierre ${index + 1}`,
            p_user_ids: [login.data.user!.id],
            p_turn_ends_at: turnEnd,
          }),
        ),
      );
      assert.equal(
        closeDevices.every((result) => !result.error),
        true,
      );
      const lostClose = await person.rpc("open_business_cash", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: closeDeviceIds[0],
        p_actor_id: login.data.user!.id,
        p_opening_amount: "0",
        p_participating_device_ids: closeDeviceIds,
      });
      assert.equal(lostClose.error, null);
      const afterCloseOperation = await person.rpc("create_business_cash_movement", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_register_id: lostClose.data!.id,
        p_device_id: closeDeviceIds[0],
        p_actor_id: login.data.user!.id,
        p_direction: "in",
        p_amount: "1",
        p_reason: "Operación recibida después del cierre",
        p_recorded_at: new Date(
          new Date(closedNextRegister.data!.closed_at!).getTime() - 60_000,
        ).toISOString(),
      });
      assert.equal(afterCloseOperation.error, null);
      const closedDayReview = await person.rpc("list_business_time_review_queue", {
        p_business_id: businessId,
      });
      assert.ok(
        closedDayReview.data?.some(
          (operation) => operation.operation_id === afterCloseOperation.data?.operation_id,
        ),
        "an operation received after an actual close is reviewed even within the same operational day",
      );
      assert.equal(
        (
          await person.rpc("revoke_business_device", {
            p_business_id: businessId,
            p_device_id: closeDevices[1].data!.id,
            p_lost: true,
            p_reason: "No volvió a sincronizar",
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await person.rpc("finish_business_cash_participation", {
            p_register_id: lostClose.data!.id,
            p_device_id: closeDeviceIds[0],
            p_actor_id: login.data.user!.id,
          })
        ).error,
        null,
      );
      const closeBlockedByTimeReview = await person.rpc("close_business_cash", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: closeDeviceIds[0],
        p_actor_id: login.data.user!.id,
        p_counted_amount: "0",
        p_lost_device_reason: "Intento de cierre con pendiente temporal",
      });
      assert.equal(
        closeBlockedByTimeReview.error?.message,
        "Hay horas dudosas pendientes de revisar",
      );
      assert.equal(
        (
          await person.rpc("review_business_operation_time", {
            p_business_id: businessId,
            p_source: "cash_movement",
            p_operation_id: afterCloseOperation.data!.operation_id,
            p_decision: "accepted",
            p_corrected_at: null,
            p_reason: "Se confirmó la hora recibida tras revisar el cierre previo",
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await person.rpc("close_business_cash", {
            p_operation_id: randomUUID(),
            p_business_id: businessId,
            p_device_id: closeDeviceIds[0],
            p_actor_id: login.data.user!.id,
            p_counted_amount: "0",
          })
        ).error?.message,
        "Justifica el cierre con celulares perdidos",
      );
      const incompleteClose = await person.rpc("close_business_cash", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: closeDeviceIds[0],
        p_actor_id: login.data.user!.id,
        p_counted_amount: "0",
        p_lost_device_reason:
          "No hay respuesta del mostrador; diferencia asumida como no verificada.",
      });
      assert.equal(incompleteClose.data?.review_status, "pending");
      assert.deepEqual(incompleteClose.data?.unresolved_device_ids, [closeDeviceIds[1]]);
      assert.equal(
        incompleteClose.data?.closure_review_reason,
        "No hay respuesta del mostrador; diferencia asumida como no verificada.",
      );
      assert.equal(
        (await person.rpc("list_business_pending_cash_reviews", { p_business_id: businessId })).data
          ?.length,
        1,
      );
      assert.equal(
        (
          await person.rpc("resolve_business_cash_review", {
            p_business_id: businessId,
            p_register_id: lostClose.data!.id,
            p_outcome: "irrecoverable",
            p_reason: "Se agotó la recuperación del equipo y se conserva el pendiente",
          })
        ).error,
        null,
      );
      assert.equal(
        (await person.rpc("list_business_pending_cash_reviews", { p_business_id: businessId })).data
          ?.length,
        0,
      );
      assert.equal(
        (await person.rpc("list_business_cash_review_history", { p_business_id: businessId }))
          .data?.[0].permission,
        "operations.review",
      );
      const recoveredLostDevice = await person.rpc("prepare_business_device", {
        p_business_id: businessId,
        p_device_id: closeDeviceIds[1],
        p_name: "Celular recuperado",
        p_user_ids: [login.data.user!.id],
        p_turn_ends_at: turnEnd,
      });
      assert.equal(recoveredLostDevice.error, null);
      assert.equal(
        (await person.rpc("list_business_pending_cash_reviews", { p_business_id: businessId })).data
          ?.length,
        1,
        "a reappearing device reopens a cash review after an irrecoverable decision",
      );
      assert.equal(
        (
          await person.rpc("resolve_business_cash_review", {
            p_business_id: businessId,
            p_register_id: lostClose.data!.id,
            p_outcome: "irrecoverable",
            p_reason: "No se puede volver a declarar irrecuperable",
          })
        ).error?.message,
        "El celular reapareció: sus operaciones requieren revisión antes de cerrar el caso",
      );
      const unverifiedOperationId = randomUUID();
      const unverifiedPayload = {
        localAccountId: randomUUID(),
        name: "Cuenta recuperada",
        serviceMode: "counter",
        linkedFrom: null,
      };
      const submittedUnverified = await person.rpc("submit_business_operation_for_review", {
        p_business_id: businessId,
        p_operation_id: unverifiedOperationId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_source: "account",
        p_payload: unverifiedPayload,
        p_recorded_at: new Date(Date.now() + 1000).toISOString(),
        p_authorization_id: authorization.data!.id,
      });
      assert.equal(submittedUnverified.error, null);
      assert.deepEqual(submittedUnverified.data?.[0], {
        review_required: true,
        status: "pending",
        approved_payload: null,
      });
      const unverifiedQueue = await person.rpc("list_business_unverified_operations", {
        p_business_id: businessId,
      });
      assert.ok(
        unverifiedQueue.data?.some(
          (operation) =>
            operation.operation_id === unverifiedOperationId && operation.status === "pending",
        ),
        JSON.stringify({
          submitted: submittedUnverified.data,
          queue: unverifiedQueue.data,
          error: unverifiedQueue.error,
        }),
      );
      const correctedUnverifiedPayload = {
        ...unverifiedPayload,
        name: "Cuenta recuperada corregida",
      };
      assert.equal(
        (
          await person.rpc("review_business_unverified_operation", {
            p_business_id: businessId,
            p_operation_id: unverifiedOperationId,
            p_decision: "corrected",
            p_corrected_payload: correctedUnverifiedPayload,
            p_reason: "Se corrigió el nombre confirmado con el equipo",
          })
        ).error,
        null,
      );
      const correctedQueue = await person.rpc("list_business_unverified_operations", {
        p_business_id: businessId,
      });
      const correctedOperation = correctedQueue.data?.find(
        (operation) => operation.operation_id === unverifiedOperationId,
      );
      assert.equal(correctedOperation?.status, "corrected");
      assert.deepEqual(correctedOperation?.payload, correctedUnverifiedPayload);
      assert.equal(
        (
          await person.rpc("prepare_business_device", {
            p_business_id: businessId,
            p_device_id: deviceId,
            p_name: "Celular recuperado para reintento",
            p_user_ids: [login.data.user!.id],
            p_turn_ends_at: turnEnd,
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await person.rpc("complete_business_unverified_operation", {
            p_business_id: businessId,
            p_operation_id: unverifiedOperationId,
            p_reason: "Marcado sin guardar un efecto real",
          })
        ).error?.message,
        "La operación aprobada aún no tiene efecto en el negocio",
        "approval cannot be recorded as applied until its typed operation exists",
      );
      const recoveredRegister = await person.rpc("open_business_cash", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: login.data.user!.id,
        p_opening_amount: "0",
        p_participating_device_ids: [deviceId],
      });
      assert.equal(recoveredRegister.error, null);
      assert.equal(
        (
          await person.rpc("create_business_account", {
            p_operation_id: unverifiedOperationId,
            p_business_id: businessId,
            p_device_id: deviceId,
            p_actor_id: login.data.user!.id,
            p_name: "Cuenta recuperada corregida",
            p_service_mode: "counter",
            p_linked_from: null,
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await person.rpc("complete_business_unverified_operation", {
            p_business_id: businessId,
            p_operation_id: unverifiedOperationId,
            p_reason: "Aplicada tras sincronización desde el celular recuperado",
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await person.rpc("list_business_unverified_operation_history", {
            p_business_id: businessId,
          })
        ).data?.[0].decision,
        "applied",
      );

      const denied = await teammate.rpc("update_business_setup", {
        p_business_id: businessId,
        p_name: "Escalada",
        p_accent: "rosa",
        p_currency: "USD",
        p_locale: "es-CO",
        p_time_zone: "America/Bogota",
        p_day_start: "00:00:00",
        p_enabled_modules: ["pedidos"],
      });
      assert.equal(denied.error?.code, "42501", "membership alone grants no settings permission");
    },
  );
  await t.test("disabled Pedidos keeps reads available and blocks new sales", async () => {
    const created = await person.rpc("create_test_business", { p_name: "Negocio sin Pedidos" });
    assert.equal(created.error, null);
    const disabledBusinessId = created.data!;
    const deviceId = randomUUID();
    const turnEnd = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const authorization = await person.rpc("prepare_business_device", {
      p_business_id: disabledBusinessId,
      p_device_id: deviceId,
      p_name: "Celular aislado",
      p_user_ids: [login.data.user!.id],
      p_turn_ends_at: turnEnd,
    });
    assert.equal(authorization.error, null);
    const register = await person.rpc("open_business_cash", {
      p_operation_id: randomUUID(),
      p_business_id: disabledBusinessId,
      p_device_id: deviceId,
      p_actor_id: login.data.user!.id,
      p_opening_amount: "0",
      p_participating_device_ids: [deviceId],
    });
    assert.equal(register.error, null);
    const deactivateWhileOpen = await person.rpc("update_business_setup", {
      p_business_id: disabledBusinessId,
      p_name: "Negocio sin Pedidos",
      p_accent: "menta",
      p_currency: "COP",
      p_locale: "es-CO",
      p_time_zone: "America/Bogota",
      p_day_start: "00:00:00",
      p_enabled_modules: [],
    });
    assert.equal(
      deactivateWhileOpen.error?.code,
      "55000",
      "an open register blocks deactivation until its pending work is closed",
    );
    assert.equal(
      (
        await person.rpc("finish_business_cash_participation", {
          p_register_id: register.data!.id,
          p_device_id: deviceId,
          p_actor_id: login.data.user!.id,
        })
      ).error,
      null,
    );
    assert.equal(
      (
        await person.rpc("close_business_cash", {
          p_operation_id: randomUUID(),
          p_business_id: disabledBusinessId,
          p_device_id: deviceId,
          p_actor_id: login.data.user!.id,
          p_counted_amount: "0",
        })
      ).error,
      null,
    );
    const currentSnapshot = await person.rpc("get_business_device_snapshot", {
      p_business_id: disabledBusinessId,
      p_device_id: deviceId,
    });
    const snapshot = currentSnapshot.data as { revision: number; snapshot: Json };
    assert.equal(
      (
        await person.rpc("acknowledge_business_device_sync", {
          p_business_id: disabledBusinessId,
          p_device_id: deviceId,
          p_revision: snapshot.revision,
          p_snapshot: snapshot.snapshot,
        })
      ).error,
      null,
    );
    assert.equal(
      (
        await person.rpc("update_business_setup", {
          p_business_id: disabledBusinessId,
          p_name: "Negocio sin Pedidos",
          p_accent: "menta",
          p_currency: "COP",
          p_locale: "es-CO",
          p_time_zone: "America/Bogota",
          p_day_start: "00:00:00",
          p_enabled_modules: [],
        })
      ).error,
      null,
    );
    const blockedRegister = await person.rpc("open_business_cash", {
      p_operation_id: randomUUID(),
      p_business_id: disabledBusinessId,
      p_device_id: deviceId,
      p_actor_id: login.data.user!.id,
      p_opening_amount: "0",
      p_participating_device_ids: [deviceId],
    });
    assert.equal(
      blockedRegister.error?.code,
      "55000",
      "disabled Pedidos blocks new register writes at the database boundary",
    );
    assert.equal(
      (await person.rpc("list_business_accounts", { p_business_id: disabledBusinessId })).error,
      null,
      "disabled module history queries remain available",
    );
  });
  await t.test(
    "tables keep named accounts separate and conserve transferred minor units",
    async () => {
      const created = await person.rpc("create_test_business", {
        p_name: "Mesas y cuentas separadas",
      });
      assert.equal(created.error, null);
      const tableBusinessId = created.data!;
      const configured = await person.rpc("update_business_setup", {
        p_business_id: tableBusinessId,
        p_name: "Mesas y cuentas separadas",
        p_accent: "menta",
        p_currency: "USD",
        p_locale: "es-CO",
        p_time_zone: "America/Bogota",
        p_day_start: "00:00:00",
        p_enabled_modules: ["pedidos", "mesas"],
      });
      assert.equal(configured.error, null);
      assert.equal(
        (
          await person.rpc("update_business_payment_timing", {
            p_business_id: tableBusinessId,
            p_service_mode: "counter",
            p_timing: "before_service",
          })
        ).error,
        null,
      );
      const deviceId = randomUUID();
      const turnEnd = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
      const authorization = await person.rpc("prepare_business_device", {
        p_business_id: tableBusinessId,
        p_device_id: deviceId,
        p_name: "Simulador de mesas",
        p_user_ids: [login.data!.user!.id],
        p_turn_ends_at: turnEnd,
      });
      assert.equal(authorization.error, null);
      const snapshot = authorization.data!.authorization_snapshot as {
        tables: Array<{ id: string; name: string; status: string }>;
      };
      const table = await person.rpc("create_business_table", {
        p_business_id: tableBusinessId,
        p_name: "Mesa 1",
      });
      assert.equal(table.error, null);
      assert.equal(table.data?.status, "available");
      assert.equal(
        snapshot.tables.length,
        0,
        "the first device snapshot contains the table list known when prepared",
      );
      assert.ok(
        (
          await person.rpc("create_business_table", {
            p_business_id: tableBusinessId,
            p_name: "Mesa inválida",
          })
        ).error === null,
      );
      assert.ok(
        (
          await person.rpc("create_business_table", {
            p_business_id: tableBusinessId,
            p_name: "Mesa inválida",
          })
        ).error,
        "duplicate table names are rejected",
      );
      const layout = {
        p_business_id: tableBusinessId,
        p_table_id: table.data!.id,
        p_kind: "redonda",
        p_area: " Salón ",
        p_col: 2,
        p_row: 1,
      };
      const arranged = await person.rpc("set_business_table_layout", layout);
      assert.equal(arranged.error, null);
      assert.deepEqual(
        [
          arranged.data?.area,
          arranged.data?.kind,
          arranged.data?.grid_col,
          arranged.data?.grid_row,
        ],
        ["Salón", "redonda", 2, 1],
      );
      const other = (
        await person.rpc("list_business_tables", { p_business_id: tableBusinessId })
      ).data!.find((entry) => entry.id !== table.data!.id)!;
      assert.equal(
        (await person.rpc("set_business_table_layout", { ...layout, p_table_id: other.id })).error
          ?.code,
        "23505",
        "two tables cannot take the same cell",
      );
      assert.equal(
        (await person.rpc("set_business_table_layout", { ...layout, p_row: null })).error?.code,
        "23514",
        "a cell needs area, column and row together",
      );
      const register = await person.rpc("open_business_cash", {
        p_operation_id: randomUUID(),
        p_business_id: tableBusinessId,
        p_device_id: deviceId,
        p_actor_id: login.data!.user!.id,
        p_opening_amount: "0",
        p_participating_device_ids: [deviceId],
      });
      assert.equal(register.error, null);
      const openAccount = async (
        name: string,
        tableId: string | null = null,
        linkedFrom: string | null = null,
      ) =>
        person.rpc("create_business_account", {
          p_operation_id: randomUUID(),
          p_business_id: tableBusinessId,
          p_device_id: deviceId,
          p_actor_id: login.data!.user!.id,
          p_name: name,
          p_service_mode: "counter",
          p_linked_from: linkedFrom,
          p_table_id: tableId,
        });
      const source = await openAccount("Ana", table.data!.id);
      const destination = await openAccount("Luis", table.data!.id);
      assert.equal(source.error, null);
      assert.equal(destination.error, null);
      assert.equal(
        (await person.rpc("list_business_tables", { p_business_id: tableBusinessId })).data?.find(
          (entry) => entry.id === table.data!.id,
        )?.status,
        "occupied",
      );
      assert.equal(
        (
          await person.rpc("release_business_table", {
            p_business_id: tableBusinessId,
            p_table_id: table.data!.id,
          })
        ).error?.code,
        "55000",
        "a mesa with active accounts cannot be freed",
      );
      const occupiedSnapshot = await person.rpc("get_business_device_snapshot", {
        p_business_id: tableBusinessId,
        p_device_id: deviceId,
      });
      const occupiedDeviceSnapshot = occupiedSnapshot.data as { revision: number; snapshot: Json };
      assert.equal(
        (
          await person.rpc("acknowledge_business_device_sync", {
            p_business_id: tableBusinessId,
            p_device_id: deviceId,
            p_revision: occupiedDeviceSnapshot.revision,
            p_snapshot: occupiedDeviceSnapshot.snapshot,
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await person.rpc("update_business_setup", {
            p_business_id: tableBusinessId,
            p_name: "Mesas y cuentas separadas",
            p_accent: "menta",
            p_currency: "USD",
            p_locale: "es-CO",
            p_time_zone: "America/Bogota",
            p_day_start: "00:00:00",
            p_enabled_modules: ["pedidos"],
          })
        ).error?.message,
        "Termina las cuentas y libera las mesas antes de desactivar Mesas",
        "an occupied table cannot be stranded by disabling the module",
      );
      const quantityProduct = await person.rpc("save_business_product", {
        p_business_id: tableBusinessId,
        p_product_id: null,
        p_name: "Pan por cantidad",
        p_price_minor_units: "333",
        p_sale_mode: "quantity",
        p_active: true,
      });
      const amountProduct = await person.rpc("save_business_product", {
        p_business_id: tableBusinessId,
        p_product_id: null,
        p_name: "Pan por importe",
        p_price_minor_units: "0",
        p_sale_mode: "amount",
        p_active: true,
      });
      const quantityItem = await person.rpc("add_business_account_item", {
        p_operation_id: randomUUID(),
        p_business_id: tableBusinessId,
        p_device_id: deviceId,
        p_actor_id: login.data!.user!.id,
        p_account_id: source.data!.id,
        p_product_id: quantityProduct.data!,
        p_quantity: 3,
        p_amount: null,
        p_delivered: false,
      });
      assert.equal(quantityItem.error, null);
      const serviceAccount = await openAccount("Preparación", table.data!.id);
      assert.equal(serviceAccount.error, null);
      const serviceItem = await person.rpc("add_business_account_item", {
        p_operation_id: randomUUID(),
        p_business_id: tableBusinessId,
        p_device_id: deviceId,
        p_actor_id: login.data!.user!.id,
        p_account_id: serviceAccount.data!.id,
        p_product_id: quantityProduct.data!,
        p_quantity: 3,
        p_amount: null,
        p_delivered: false,
      });
      assert.equal(serviceItem.error, null);
      const preparationOperationId = randomUUID();
      const prepared = await person.rpc("mark_business_item_prepared", {
        p_operation_id: preparationOperationId,
        p_business_id: tableBusinessId,
        p_device_id: deviceId,
        p_actor_id: login.data!.user!.id,
        p_item_id: serviceItem.data!.id,
        p_quantity: 2,
      });
      assert.equal(prepared.error, null);
      assert.equal(prepared.data?.ready_quantity, 2);
      assert.equal(
        (
          await person.rpc("mark_business_item_prepared", {
            p_operation_id: preparationOperationId,
            p_business_id: tableBusinessId,
            p_device_id: deviceId,
            p_actor_id: login.data!.user!.id,
            p_item_id: serviceItem.data!.id,
            p_quantity: 2,
          })
        ).data?.ready_quantity,
        2,
        "retrying a preparation movement does not add its quantity twice",
      );
      assert.equal(
        (
          await person.rpc("pay_business_account", {
            p_operation_id: randomUUID(),
            p_business_id: tableBusinessId,
            p_device_id: deviceId,
            p_actor_id: login.data!.user!.id,
            p_account_id: serviceAccount.data!.id,
            p_received: "999",
          })
        ).error,
        null,
      );
      const deliveryOperationId = randomUUID();
      const partialDelivery = await person.rpc("mark_business_item_delivered", {
        p_operation_id: deliveryOperationId,
        p_business_id: tableBusinessId,
        p_device_id: deviceId,
        p_actor_id: login.data!.user!.id,
        p_item_id: serviceItem.data!.id,
        p_quantity: 1,
      });
      assert.equal(partialDelivery.error, null);
      assert.equal(partialDelivery.data?.ready_quantity, 1);
      assert.equal(partialDelivery.data?.delivered_quantity, 1);
      assert.equal(
        partialDelivery.data?.service_status,
        "pending",
        "a partial delivery keeps the remaining units pending",
      );
      assert.equal(
        (
          await person.rpc("mark_business_item_delivered", {
            p_operation_id: deliveryOperationId,
            p_business_id: tableBusinessId,
            p_device_id: deviceId,
            p_actor_id: login.data!.user!.id,
            p_item_id: serviceItem.data!.id,
            p_quantity: 1,
          })
        ).data?.delivered_quantity,
        1,
        "retrying a delivery movement does not duplicate delivered units",
      );
      const finishDelivery = await person.rpc("mark_business_item_delivered", {
        p_operation_id: randomUUID(),
        p_business_id: tableBusinessId,
        p_device_id: deviceId,
        p_actor_id: login.data!.user!.id,
        p_item_id: serviceItem.data!.id,
      });
      assert.equal(
        finishDelivery.error,
        null,
        "omitting quantity completes the remaining line for legacy controls",
      );
      assert.equal(finishDelivery.data?.delivered_quantity, 3);
      const firstMove = await person.rpc("move_business_account_item", {
        p_operation_id: randomUUID(),
        p_business_id: tableBusinessId,
        p_device_id: deviceId,
        p_actor_id: login.data!.user!.id,
        p_source_item_id: quantityItem.data!.id,
        p_destination_account_id: destination.data!.id,
        p_quantity: 1,
      });
      assert.equal(firstMove.error, null);
      const sourceAfterFirst = await person.rpc("list_business_account_items", {
        p_account_id: source.data!.id,
      });
      const destinationAfterFirst = await person.rpc("list_business_account_items", {
        p_account_id: destination.data!.id,
      });
      assert.equal(sourceAfterFirst.data?.[0].line_total_minor_units, "666");
      assert.equal(sourceAfterFirst.data?.[0].quantity, 2);
      assert.equal(destinationAfterFirst.data?.[0].line_total_minor_units, "333");
      assert.equal(destinationAfterFirst.data?.[0].quantity, 1);
      assert.equal(
        destinationAfterFirst.data?.[0].service_status,
        "pending",
        "the move does not record a new preparation or delivery",
      );
      const remainingMove = await person.rpc("move_business_account_item", {
        p_operation_id: randomUUID(),
        p_business_id: tableBusinessId,
        p_device_id: deviceId,
        p_actor_id: login.data!.user!.id,
        p_source_item_id: quantityItem.data!.id,
        p_destination_account_id: destination.data!.id,
        p_quantity: 2,
      });
      assert.equal(remainingMove.error, null);
      const fullAmountItem = await person.rpc("add_business_account_item", {
        p_operation_id: randomUUID(),
        p_business_id: tableBusinessId,
        p_device_id: deviceId,
        p_actor_id: login.data!.user!.id,
        p_account_id: source.data!.id,
        p_product_id: amountProduct.data!,
        p_quantity: null,
        p_amount: "250",
        p_delivered: false,
      });
      assert.equal(fullAmountItem.error, null);
      assert.ok(
        (
          await person.rpc("move_business_account_item", {
            p_operation_id: randomUUID(),
            p_business_id: tableBusinessId,
            p_device_id: deviceId,
            p_actor_id: login.data!.user!.id,
            p_source_item_id: fullAmountItem.data!.id,
            p_destination_account_id: destination.data!.id,
            p_quantity: 1,
          })
        ).error,
        "amount-only sales cannot be split by quantity",
      );
      const amountMove = await person.rpc("move_business_account_item", {
        p_operation_id: randomUUID(),
        p_business_id: tableBusinessId,
        p_device_id: deviceId,
        p_actor_id: login.data!.user!.id,
        p_source_item_id: fullAmountItem.data!.id,
        p_destination_account_id: destination.data!.id,
        p_quantity: null,
      });
      assert.equal(amountMove.error, null);
      assert.equal(
        (await person.rpc("list_business_account_items", { p_account_id: source.data!.id })).data
          ?.length,
        0,
      );
      const movedItems = await person.rpc("list_business_account_items", {
        p_account_id: destination.data!.id,
      });
      assert.deepEqual(movedItems.data?.map((item) => item.line_total_minor_units).sort(), [
        "250",
        "333",
        "666",
      ]);
      assert.equal(
        (
          await person.rpc("list_business_account_item_transfers", {
            p_business_id: tableBusinessId,
          })
        ).data?.length,
        3,
        "each transfer remains auditable",
      );
      assert.equal(
        (
          await person.rpc("cancel_empty_business_account", {
            p_operation_id: randomUUID(),
            p_business_id: tableBusinessId,
            p_device_id: deviceId,
            p_actor_id: login.data!.user!.id,
            p_account_id: source.data!.id,
            p_reason: "La cuenta se reunió con Luis",
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await person.rpc("pay_business_account", {
            p_operation_id: randomUUID(),
            p_business_id: tableBusinessId,
            p_device_id: deviceId,
            p_actor_id: login.data!.user!.id,
            p_account_id: destination.data!.id,
            p_received: "1249",
          })
        ).error,
        null,
      );
      assert.equal(
        (
          await person.rpc("release_business_table", {
            p_business_id: tableBusinessId,
            p_table_id: table.data!.id,
          })
        ).error?.code,
        "55000",
        "a paid account with pending delivery keeps its table occupied",
      );
      const linked = await openAccount("Luis · continuación", null, destination.data!.id);
      assert.equal(linked.error, null);
      assert.equal(
        linked.data?.table_id,
        table.data!.id,
        "a linked account inherits the original table",
      );
      assert.ok(
        (
          await person.rpc("move_business_account_item", {
            p_operation_id: randomUUID(),
            p_business_id: tableBusinessId,
            p_device_id: deviceId,
            p_actor_id: login.data!.user!.id,
            p_source_item_id: movedItems.data![0].id,
            p_destination_account_id: linked.data!.id,
            p_quantity: 1,
          })
        ).error,
        "paid products cannot be transferred",
      );
      const continuationItem = await person.rpc("add_business_account_item", {
        p_operation_id: randomUUID(),
        p_business_id: tableBusinessId,
        p_device_id: deviceId,
        p_actor_id: login.data!.user!.id,
        p_account_id: linked.data!.id,
        p_product_id: quantityProduct.data!,
        p_quantity: 1,
        p_amount: null,
        p_delivered: false,
      });
      assert.equal(
        continuationItem.error,
        null,
        "a paid account with pending delivery can open a linked account on the same table",
      );
      assert.equal(
        (
          await person.rpc("pay_business_account", {
            p_operation_id: randomUUID(),
            p_business_id: tableBusinessId,
            p_device_id: deviceId,
            p_actor_id: login.data!.user!.id,
            p_account_id: linked.data!.id,
            p_received: "333",
          })
        ).error,
        null,
      );
      assert.ok(
        (await person.rpc("list_business_accounts", { p_business_id: tableBusinessId })).data?.some(
          (account) => account.id === destination.data!.id && account.status === "paid",
        ),
        "paid accounts stay visible while delivery is pending",
      );
      assert.equal(
        (
          await person.rpc("release_business_table", {
            p_business_id: tableBusinessId,
            p_table_id: table.data!.id,
          })
        ).error?.code,
        "55000",
        "open and paid-but-undelivered accounts both prevent release",
      );
      for (const item of movedItems.data ?? [])
        assert.equal(
          (
            await person.rpc("mark_business_item_delivered", {
              p_operation_id: randomUUID(),
              p_business_id: tableBusinessId,
              p_device_id: deviceId,
              p_actor_id: login.data!.user!.id,
              p_item_id: item.id,
            })
          ).error,
          null,
        );
      assert.equal(
        (
          await person.rpc("mark_business_item_delivered", {
            p_operation_id: randomUUID(),
            p_business_id: tableBusinessId,
            p_device_id: deviceId,
            p_actor_id: login.data!.user!.id,
            p_item_id: continuationItem.data!.id,
          })
        ).error,
        null,
      );
      const actor = {
        p_business_id: tableBusinessId,
        p_device_id: deviceId,
        p_actor_id: login.data!.user!.id,
      };
      const takeout = (name: string) =>
        person.rpc("create_business_account", {
          ...actor,
          p_operation_id: randomUUID(),
          p_name: name,
          p_service_mode: "takeout",
          p_table_id: table.data!.id,
        });
      const marta = await takeout("Marta");
      const juan = await takeout("Juan");
      const pair = await person.rpc("add_business_account_item", {
        ...actor,
        p_operation_id: randomUUID(),
        p_account_id: marta.data!.id,
        p_product_id: quantityProduct.data!,
        p_quantity: 2,
        p_amount: null,
        p_delivered: false,
      });
      const step = { ...actor, p_item_id: pair.data!.id, p_quantity: 1 };
      for (const movement of [
        "mark_business_item_prepared",
        "mark_business_item_prepared",
        "mark_business_item_delivered",
      ] as const)
        assert.equal(
          (await person.rpc(movement, { ...step, p_operation_id: randomUUID() })).error,
          null,
        );
      assert.equal(
        (
          await person.rpc("move_business_account_item", {
            ...actor,
            p_operation_id: randomUUID(),
            p_source_item_id: pair.data!.id,
            p_destination_account_id: juan.data!.id,
            p_quantity: 1,
          })
        ).error,
        null,
      );
      const halves = await Promise.all(
        [marta, juan].map(async (account) => {
          const [line] = (
            await person.rpc("list_business_account_items", { p_account_id: account.data!.id })
          ).data!;
          return [line.quantity, line.ready_quantity, line.delivered_quantity];
        }),
      );
      assert.deepEqual(
        halves.map(([quantity, ready, delivered]) => [quantity, ready! + delivered!]),
        [
          [1, 1],
          [1, 1],
        ],
        "a split never leaves more served or ready units than the line has",
      );
      const rename = { ...actor, p_account_id: juan.data!.id, p_name: "  Juan y Sofía " };
      assert.equal(
        (await person.rpc("rename_business_account", rename)).data?.name,
        "Juan y Sofía",
      );
      assert.ok(
        (await person.rpc("rename_business_account", { ...rename, p_name: "   " })).error,
        "an account keeps a name",
      );
      assert.ok(
        (
          await person.rpc("rename_business_account", {
            ...rename,
            p_account_id: destination.data!.id,
          })
        ).error,
        "a paid account keeps the name printed on its receipt",
      );
      for (const account of [marta, juan]) {
        const [line] = (
          await person.rpc("list_business_account_items", { p_account_id: account.data!.id })
        ).data!;
        await person.rpc("mark_business_item_delivered", {
          ...actor,
          p_operation_id: randomUUID(),
          p_item_id: line.id,
        });
        await person.rpc("mark_business_item_prepared", {
          ...actor,
          p_operation_id: randomUUID(),
          p_item_id: line.id,
        });
        await person.rpc("mark_business_item_delivered", {
          ...actor,
          p_operation_id: randomUUID(),
          p_item_id: line.id,
        });
        assert.equal(
          (
            await person.rpc("pay_business_account", {
              ...actor,
              p_operation_id: randomUUID(),
              p_account_id: account.data!.id,
              p_received: "333",
            })
          ).error,
          null,
        );
      }
      assert.equal(
        (
          await person.rpc("release_business_table", {
            p_business_id: tableBusinessId,
            p_table_id: table.data!.id,
          })
        ).data?.status,
        "available",
        "explicit release succeeds once every account is terminal",
      );
      const disableTables = await person.rpc("update_business_setup", {
        p_business_id: tableBusinessId,
        p_name: "Mesas y cuentas separadas",
        p_accent: "menta",
        p_currency: "USD",
        p_locale: "es-CO",
        p_time_zone: "America/Bogota",
        p_day_start: "00:00:00",
        p_enabled_modules: ["pedidos"],
      });
      assert.equal(disableTables.error, null, "Mesas can be disabled after explicit release");
      assert.ok(
        (
          await person.rpc("create_business_table", {
            p_business_id: tableBusinessId,
            p_name: "Mesa nueva",
          })
        ).error,
        "disabled Mesas blocks new table writes",
      );
      assert.equal(
        (await person.rpc("list_business_tables", { p_business_id: tableBusinessId })).data?.length,
        2,
        "disabling Mesas preserves table history",
      );
      const freshTableDevice = await person.rpc("get_business_device_snapshot", {
        p_business_id: tableBusinessId,
        p_device_id: deviceId,
      });
      assert.ok(
        (
          freshTableDevice.data as { snapshot: { tables: Array<{ id: string }> } }
        ).snapshot.tables.some((entry) => entry.id === table.data!.id),
        "device snapshots include tables for offline account selection",
      );
    },
  );
  const id = randomUUID();
  const saved = await person.rpc("create_test_operation", {
    p_operation_id: id,
    p_business_id: businessId,
    p_body: { label: "Operación sintética A" },
  });
  assert.equal(saved.error?.code ?? null, null);
  const retried = await person.rpc("create_test_operation", {
    p_operation_id: id,
    p_business_id: businessId,
    p_body: { label: "Operación sintética A" },
  });
  assert.equal(retried.error, null, "retry returns the already committed operation");
  assert.equal(retried.data?.operation_id, id);
  assert.equal(
    (
      await person.rpc("create_test_operation", {
        p_operation_id: id,
        p_business_id: businessId,
        p_body: { label: "Payload distinto" },
      })
    ).error?.code,
    "23505",
    "reusing an operation ID with different contents is rejected",
  );
  const read = await person
    .from("test_operations")
    .select("operation_id,body")
    .eq("operation_id", id)
    .single();
  assert.equal(read.error?.code ?? null, null);
  assert.deepEqual(read.data, { operation_id: id, body: { label: "Operación sintética A" } });
  await t.test("a member uploads and reads exact bytes from private Storage", async () => {
    const path = `${businessId}/${randomUUID()}.txt`;
    const bucket = person.storage.from("business-files");
    const uploaded = await bucket.upload(
      path,
      new Blob(["Comprobante sintético A"], { type: "text/plain" }),
    );
    assert.equal(uploaded.error?.message ?? null, null);
    const downloaded = await bucket.download(path);
    assert.equal(downloaded.error?.message ?? null, null);
    assert.equal(await downloaded.data!.text(), "Comprobante sintético A");
  });
  await t.test(
    "a retried file upload keeps one private path and one linked operation",
    async () => {
      const operationId = randomUUID();
      const path = `${businessId}/${operationId}`;
      const bucket = person.storage.from("business-files");
      assert.equal((await bucket.upload(path, new Blob(["Adjunto sin conexión"]))).error, null);
      assert.equal(
        (await bucket.upload(path, new Blob(["Adjunto sin conexión"]), { upsert: true })).error,
        null,
      );
      const attached = await person.rpc("create_test_operation", {
        p_operation_id: operationId,
        p_business_id: businessId,
        p_body: { label: "Operación con archivo", attachmentPath: path },
      });
      assert.equal(attached.error, null);
      const retry = await person.rpc("create_test_operation", {
        p_operation_id: operationId,
        p_business_id: businessId,
        p_body: { label: "Operación con archivo", attachmentPath: path },
      });
      assert.equal(retry.error, null);
      assert.deepEqual(retry.data?.body, { label: "Operación con archivo", attachmentPath: path });
      assert.equal(await (await bucket.download(path)).data!.text(), "Adjunto sin conexión");
    },
  );
  await t.test("two businesses deny exact-ID record, action and file attacks", async () => {
    const other = client();
    const signupB = await other.auth.signUp({
      email: `nomos-${randomUUID()}@example.test`,
      password: `Local-${randomUUID()}!`,
    });
    assert.equal(signupB.error, null);
    const businessB = await other.rpc("create_test_business", { p_name: "Negocio sintético B" });
    assert.equal(businessB.error, null);
    const otherBusinessId = businessB.data;
    assert.ok(otherBusinessId);
    const otherId = randomUUID();
    const positive = await other.rpc("create_test_operation", {
      p_operation_id: otherId,
      p_business_id: otherBusinessId,
      p_body: { label: "Operación sintética B" },
    });
    assert.equal(positive.error, null);
    const path = `${otherBusinessId}/${randomUUID()}.txt`;
    const uploaded = await other.storage
      .from("business-files")
      .upload(path, new Blob(["Archivo privado B"]));
    assert.equal(uploaded.error, null);

    const recordAttack = await person
      .from("test_operations")
      .select("*")
      .eq("operation_id", otherId);
    assert.equal(recordAttack.error, null);
    assert.deepEqual(recordAttack.data, []);
    const businessAttack = await person
      .from("test_businesses")
      .select("*")
      .eq("id", otherBusinessId);
    assert.equal(businessAttack.error, null);
    assert.deepEqual(businessAttack.data, []);
    const actionAttack = await person.rpc("create_test_operation", {
      p_operation_id: randomUUID(),
      p_business_id: otherBusinessId,
      p_body: { label: "Intrusión" },
    });
    assert.equal(actionAttack.error?.code, "42501");
    const insertAttack = await person.from("test_operations").insert({
      operation_id: randomUUID(),
      business_id: otherBusinessId,
      body: { label: "Intrusión directa" },
    });
    assert.equal(insertAttack.error?.code, "42501");
    const updateAttack = await person
      .from("test_operations")
      .update({ body: { label: "Alterado" } })
      .eq("operation_id", otherId);
    assert.equal(updateAttack.error?.code, "42501");
    const deleteAttack = await person.from("test_operations").delete().eq("operation_id", otherId);
    assert.equal(deleteAttack.error?.code, "42501");
    const escalation = await person.from("business_members").insert({
      business_id: otherBusinessId,
      user_id: login.data.user!.id,
      can_write: true,
    });
    assert.equal(escalation.error?.code, "42501");

    assert.ok((await person.storage.from("business-files").download(path)).error);
    assert.ok(
      (
        await person.storage
          .from("business-files")
          .upload(`${otherBusinessId}/${randomUUID()}.txt`, new Blob(["Intrusión"]))
      ).error,
    );
    assert.ok(
      (
        await person.storage
          .from("business-files")
          .upload(path, new Blob(["Alterado"]), { upsert: true })
      ).error,
    );
    const listing = await person.storage.from("business-files").list(otherBusinessId);
    assert.equal(listing.error, null);
    assert.deepEqual(listing.data, []);
    const publicUrl = other.storage.from("business-files").getPublicUrl(path).data.publicUrl;
    const publicRead = await fetch(publicUrl);
    assert.equal(publicRead.ok, false);

    const unchanged = await other
      .from("test_operations")
      .select("body")
      .eq("operation_id", otherId)
      .single();
    assert.equal(unchanged.error, null);
    assert.deepEqual(unchanged.data?.body, { label: "Operación sintética B" });
    const ownRecords = await other.from("test_operations").select("operation_id");
    assert.equal(ownRecords.error, null);
    assert.deepEqual(ownRecords.data, [{ operation_id: otherId }]);
    const unchangedFile = await other.storage.from("business-files").download(path);
    assert.equal(unchangedFile.error, null);
    assert.equal(await unchangedFile.data!.text(), "Archivo privado B");
  });

  await t.test("no session can read, write, execute actions or fetch private bytes", async () => {
    const anonymous = client();
    assert.equal(
      (await anonymous.from("test_operations").select("*").eq("operation_id", id)).error?.code,
      "42501",
    );
    assert.equal(
      (await anonymous.rpc("create_test_business", { p_name: "Sin sesión" })).error?.code,
      "42501",
    );
    assert.equal(
      (
        await anonymous.rpc("create_test_operation", {
          p_operation_id: randomUUID(),
          p_business_id: businessId,
          p_body: { label: "Sin sesión" },
        })
      ).error?.code,
      "42501",
    );
    assert.ok(
      (
        await anonymous.storage
          .from("business-files")
          .upload(`${businessId}/anonymous.txt`, new Blob(["Sin sesión"]))
      ).error,
    );
    // This path exists: failure cannot be mistaken for a missing file.
    const path = `${businessId}/${randomUUID()}.txt`;
    assert.equal(
      (await person.storage.from("business-files").upload(path, new Blob(["Privado A"]))).error,
      null,
    );
    assert.ok((await anonymous.storage.from("business-files").download(path)).error);
    const wrongLogin = await anonymous.auth.signInWithPassword({
      email,
      password: "Invalid-password!",
    });
    assert.equal(wrongLogin.error?.code, "invalid_credentials");
  });

  await t.test(
    "a read-only member reads own business but cannot write or grant permission",
    async () => {
      const reader = client();
      const signupReader = await reader.auth.signUp({
        email: `nomos-${randomUUID()}@example.test`,
        password: `Local-${randomUUID()}!`,
      });
      assert.equal(signupReader.error, null);
      const readerId = signupReader.data.user!.id;
      // Administrative LOCAL fixture setup only. Every assertion uses the public authenticated API.
      execFileSync(
        "docker",
        [
          "exec",
          "-i",
          "supabase_db_nomos-mvp",
          "psql",
          "-U",
          "postgres",
          "-d",
          "postgres",
          "-v",
          "ON_ERROR_STOP=1",
        ],
        {
          input: `insert into public.business_members(business_id,user_id,can_write) values ('${businessId}','${readerId}',false);`,
          encoding: "utf8",
          stdio: ["pipe", "pipe", "pipe"],
        },
      );
      const readable = await reader
        .from("test_operations")
        .select("body")
        .eq("operation_id", id)
        .single();
      assert.equal(readable.error, null);
      assert.deepEqual(readable.data?.body, { label: "Operación sintética A" });
      assert.equal(
        (
          await reader.rpc("create_test_operation", {
            p_operation_id: randomUUID(),
            p_business_id: businessId,
            p_body: { label: "Sin permiso" },
          })
        ).error?.code,
        "42501",
      );
      assert.equal(
        (await reader.from("business_members").update({ can_write: true }).eq("user_id", readerId))
          .error?.code,
        "42501",
      );
      const path = `${businessId}/${randomUUID()}.txt`;
      assert.equal(
        (await person.storage.from("business-files").upload(path, new Blob(["Lectura autorizada"])))
          .error,
        null,
      );
      const download = await reader.storage.from("business-files").download(path);
      assert.equal(download.error, null);
      assert.equal(await download.data!.text(), "Lectura autorizada");
      assert.ok(
        (
          await reader.storage
            .from("business-files")
            .upload(`${businessId}/${randomUUID()}.txt`, new Blob(["Sin permiso"]))
        ).error,
      );
    },
  );

  await t.test(
    "the shared Zod client saves the minimal contract and rejects malformed input",
    async () => {
      const { testOperationSchema, saveTestOperation } = await import("../src/backend/client.ts");
      const operation = {
        operationId: randomUUID(),
        businessId,
        body: { label: "Contrato validado" },
      };
      assert.deepEqual(await saveTestOperation(person, operation), operation);
      for (const body of [
        {},
        { label: "" },
        { label: 123 },
        { label: "x", extra: true },
        { label: "x".repeat(201) },
      ]) {
        assert.equal(testOperationSchema.safeParse({ ...operation, body }).success, false);
      }
      assert.equal(
        testOperationSchema.safeParse({ ...operation, businessId: "otro-negocio" }).success,
        false,
      );
      await assert.rejects(() => saveTestOperation(person, { ...operation, body: { label: "" } }));
      const emoji = { ...operation, operationId: randomUUID(), body: { label: "🌱".repeat(200) } };
      assert.deepEqual(await saveTestOperation(person, emoji), emoji);
    },
  );

  await t.test(
    "direct HTTP and RPC reject invalid payloads even when Zod is bypassed",
    async () => {
      const session = await person.auth.getSession();
      const headers = {
        apikey: key,
        Authorization: `Bearer ${session.data.session!.access_token}`,
        "Content-Type": "application/json",
      };
      const invalidBodies = [
        null,
        {},
        [],
        "texto",
        { label: "" },
        { label: 123 },
        { label: null },
        { label: "x", extra: true },
        { label: "x".repeat(201) },
      ];
      for (const body of invalidBodies) {
        for (const rpc of [false, true]) {
          const operationId = randomUUID();
          const payload: Record<string, unknown> = rpc
            ? { p_operation_id: operationId, p_business_id: businessId, p_body: body }
            : { operation_id: operationId, business_id: businessId, body };
          const response: Response = await fetch(
            `${url}/rest/v1/${rpc ? "rpc/create_test_operation" : "test_operations"}`,
            {
              method: "POST",
              headers,
              body: JSON.stringify(payload),
            },
          );
          assert.equal(response.status, 400);
          const failure = await response.json();
          assert.ok(failure && typeof failure === "object" && "code" in failure);
          assert.equal(failure.code, body === null ? "23502" : "23514");
          const absent = await person
            .from("test_operations")
            .select("operation_id")
            .eq("operation_id", operationId)
            .maybeSingle();
          assert.equal(absent.error, null);
          assert.equal(absent.data, null);
        }
      }
      const spoofed = await person.from("test_operations").insert({
        operation_id: randomUUID(),
        business_id: businessId,
        body: { label: "Autor elegido por cliente" },
        author_id: login.data.user!.id,
      });
      assert.equal(spoofed.error?.code, "42501");
      const attributed = await person
        .from("test_operations")
        .select("author_id")
        .eq("operation_id", id)
        .single();
      assert.equal(attributed.error, null);
      assert.equal(attributed.data?.author_id, login.data.user!.id);
    },
  );
});

test("preserves and reconciles a second physical payment without automatic refunds", async () => {
  const person = client();
  const email = `nomos-payment-conflict-${randomUUID()}@example.test`;
  const password = `Local-${randomUUID()}!`;
  assert.equal((await person.auth.signUp({ email, password })).error, null);
  assert.equal((await person.auth.signInWithPassword({ email, password })).error, null);
  const created = await person.rpc("create_test_business", { p_name: "Conciliación de cobros" });
  assert.equal(created.error, null);
  const businessId = created.data!;
  assert.equal(
    (
      await person.rpc("update_business_refund_mode", {
        p_business_id: businessId,
        p_mode: "total_only",
      })
    ).error,
    null,
  );
  const session = await person.auth.getSession();
  const actorId = session.data.session!.user.id;
  const deviceId = randomUUID();
  assert.equal(
    (
      await person.rpc("prepare_business_device", {
        p_business_id: businessId,
        p_device_id: deviceId,
        p_name: "Simulador de caja",
        p_user_ids: [actorId],
        p_turn_ends_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      })
    ).error,
    null,
  );
  const cash = await person.rpc("open_business_cash", {
    p_operation_id: randomUUID(),
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
    p_opening_amount: "0",
    p_participating_device_ids: [deviceId],
  });
  assert.equal(cash.error, null);
  const product = await person.rpc("save_business_product", {
    p_business_id: businessId,
    p_product_id: null,
    p_name: "Producto",
    p_price_minor_units: "100",
    p_sale_mode: "quantity",
    p_active: true,
  });
  assert.equal(product.error, null);
  const collect = async (name: string) => {
    const account = await person.rpc("create_business_account", {
      p_operation_id: randomUUID(),
      p_business_id: businessId,
      p_device_id: deviceId,
      p_actor_id: actorId,
      p_name: name,
      p_service_mode: "counter",
    });
    assert.equal(account.error, null);
    const item = await person.rpc("add_business_account_item", {
      p_operation_id: randomUUID(),
      p_business_id: businessId,
      p_device_id: deviceId,
      p_actor_id: actorId,
      p_account_id: account.data!.id,
      p_product_id: product.data!,
      p_quantity: 1,
      p_amount: null,
      p_delivered: true,
    });
    assert.equal(item.error, null);
    const payment = await person.rpc("pay_business_account", {
      p_operation_id: randomUUID(),
      p_business_id: businessId,
      p_device_id: deviceId,
      p_actor_id: actorId,
      p_account_id: account.data!.id,
      p_received: "100",
    });
    assert.equal(payment.error, null);
    return { accountId: account.data!.id, paymentId: payment.data!.id };
  };
  const first = await collect("Cuenta uno");
  const duplicateOperationId = randomUUID();
  assert.ok(
    (
      await person.rpc("pay_business_account", {
        p_operation_id: duplicateOperationId,
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: actorId,
        p_account_id: first.accountId,
        p_received: "100",
      })
    ).error,
    "a second payment attempt is retained for review instead of overwriting the first",
  );
  const duplicate = await person.rpc("record_business_account_payment_conflict", {
    p_operation_id: duplicateOperationId,
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
    p_account_id: first.accountId,
    p_received: "100",
  });
  assert.equal(duplicate.error, null);
  assert.equal(
    (
      await person.rpc("record_business_account_payment_conflict", {
        p_operation_id: duplicateOperationId,
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: actorId,
        p_account_id: first.accountId,
        p_received: "100",
      })
    ).error,
    null,
    "retries keep one conflict",
  );
  assert.equal(
    (
      await person.rpc("create_business_refund", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: actorId,
        p_payment_id: first.paymentId,
        p_item_id: null,
        p_quantity: null,
        p_reason: "Reembolso antes de revisar",
      })
    ).error?.code,
    "55000",
    "a known payment conflict blocks refunds on that account",
  );
  assert.equal(
    (
      await person.rpc("review_business_account_payment_conflict", {
        p_operation_id: duplicateOperationId,
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: actorId,
        p_outcome: "duplicate",
        p_reason: "El segundo registro repitió el mismo cobro",
      })
    ).error,
    null,
  );
  const afterDuplicate = await person.rpc("get_business_cash_summary", {
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
  });
  assert.equal(
    (afterDuplicate.data as { expected_amount_minor_units: string }).expected_amount_minor_units,
    "100",
    "a duplicate does not create another cash movement",
  );
  const second = await collect("Cuenta dos");
  const secondOperationId = randomUUID();
  assert.ok(
    (
      await person.rpc("pay_business_account", {
        p_operation_id: secondOperationId,
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: actorId,
        p_account_id: second.accountId,
        p_received: "100",
      })
    ).error,
  );
  assert.equal(
    (
      await person.rpc("record_business_account_payment_conflict", {
        p_operation_id: secondOperationId,
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: actorId,
        p_account_id: second.accountId,
        p_received: "100",
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("review_business_account_payment_conflict", {
        p_operation_id: secondOperationId,
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: actorId,
        p_outcome: "two_collections",
        p_reason: "Se confirmaron dos cobros físicos",
      })
    ).error,
    null,
  );
  const afterTwo = await person.rpc("get_business_cash_summary", {
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
  });
  assert.equal(
    (afterTwo.data as { expected_amount_minor_units: string }).expected_amount_minor_units,
    "300",
    "a second physical collection is recorded as one explicit cash inflow",
  );
  assert.equal(
    (
      await person.rpc("list_business_account_payment_conflicts", { p_business_id: businessId })
    ).data?.filter((conflict) => conflict.status === "resolved").length,
    2,
  );
});

test("stores idempotent expenses with the business operational day", async () => {
  const person = client(),
    email = `nomos-expense-${randomUUID()}@example.test`,
    password = `Local-${randomUUID()}!`;
  assert.equal((await person.auth.signUp({ email, password })).error, null);
  assert.equal((await person.auth.signInWithPassword({ email, password })).error, null);
  const created = await person.rpc("create_test_business", { p_name: "Gastos locales" });
  assert.equal(created.error, null);
  const businessId = created.data!,
    actorId = (await person.auth.getSession()).data.session!.user.id,
    deviceId = randomUUID();
  assert.equal(
    (
      await person.rpc("update_business_setup", {
        p_business_id: businessId,
        p_name: "Gastos locales",
        p_accent: "menta",
        p_currency: "USD",
        p_locale: "en-US",
        p_time_zone: "America/Bogota",
        p_day_start: "04:00:00",
        p_enabled_modules: ["pedidos", "gastos"],
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("prepare_business_device", {
        p_business_id: businessId,
        p_device_id: deviceId,
        p_name: "Simulador",
        p_user_ids: [actorId],
        p_turn_ends_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      })
    ).error,
    null,
  );
  const register = await person.rpc("open_business_cash", {
    p_operation_id: randomUUID(),
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
    p_opening_amount: "0",
    p_participating_device_ids: [deviceId],
  });
  assert.equal(register.error, null);
  const operationId = randomUUID(),
    recordedAt = "2026-11-25T08:30:00.000Z";
  const args = {
    p_operation_id: operationId,
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
    p_amount: "1250",
    p_description: "Compra de insumos",
    p_receipt_path: `${businessId}/${operationId}`,
    p_recorded_at: recordedAt,
    p_register_id: null,
    p_cash_operation_id: null,
  };
  const first = await person.rpc("create_business_expense", args);
  assert.equal(first.error, null);
  assert.equal(
    first.data?.operational_day,
    "2026-11-24",
    "03:30 local belongs to the prior day when the business day starts at 04:00",
  );
  assert.equal(
    (await person.rpc("create_business_expense", args)).error,
    null,
    "retries must keep the original expense",
  );
  assert.equal(
    (await person.rpc("list_business_expenses", { p_business_id: businessId })).data?.length,
    1,
  );
  assert.equal(
    (await person.rpc("create_business_expense", { ...args, p_amount: "1300" })).error?.code,
    "23505",
    "reusing an operation ID with changed data is rejected",
  );
  const cashExpenseId = randomUUID(),
    cashOperationId = randomUUID();
  const cashArgs = {
    ...args,
    p_operation_id: cashExpenseId,
    p_amount: "300",
    p_description: "Pagado en efectivo",
    p_receipt_path: null,
    p_register_id: register.data!.id,
    p_cash_operation_id: cashOperationId,
  };
  assert.equal((await person.rpc("create_business_expense", cashArgs)).error, null);
  assert.equal(
    (await person.rpc("create_business_expense", cashArgs)).error,
    null,
    "retry does not create another cash outflow",
  );
  const cashSummary = await person.rpc("get_business_cash_summary", {
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
  });
  assert.equal(
    (cashSummary.data as { expected_amount_minor_units: string }).expected_amount_minor_units,
    "-300",
  );
});

test("records independent inventory purchases without guessing package contents", async () => {
  const person = client(),
    email = `nomos-inventory-${randomUUID()}@example.test`,
    password = `Local-${randomUUID()}!`;
  assert.equal((await person.auth.signUp({ email, password })).error, null);
  assert.equal((await person.auth.signInWithPassword({ email, password })).error, null);
  const created = await person.rpc("create_test_business", { p_name: "Inventario independiente" });
  assert.equal(created.error, null);
  const businessId = created.data!,
    actorId = (await person.auth.getSession()).data.session!.user.id,
    deviceId = randomUUID();
  assert.equal(
    (
      await person.rpc("update_business_setup", {
        p_business_id: businessId,
        p_name: "Inventario independiente",
        p_accent: "menta",
        p_currency: "USD",
        p_locale: "en-US",
        p_time_zone: "America/Bogota",
        p_day_start: "04:00:00",
        p_enabled_modules: ["inventario", "gastos", "notas"],
      })
    ).error,
    null,
  );
  const members = await person.rpc("list_business_members", { p_business_id: businessId });
  assert.equal(
    (
      await person.rpc("set_business_member_permissions", {
        p_business_id: businessId,
        p_user_id: actorId,
        p_permissions: {
          ...(members.data![0]!.permissions as Record<string, boolean>),
          "costs.read": true,
        },
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("prepare_business_device", {
        p_business_id: businessId,
        p_device_id: deviceId,
        p_name: "Simulador de inventario",
        p_user_ids: [actorId],
        p_turn_ends_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      })
    ).error,
    null,
  );
  const item = await person.rpc("create_business_inventory_item", {
    p_business_id: businessId,
    p_name: "Harina",
    p_item_kind: "ingredient",
    p_base_unit: "g",
  });
  assert.equal(item.error, null);
  assert.equal(
    (
      await person.rpc("save_business_inventory_presentation", {
        p_business_id: businessId,
        p_item_id: item.data!.id,
        p_name: "Saco de 1 kg",
        p_package_content: 1,
        p_package_unit: "kg",
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("save_business_inventory_presentation", {
        p_business_id: businessId,
        p_item_id: item.data!.id,
        p_name: "Saco de 1 kg",
        p_package_content: 2,
        p_package_unit: "kg",
      })
    ).error,
    null,
    "reusing a presentation name updates its explicit content",
  );
  const presentations = await person.rpc("list_business_inventory_presentations", {
    p_business_id: businessId,
    p_item_id: item.data!.id,
  });
  assert.equal(presentations.data?.length, 1);
  assert.equal(presentations.data?.[0].package_content, 2);
  assert.equal(
    (
      await person.rpc("save_business_inventory_presentation", {
        p_business_id: businessId,
        p_item_id: item.data!.id,
        p_name: "Litro",
        p_package_content: 1,
        p_package_unit: "l",
      })
    ).error?.message,
    "La unidad de presentación no es compatible",
  );
  const operationId = randomUUID(),
    args = {
      p_operation_id: operationId,
      p_business_id: businessId,
      p_device_id: deviceId,
      p_actor_id: actorId,
      p_item_id: item.data!.id,
      p_movement_kind: "purchase",
      p_quantity: null,
      p_unit: null,
      p_package_count: 2,
      p_package_content: 1,
      p_package_unit: "kg",
      p_amount: "3500",
      p_recorded_at: new Date().toISOString(),
    };
  assert.equal(
    (await person.rpc("record_business_inventory_entry", args)).data?.quantity_base,
    2000,
  );
  assert.equal(
    (await person.rpc("record_business_inventory_entry", args)).error,
    null,
    "retry keeps one purchase movement",
  );
  const costInputs = await person.rpc("list_business_recipe_cost_inputs", {
    p_business_id: businessId,
  });
  assert.equal(costInputs.error, null);
  assert.equal(costInputs.data?.[0]?.purchase_amount_minor_units, "3500");
  assert.equal(costInputs.data?.[0]?.quantity_base, "2000.000000");
  const unknown = await person.rpc("record_business_inventory_entry", {
    ...args,
    p_operation_id: randomUUID(),
    p_package_content: null,
    p_package_unit: null,
    p_amount: null,
  });
  assert.equal(unknown.error, null);
  assert.equal(
    unknown.data?.quantity_base,
    null,
    "unknown package content never invents stock quantity",
  );
  assert.equal(
    (
      await person.rpc("record_business_inventory_entry", {
        ...args,
        p_operation_id: randomUUID(),
        p_package_unit: "l",
      })
    ).error?.message,
    "La unidad del paquete no es compatible con la unidad base",
  );
  const items = await person.rpc("list_business_inventory_items", { p_business_id: businessId });
  assert.equal(
    items.data?.[0].quantity_on_hand,
    2000,
    "Inventario works with Pedidos and Gastos disabled",
  );
  const expenseId = randomUUID();
  assert.equal(
    (
      await person.rpc("create_business_expense", {
        p_operation_id: expenseId,
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: actorId,
        p_amount: "3500",
        p_description: "Compra de harina",
        p_receipt_path: null,
        p_recorded_at: new Date().toISOString(),
        p_register_id: null,
        p_cash_operation_id: null,
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("link_business_expense_inventory", {
        p_business_id: businessId,
        p_expense_operation_id: expenseId,
        p_inventory_operation_id: operationId,
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("link_business_expense_inventory", {
        p_business_id: businessId,
        p_expense_operation_id: expenseId,
        p_inventory_operation_id: operationId,
      })
    ).error,
    null,
    "link retry does not duplicate either record",
  );
  const links = await person.rpc("list_business_expense_inventory_links", {
    p_business_id: businessId,
  });
  assert.equal(links.data?.length, 1);
  assert.equal(links.data?.[0].quantity_base, 2000);
});

test("stores notes and versioned recipes without changing inventory", async () => {
  const person = client(),
    email = `nomos-notes-${randomUUID()}@example.test`,
    password = `Local-${randomUUID()}!`;
  assert.equal((await person.auth.signUp({ email, password })).error, null);
  assert.equal((await person.auth.signInWithPassword({ email, password })).error, null);
  const created = await person.rpc("create_test_business", { p_name: "Notas independientes" });
  assert.equal(created.error, null);
  const businessId = created.data!,
    actorId = (await person.auth.getSession()).data.session!.user.id;
  assert.equal(
    (
      await person.rpc("update_business_setup", {
        p_business_id: businessId,
        p_name: "Notas independientes",
        p_accent: "menta",
        p_currency: "USD",
        p_locale: "en-US",
        p_time_zone: "America/Bogota",
        p_day_start: "04:00:00",
        p_enabled_modules: ["notas"],
      })
    ).error,
    null,
  );
  const noteArgs = {
    p_operation_id: randomUUID(),
    p_business_id: businessId,
    p_title: "Masa base",
    p_body: "Reposar 20 minutos",
  };
  assert.equal((await person.rpc("create_business_note", noteArgs)).error, null);
  assert.equal(
    (await person.rpc("create_business_note", noteArgs)).error,
    null,
    "retry preserves the original note",
  );
  const notes = await person.rpc("list_business_notes", { p_business_id: businessId });
  assert.equal(notes.data?.length, 1);
  assert.equal(notes.data?.[0].created_by, actorId);
  const recipeArgs = {
    p_operation_id: randomUUID(),
    p_business_id: businessId,
    p_recipe_id: null,
    p_name: "Masa",
    p_description: "Receta de referencia",
    p_yield_quantity: null,
    p_yield_unit: null,
    p_ingredients: [{ name: "Harina", quantity: 100, unit: "g", inventory_item_id: null }],
  };
  const recipe = await person.rpc("save_business_recipe", recipeArgs);
  assert.equal(recipe.error, null);
  assert.equal(recipe.data?.version, 1);
  const next = await person.rpc("save_business_recipe", {
    ...recipeArgs,
    p_operation_id: randomUUID(),
    p_recipe_id: recipe.data!.id,
    p_ingredients: [{ name: "Harina", quantity: 120, unit: "g", inventory_item_id: null }],
  });
  assert.equal(next.error, null);
  assert.equal(next.data?.version, 2);
  assert.equal(
    (
      await person.rpc("save_business_recipe", {
        ...recipeArgs,
        p_operation_id: randomUUID(),
        p_recipe_id: next.data!.id,
        p_yield_quantity: 0,
      })
    ).error?.message,
    "Receta inválida",
  );
  const recipes = await person.rpc("list_business_recipes", { p_business_id: businessId });
  assert.equal(recipes.data?.length, 1);
  const latestRecipe = recipes.data?.[0];
  assert.ok(latestRecipe);
  assert.equal(latestRecipe.version, 2);
  const recipeIngredients = latestRecipe.ingredients as { quantity: string }[];
  assert.equal(recipeIngredients[0]?.quantity, "120.000000");
  const setup = await person
    .from("test_businesses")
    .select("enabled_modules")
    .eq("id", businessId)
    .single();
  assert.deepEqual(
    setup.data?.enabled_modules as string[],
    ["notas"],
    "Notes works with Inventory disabled",
  );
});

test("controlled finished goods reserve per device and consume only on delivery", async () => {
  const person = client(),
    email = `nomos-controlled-stock-${randomUUID()}@example.test`,
    password = `Local-${randomUUID()}!`;
  assert.equal((await person.auth.signUp({ email, password })).error, null);
  assert.equal((await person.auth.signInWithPassword({ email, password })).error, null);
  const created = await person.rpc("create_test_business", { p_name: "Control por celular" });
  assert.equal(created.error, null);
  const businessId = created.data!,
    actorId = (await person.auth.getSession()).data.session!.user.id,
    deviceA = randomUUID(),
    deviceB = randomUUID(),
    deviceC = randomUUID();
  assert.equal(
    (
      await person.rpc("update_business_setup", {
        p_business_id: businessId,
        p_name: "Control por celular",
        p_accent: "menta",
        p_currency: "USD",
        p_locale: "en-US",
        p_time_zone: "America/Bogota",
        p_day_start: "04:00:00",
        p_enabled_modules: ["pedidos", "inventario"],
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("update_business_sales_rules", {
        p_business_id: businessId,
        p_cash_mode: "exact",
        p_counter_timing: "after_service",
        p_takeout_timing: "after_service",
        p_refund_mode: "disabled",
      })
    ).error,
    null,
  );
  const productId = (
    await person.rpc("save_business_product", {
      p_business_id: businessId,
      p_product_id: null,
      p_name: "Café",
      p_price_minor_units: "1200",
      p_sale_mode: "quantity",
      p_active: true,
    })
  ).data!;
  const stock = await person.rpc("create_business_inventory_item", {
    p_business_id: businessId,
    p_name: "Café",
    p_item_kind: "product",
    p_base_unit: "unit",
    p_product_id: productId,
  });
  assert.equal(stock.error, null);
  for (const [deviceId, name] of [
    [deviceA, "Simulador A"],
    [deviceB, "Simulador B"],
    [deviceC, "Simulador sin cupo"],
  ] as const) {
    assert.equal(
      (
        await person.rpc("prepare_business_device", {
          p_business_id: businessId,
          p_device_id: deviceId,
          p_name: name,
          p_user_ids: [actorId],
          p_turn_ends_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        })
      ).error,
      null,
    );
    const latest = (
      await person.rpc("get_business_device_snapshot", {
        p_business_id: businessId,
        p_device_id: deviceId,
      })
    ).data as { revision: number; snapshot: Json };
    assert.equal(
      (
        await person.rpc("acknowledge_business_device_sync", {
          p_business_id: businessId,
          p_device_id: deviceId,
          p_revision: latest.revision,
          p_snapshot: latest.snapshot,
        })
      ).error,
      null,
    );
  }
  assert.equal(
    (
      await person.rpc("record_business_inventory_entry", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceA,
        p_actor_id: actorId,
        p_item_id: stock.data!.id,
        p_movement_kind: "manual_entry",
        p_quantity: 5,
        p_unit: "unit",
        p_package_count: null,
        p_package_content: null,
        p_package_unit: null,
        p_amount: null,
        p_recorded_at: new Date().toISOString(),
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("set_business_inventory_device_allocations", {
        p_business_id: businessId,
        p_item_id: stock.data!.id,
        p_allocations: [
          { device_id: deviceA, quantity: 3 },
          { device_id: deviceB, quantity: 2 },
        ],
      })
    ).error,
    null,
  );
  const register = await person.rpc("open_business_cash", {
    p_operation_id: randomUUID(),
    p_business_id: businessId,
    p_device_id: deviceA,
    p_actor_id: actorId,
    p_opening_amount: "0",
    p_participating_device_ids: [deviceA, deviceB, deviceC],
  });
  assert.equal(register.error, null);
  const accountA = await person.rpc("create_business_account", {
    p_operation_id: randomUUID(),
    p_business_id: businessId,
    p_device_id: deviceA,
    p_actor_id: actorId,
    p_name: "A",
    p_service_mode: "counter",
  });
  assert.equal(accountA.error, null);
  const saleOperation = randomUUID(),
    saleArgs = {
      p_operation_id: saleOperation,
      p_business_id: businessId,
      p_device_id: deviceA,
      p_actor_id: actorId,
      p_account_id: accountA.data!.id,
      p_product_id: productId,
      p_quantity: 3,
      p_amount: null,
      p_delivered: false,
    };
  const sale = await person.rpc("add_business_account_item", saleArgs);
  assert.equal(sale.error, null);
  assert.equal(
    (await person.rpc("add_business_account_item", saleArgs)).error,
    null,
    "retry does not duplicate the reservation",
  );
  const capacityA = await person.rpc("list_business_inventory_sales_capacity", {
    p_business_id: businessId,
    p_device_id: deviceA,
    p_actor_id: actorId,
  });
  assert.equal(capacityA.data?.[0]?.available_quantity, 0);
  assert.equal(capacityA.data?.[0]?.reserved_quantity, 3);
  assert.equal(capacityA.data?.[0]?.quantity_on_hand, 5);
  const accountB = await person.rpc("create_business_account", {
    p_operation_id: randomUUID(),
    p_business_id: businessId,
    p_device_id: deviceB,
    p_actor_id: actorId,
    p_name: "B",
    p_service_mode: "counter",
  });
  assert.equal(accountB.error, null);
  const tooMany = await person.rpc("add_business_account_item", {
    ...saleArgs,
    p_operation_id: randomUUID(),
    p_device_id: deviceB,
    p_account_id: accountB.data!.id,
    p_quantity: 3,
  });
  assert.equal(
    tooMany.error?.message,
    "Este celular agotó su cupo para este producto",
    "a device cannot spend another device allocation",
  );
  const saleBArgs = {
    ...saleArgs,
    p_operation_id: randomUUID(),
    p_device_id: deviceB,
    p_account_id: accountB.data!.id,
    p_quantity: 2,
    p_delivered: true,
  };
  const saleB = await person.rpc("add_business_account_item", saleBArgs);
  assert.equal(saleB.error, null, "the second device can consume only its own allocation");
  assert.equal(
    (await person.rpc("add_business_account_item", saleBArgs)).error,
    null,
    "retry of an already-delivered sale does not consume twice",
  );
  const capacityB = await person.rpc("list_business_inventory_sales_capacity", {
    p_business_id: businessId,
    p_device_id: deviceB,
    p_actor_id: actorId,
  });
  assert.equal(capacityB.data?.[0]?.available_quantity, 0);
  assert.equal(capacityB.data?.[0]?.reserved_quantity, 0);
  assert.equal(capacityB.data?.[0]?.quantity_on_hand, 3);
  const capacityC = await person.rpc("list_business_inventory_sales_capacity", {
    p_business_id: businessId,
    p_device_id: deviceC,
    p_actor_id: actorId,
  });
  assert.equal(capacityC.data?.[0]?.product_id, productId);
  assert.equal(
    capacityC.data?.[0]?.available_quantity,
    0,
    "controlled goods remain visible as controlled even with no allocation row",
  );
  const accountC = await person.rpc("create_business_account", {
    p_operation_id: randomUUID(),
    p_business_id: businessId,
    p_device_id: deviceC,
    p_actor_id: actorId,
    p_name: "Sin cupo",
    p_service_mode: "counter",
  });
  assert.equal(accountC.error, null);
  assert.equal(
    (
      await person.rpc("add_business_account_item", {
        ...saleArgs,
        p_operation_id: randomUUID(),
        p_device_id: deviceC,
        p_account_id: accountC.data!.id,
        p_quantity: 1,
      })
    ).error?.message,
    "Este celular agotó su cupo para este producto",
  );
  assert.equal(
    (
      await person.rpc("mark_business_item_prepared", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceA,
        p_actor_id: actorId,
        p_item_id: sale.data!.id,
        p_quantity: 3,
        p_recorded_at: new Date().toISOString(),
      })
    ).error,
    null,
  );
  const deliveredOperation = randomUUID(),
    deliveryArgs = {
      p_operation_id: deliveredOperation,
      p_business_id: businessId,
      p_device_id: deviceA,
      p_actor_id: actorId,
      p_item_id: sale.data!.id,
      p_quantity: 1,
      p_recorded_at: new Date().toISOString(),
    };
  assert.equal((await person.rpc("mark_business_item_delivered", deliveryArgs)).error, null);
  assert.equal(
    (await person.rpc("mark_business_item_delivered", deliveryArgs)).error,
    null,
    "retry does not consume a second time",
  );
  const afterDelivery = await person.rpc("list_business_inventory_sales_capacity", {
    p_business_id: businessId,
    p_device_id: deviceA,
    p_actor_id: actorId,
  });
  assert.equal(afterDelivery.data?.[0]?.available_quantity, 0);
  assert.equal(afterDelivery.data?.[0]?.reserved_quantity, 2);
  assert.equal(afterDelivery.data?.[0]?.quantity_on_hand, 2);
  const itemRows = await person.rpc("list_business_inventory_items", { p_business_id: businessId });
  assert.equal(
    itemRows.data?.[0]?.quantity_on_hand,
    2,
    "direct delivery and one partial delivery consume three finished units; preparation consumes none",
  );
});

test("splitting a controlled sale moves its reservation without duplicating it", async () => {
  const person = client(),
    email = `nomos-controlled-split-${randomUUID()}@example.test`,
    password = `Local-${randomUUID()}!`;
  assert.equal((await person.auth.signUp({ email, password })).error, null);
  assert.equal((await person.auth.signInWithPassword({ email, password })).error, null);
  const created = await person.rpc("create_test_business", { p_name: "Separar producto con cupo" });
  assert.equal(created.error, null);
  const businessId = created.data!,
    actorId = (await person.auth.getSession()).data.session!.user.id,
    deviceId = randomUUID();
  assert.equal(
    (
      await person.rpc("update_business_setup", {
        p_business_id: businessId,
        p_name: "Separar producto con cupo",
        p_accent: "menta",
        p_currency: "USD",
        p_locale: "en-US",
        p_time_zone: "America/Bogota",
        p_day_start: "04:00:00",
        p_enabled_modules: ["pedidos", "mesas", "inventario"],
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("update_business_sales_rules", {
        p_business_id: businessId,
        p_cash_mode: "exact",
        p_counter_timing: "after_service",
        p_takeout_timing: "after_service",
        p_refund_mode: "disabled",
      })
    ).error,
    null,
  );
  const productId = (
    await person.rpc("save_business_product", {
      p_business_id: businessId,
      p_product_id: null,
      p_name: "Jugo",
      p_price_minor_units: "900",
      p_sale_mode: "quantity",
      p_active: true,
    })
  ).data!;
  const stock = (
    await person.rpc("create_business_inventory_item", {
      p_business_id: businessId,
      p_name: "Jugo",
      p_item_kind: "product",
      p_base_unit: "unit",
      p_product_id: productId,
    })
  ).data!;
  assert.equal(
    (
      await person.rpc("prepare_business_device", {
        p_business_id: businessId,
        p_device_id: deviceId,
        p_name: "Simulador de mesa",
        p_user_ids: [actorId],
        p_turn_ends_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("record_business_inventory_entry", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: actorId,
        p_item_id: stock.id,
        p_movement_kind: "manual_entry",
        p_quantity: 5,
        p_unit: "unit",
        p_package_count: null,
        p_package_content: null,
        p_package_unit: null,
        p_amount: null,
        p_recorded_at: new Date().toISOString(),
      })
    ).error,
    null,
  );
  const table = (
    await person.rpc("create_business_table", { p_business_id: businessId, p_name: "Mesa 1" })
  ).data!;
  const latest = (
    await person.rpc("get_business_device_snapshot", {
      p_business_id: businessId,
      p_device_id: deviceId,
    })
  ).data as { revision: number; snapshot: Json };
  assert.equal(
    (
      await person.rpc("acknowledge_business_device_sync", {
        p_business_id: businessId,
        p_device_id: deviceId,
        p_revision: latest.revision,
        p_snapshot: latest.snapshot,
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("set_business_inventory_device_allocations", {
        p_business_id: businessId,
        p_item_id: stock.id,
        p_allocations: [{ device_id: deviceId, quantity: 5 }],
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("open_business_cash", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: actorId,
        p_opening_amount: "0",
        p_participating_device_ids: [deviceId],
      })
    ).error,
    null,
  );
  const accountArgs = (name: string) =>
    person.rpc("create_business_account", {
      p_operation_id: randomUUID(),
      p_business_id: businessId,
      p_device_id: deviceId,
      p_actor_id: actorId,
      p_name: name,
      p_service_mode: "counter",
      p_table_id: table.id,
    });
  const source = await accountArgs("Origen"),
    destination = await accountArgs("Destino");
  assert.equal(source.error, null);
  assert.equal(destination.error, null);
  const sale = await person.rpc("add_business_account_item", {
    p_operation_id: randomUUID(),
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
    p_account_id: source.data!.id,
    p_product_id: productId,
    p_quantity: 3,
    p_amount: null,
    p_delivered: false,
  });
  assert.equal(sale.error, null);
  const transferOperation = randomUUID(),
    transferArgs = {
      p_operation_id: transferOperation,
      p_business_id: businessId,
      p_device_id: deviceId,
      p_actor_id: actorId,
      p_source_item_id: sale.data!.id,
      p_destination_account_id: destination.data!.id,
      p_quantity: 1,
    };
  assert.equal((await person.rpc("move_business_account_item", transferArgs)).error, null);
  assert.equal(
    (await person.rpc("move_business_account_item", transferArgs)).error,
    null,
    "retry does not copy another reserved quantity",
  );
  const reserved = await person.rpc("list_business_inventory_sales_capacity", {
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
  });
  assert.equal(reserved.data?.[0]?.reserved_quantity, 3);
  const destinationItems = await person.rpc("list_business_account_items", {
    p_account_id: destination.data!.id,
  });
  assert.equal(destinationItems.data?.length, 1);
  const deliveryArgs = {
    p_operation_id: randomUUID(),
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
    p_item_id: destinationItems.data![0]!.id,
    p_quantity: 1,
    p_recorded_at: new Date().toISOString(),
  };
  assert.equal((await person.rpc("mark_business_item_delivered", deliveryArgs)).error, null);
  const afterDelivery = await person.rpc("list_business_inventory_sales_capacity", {
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
  });
  assert.equal(afterDelivery.data?.[0]?.reserved_quantity, 2);
  assert.equal(afterDelivery.data?.[0]?.quantity_on_hand, 4);
});

test("recipe sales keep their accepted recipe version and consume exact ingredient totals", async () => {
  const person = client(),
    email = `nomos-recipe-consumption-${randomUUID()}@example.test`,
    password = `Local-${randomUUID()}!`;
  assert.equal((await person.auth.signUp({ email, password })).error, null);
  assert.equal((await person.auth.signInWithPassword({ email, password })).error, null);
  const created = await person.rpc("create_test_business", { p_name: "Consumo por receta" });
  assert.equal(created.error, null);
  const businessId = created.data!,
    actorId = (await person.auth.getSession()).data.session!.user.id,
    deviceId = randomUUID();
  assert.equal(
    (
      await person.rpc("update_business_setup", {
        p_business_id: businessId,
        p_name: "Consumo por receta",
        p_accent: "menta",
        p_currency: "USD",
        p_locale: "en-US",
        p_time_zone: "America/Bogota",
        p_day_start: "04:00:00",
        p_enabled_modules: ["pedidos", "inventario", "notas", "mesas"],
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("update_business_sales_rules", {
        p_business_id: businessId,
        p_cash_mode: "exact",
        p_counter_timing: "after_service",
        p_takeout_timing: "after_service",
        p_refund_mode: "total_and_items",
      })
    ).error,
    null,
  );
  const productId = (
    await person.rpc("save_business_product", {
      p_business_id: businessId,
      p_product_id: null,
      p_name: "Café",
      p_price_minor_units: "1200",
      p_sale_mode: "quantity",
      p_active: true,
    })
  ).data!;
  const flour = (
    await person.rpc("create_business_inventory_item", {
      p_business_id: businessId,
      p_name: "Harina",
      p_item_kind: "ingredient",
      p_base_unit: "g",
    })
  ).data!;
  const recipeArgs = {
    p_operation_id: randomUUID(),
    p_business_id: businessId,
    p_recipe_id: null,
    p_name: "Base de 3 cafés",
    p_description: "Proporción base",
    p_yield_quantity: 3,
    p_yield_unit: "unit",
    p_ingredients: [{ name: "Harina", quantity: 100, unit: "g", inventory_item_id: flour.id }],
  };
  const recipe = await person.rpc("save_business_recipe", recipeArgs);
  assert.equal(recipe.error, null);
  assert.equal(
    (
      await person.rpc("prepare_business_device", {
        p_business_id: businessId,
        p_device_id: deviceId,
        p_name: "Simulador de cocina",
        p_user_ids: [actorId],
        p_turn_ends_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      })
    ).error,
    null,
  );
  const acknowledge = async () => {
    const latest = (
      await person.rpc("get_business_device_snapshot", {
        p_business_id: businessId,
        p_device_id: deviceId,
      })
    ).data as { revision: number; snapshot: Json };
    assert.equal(
      (
        await person.rpc("acknowledge_business_device_sync", {
          p_business_id: businessId,
          p_device_id: deviceId,
          p_revision: latest.revision,
          p_snapshot: latest.snapshot,
        })
      ).error,
      null,
    );
  };
  await acknowledge();
  assert.equal(
    (
      await person.rpc("save_business_product_recipe_link", {
        p_business_id: businessId,
        p_product_id: productId,
        p_recipe_id: recipe.data!.id,
      })
    ).error,
    null,
  );
  await acknowledge();
  assert.equal(
    (
      await person.rpc("record_business_inventory_entry", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: actorId,
        p_item_id: flour.id,
        p_movement_kind: "manual_entry",
        p_quantity: 240,
        p_unit: "g",
        p_package_count: null,
        p_package_content: null,
        p_package_unit: null,
        p_amount: null,
        p_recorded_at: new Date().toISOString(),
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("set_business_inventory_device_allocations", {
        p_business_id: businessId,
        p_item_id: flour.id,
        p_allocations: [{ device_id: deviceId, quantity: 240 }],
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("update_business_setup", {
        p_business_id: businessId,
        p_name: "Consumo por receta",
        p_accent: "menta",
        p_currency: "USD",
        p_locale: "en-US",
        p_time_zone: "America/Bogota",
        p_day_start: "04:00:00",
        p_enabled_modules: ["pedidos", "inventario", "mesas"],
      })
    ).error,
    null,
  );
  await acknowledge();
  const table = (
    await person.rpc("create_business_table", { p_business_id: businessId, p_name: "Mesa receta" })
  ).data!;
  assert.equal(
    (
      await person.rpc("open_business_cash", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: actorId,
        p_opening_amount: "0",
        p_participating_device_ids: [deviceId],
      })
    ).error,
    null,
  );
  const account = await person.rpc("create_business_account", {
    p_operation_id: randomUUID(),
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
    p_name: "Mesa",
    p_service_mode: "counter",
    p_table_id: table.id,
  });
  assert.equal(account.error, null);
  const destination = await person.rpc("create_business_account", {
    p_operation_id: randomUUID(),
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
    p_name: "Cuenta separada",
    p_service_mode: "counter",
    p_table_id: table.id,
  });
  assert.equal(destination.error, null);
  const oldLines: Database["public"]["Tables"]["business_account_items"]["Row"][] = [];
  const addRecipeLine = async (
    quantity: number,
  ): Promise<Database["public"]["Tables"]["business_account_items"]["Row"]> => {
    const result = await person.rpc("add_business_account_item", {
      p_operation_id: randomUUID(),
      p_business_id: businessId,
      p_device_id: deviceId,
      p_actor_id: actorId,
      p_account_id: account.data!.id,
      p_product_id: productId,
      p_quantity: quantity,
      p_amount: null,
      p_delivered: false,
    });
    assert.equal(result.error, null);
    assert.ok(result.data);
    return result.data;
  };
  oldLines.push(await addRecipeLine(3));
  const oldCapacity = await person.rpc("list_business_inventory_sales_capacity", {
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
  });
  assert.equal(oldCapacity.data?.[0]?.available_quantity, 4);
  assert.equal(oldCapacity.data?.[0]?.reserved_quantity, 3);
  assert.equal(oldCapacity.data?.[0]?.recipe_version, 1);
  await acknowledge();
  assert.equal(
    (
      await person.rpc("update_business_setup", {
        p_business_id: businessId,
        p_name: "Consumo por receta",
        p_accent: "menta",
        p_currency: "USD",
        p_locale: "en-US",
        p_time_zone: "America/Bogota",
        p_day_start: "04:00:00",
        p_enabled_modules: ["pedidos", "inventario", "notas", "mesas"],
      })
    ).error,
    null,
  );
  await acknowledge();
  const nextRecipe = await person.rpc("save_business_recipe", {
    ...recipeArgs,
    p_operation_id: randomUUID(),
    p_recipe_id: recipe.data!.id,
    p_ingredients: [{ name: "Harina", quantity: 120, unit: "g", inventory_item_id: flour.id }],
  });
  assert.equal(nextRecipe.error, null);
  assert.equal(nextRecipe.data?.version, 2);
  await acknowledge();
  const switchedRecipe = await person.rpc("save_business_recipe", {
    ...recipeArgs,
    p_operation_id: randomUUID(),
    p_recipe_id: null,
    p_name: "Base alternativa",
    p_ingredients: [{ name: "Harina", quantity: 120, unit: "g", inventory_item_id: flour.id }],
  });
  assert.equal(switchedRecipe.error, null);
  await acknowledge();
  assert.equal(
    (
      await person.rpc("save_business_product_recipe_link", {
        p_business_id: businessId,
        p_product_id: productId,
        p_recipe_id: switchedRecipe.data!.id,
      })
    ).error,
    null,
  );
  await acknowledge();
  const noRecipeAtAcceptanceAccount = await person.rpc("create_business_account", {
    p_operation_id: randomUUID(),
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
    p_name: "Sin receta al aceptar",
    p_service_mode: "counter",
    p_table_id: table.id,
  });
  assert.equal(noRecipeAtAcceptanceAccount.error, null);
  assert.equal(
    (
      await person.rpc("add_business_account_item", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: actorId,
        p_account_id: noRecipeAtAcceptanceAccount.data!.id,
        p_product_id: productId,
        p_quantity: 1,
        p_amount: null,
        p_delivered: false,
        p_recipe_id: null,
        p_recipe_version: null,
        p_recipe_snapshot_known: true,
      })
    ).error,
    null,
    "an offline order accepted with no recipe does not adopt one attached before sync",
  );
  const afterNoRecipeAcceptance = await person.rpc("list_business_inventory_sales_capacity", {
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
  });
  assert.equal(
    afterNoRecipeAcceptance.data?.[0]?.reserved_quantity,
    3,
    "the order with an accepted empty recipe snapshot reserves no ingredients",
  );
  const oldRecipeAtAcceptanceAccount = await person.rpc("create_business_account", {
    p_operation_id: randomUUID(),
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
    p_name: "Receta anterior al aceptar",
    p_service_mode: "counter",
    p_table_id: table.id,
  });
  assert.equal(oldRecipeAtAcceptanceAccount.error, null);
  assert.equal(
    (
      await person.rpc("add_business_account_item", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: actorId,
        p_account_id: oldRecipeAtAcceptanceAccount.data!.id,
        p_product_id: productId,
        p_quantity: 1,
        p_amount: null,
        p_delivered: true,
        p_recipe_id: recipe.data!.id,
        p_recipe_version: 1,
        p_recipe_snapshot_known: true,
      })
    ).error,
    null,
    "an offline order accepted with an older recipe still uses its original recipe after the product link changes",
  );
  const cancelledSale = await person.rpc("add_business_account_item", {
    p_operation_id: randomUUID(),
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
    p_account_id: account.data!.id,
    p_product_id: productId,
    p_quantity: 1,
    p_amount: null,
    p_delivered: false,
  });
  assert.equal(cancelledSale.error, null, "a new line in the same account uses the current recipe");
  const transfer = await person.rpc("move_business_account_item", {
    p_operation_id: randomUUID(),
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
    p_source_item_id: oldLines[0]!.id,
    p_destination_account_id: destination.data!.id,
    p_quantity: 1,
  });
  assert.equal(
    transfer.error,
    null,
    "splitting a recipe line moves its reservation to the destination line",
  );
  const paid = await person.rpc("pay_business_account", {
    p_operation_id: randomUUID(),
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
    p_account_id: account.data!.id,
    p_received: "3600",
  });
  assert.equal(paid.error, null);
  assert.equal(
    (
      await person.rpc("create_business_refund", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: actorId,
        p_payment_id: paid.data!.id,
        p_item_id: cancelledSale.data!.id,
        p_quantity: 1,
        p_reason: "Preparación cancelada",
        p_recorded_at: new Date().toISOString(),
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("cancel_paid_business_item", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: actorId,
        p_item_id: cancelledSale.data!.id,
        p_reason: "Preparación cancelada",
        p_recorded_at: new Date().toISOString(),
      })
    ).error,
    null,
  );
  const afterCancel = await person.rpc("list_business_inventory_sales_capacity", {
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
  });
  assert.equal(
    afterCancel.data?.[0]?.reserved_quantity,
    3,
    "cancel frees the exact recipe reservation without recalculating the version-one line",
  );
  const replacement = await person.rpc("add_business_account_item", {
    p_operation_id: randomUUID(),
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
    p_account_id: destination.data!.id,
    p_product_id: productId,
    p_quantity: 1,
    p_amount: null,
    p_delivered: false,
  });
  assert.equal(replacement.error, null, "a later sale can reserve the returned recipe capacity");
  const directArgs = {
    p_operation_id: randomUUID(),
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
    p_account_id: destination.data!.id,
    p_product_id: productId,
    p_quantity: 1,
    p_amount: null,
    p_delivered: true,
  };
  assert.equal(
    (await person.rpc("add_business_account_item", directArgs)).error,
    null,
    "already-delivered recipe sales consume on registration",
  );
  assert.equal(
    (await person.rpc("add_business_account_item", directArgs)).error,
    null,
    "retrying an already-delivered recipe sale does not consume twice",
  );
  const splitCapacity = await person.rpc("list_business_inventory_sales_capacity", {
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
  });
  assert.equal(splitCapacity.data?.[0]?.available_quantity, 0);
  assert.equal(splitCapacity.data?.[0]?.reserved_quantity, 4);
  for (const [itemId, quantity] of [
    [oldLines[0]!.id, 2],
    [transfer.data!.destination_item_id, 1],
    [replacement.data!.id, 1],
  ] as const)
    assert.equal(
      (
        await person.rpc("mark_business_item_prepared", {
          p_operation_id: randomUUID(),
          p_business_id: businessId,
          p_device_id: deviceId,
          p_actor_id: actorId,
          p_item_id: itemId,
          p_quantity: quantity,
          p_recorded_at: new Date().toISOString(),
        })
      ).error,
      null,
    );
  const flourAfter = await person.rpc("list_business_inventory_items", {
    p_business_id: businessId,
  });
  assert.ok(
    Math.abs(
      Number(flourAfter.data?.find((item) => item.id === flour.id)?.quantity_on_hand) - 26.666667,
    ) < 0.000001,
    "the old accepted v1 sale consumes its historical fraction while replacement and direct sales use the newly linked recipe",
  );
});

test("inventory loss, physical returns and reactivation counts preserve stock without refunds", async () => {
  const person = client(),
    email = `nomos-inventory-exceptions-${randomUUID()}@example.test`,
    password = `Local-${randomUUID()}!`;
  assert.equal((await person.auth.signUp({ email, password })).error, null);
  assert.equal((await person.auth.signInWithPassword({ email, password })).error, null);
  const created = await person.rpc("create_test_business", { p_name: "Excepciones de Inventario" });
  assert.equal(created.error, null);
  const businessId = created.data!,
    actorId = (await person.auth.getSession()).data.session!.user.id,
    deviceId = randomUUID();
  const basePermissions = {
    "business.configure": true,
    "team.manage": true,
    "catalog.manage": true,
    "orders.write": true,
    "tables.write": true,
    "inventory.write": true,
    "inventory.adjust": true,
    "expenses.write": true,
    "notes.write": true,
    "devices.authorize": true,
    "devices.revoke": true,
    "operations.review": true,
    "cash.open": true,
    "cash.collect": true,
    "costs.read": true,
  };
  assert.equal(
    (
      await person.rpc("set_business_member_permissions", {
        p_business_id: businessId,
        p_user_id: actorId,
        p_permissions: basePermissions,
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("update_business_setup", {
        p_business_id: businessId,
        p_name: "Excepciones de Inventario",
        p_accent: "menta",
        p_currency: "USD",
        p_locale: "en-US",
        p_time_zone: "America/Bogota",
        p_day_start: "04:00:00",
        p_enabled_modules: ["pedidos", "inventario"],
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("update_business_sales_rules", {
        p_business_id: businessId,
        p_cash_mode: "exact",
        p_counter_timing: "after_service",
        p_takeout_timing: "after_service",
        p_refund_mode: "total_and_items",
      })
    ).error,
    null,
  );
  const productId = (
    await person.rpc("save_business_product", {
      p_business_id: businessId,
      p_product_id: null,
      p_name: "Jugo",
      p_price_minor_units: "900",
      p_sale_mode: "quantity",
      p_active: true,
    })
  ).data!;
  const stock = (
    await person.rpc("create_business_inventory_item", {
      p_business_id: businessId,
      p_name: "Jugo",
      p_item_kind: "product",
      p_base_unit: "unit",
      p_product_id: productId,
    })
  ).data!;
  assert.equal(
    (
      await person.rpc("prepare_business_device", {
        p_business_id: businessId,
        p_device_id: deviceId,
        p_name: "Simulador",
        p_user_ids: [actorId],
        p_turn_ends_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("record_business_inventory_entry", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: actorId,
        p_item_id: stock.id,
        p_movement_kind: "manual_entry",
        p_quantity: 5,
        p_unit: "unit",
        p_package_count: null,
        p_package_content: null,
        p_package_unit: null,
        p_amount: null,
        p_recorded_at: new Date().toISOString(),
      })
    ).error,
    null,
  );
  const snapshot = (
    await person.rpc("get_business_device_snapshot", {
      p_business_id: businessId,
      p_device_id: deviceId,
    })
  ).data as { revision: number; snapshot: Json };
  assert.equal(
    (
      await person.rpc("acknowledge_business_device_sync", {
        p_business_id: businessId,
        p_device_id: deviceId,
        p_revision: snapshot.revision,
        p_snapshot: snapshot.snapshot,
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("set_business_inventory_device_allocations", {
        p_business_id: businessId,
        p_item_id: stock.id,
        p_allocations: [{ device_id: deviceId, quantity: 5 }],
      })
    ).error,
    null,
  );
  const surplusId = randomUUID(),
    surplusArgs = {
      p_operation_id: surplusId,
      p_business_id: businessId,
      p_device_id: deviceId,
      p_actor_id: actorId,
      p_item_id: stock.id,
      p_kind: "surplus",
      p_quantity: 1,
      p_reason: "Conteo físico superior al saldo",
      p_returned_item_id: null,
    };
  assert.equal((await person.rpc("record_business_inventory_adjustment", surplusArgs)).error, null);
  assert.equal(
    (await person.rpc("record_business_inventory_adjustment", surplusArgs)).error,
    null,
    "retry does not add the physical surplus twice",
  );
  const lossId = randomUUID(),
    lossArgs = {
      p_operation_id: lossId,
      p_business_id: businessId,
      p_device_id: deviceId,
      p_actor_id: actorId,
      p_item_id: stock.id,
      p_kind: "loss",
      p_quantity: 2,
      p_reason: "Envase roto",
    };
  assert.equal((await person.rpc("record_business_inventory_adjustment", lossArgs)).error, null);
  assert.equal(
    (await person.rpc("record_business_inventory_adjustment", lossArgs)).error,
    null,
    "retry does not subtract the loss twice",
  );
  assert.equal(
    (
      await person.rpc("open_business_cash", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: actorId,
        p_opening_amount: "0",
        p_participating_device_ids: [deviceId],
      })
    ).error,
    null,
  );
  const account = (
    await person.rpc("create_business_account", {
      p_operation_id: randomUUID(),
      p_business_id: businessId,
      p_device_id: deviceId,
      p_actor_id: actorId,
      p_name: "Mostrador",
      p_service_mode: "counter",
    })
  ).data!;
  const sale = (
    await person.rpc("add_business_account_item", {
      p_operation_id: randomUUID(),
      p_business_id: businessId,
      p_device_id: deviceId,
      p_actor_id: actorId,
      p_account_id: account.id,
      p_product_id: productId,
      p_quantity: 1,
      p_amount: null,
      p_delivered: true,
    })
  ).data!;
  const returnArgs = {
    ...lossArgs,
    p_operation_id: randomUUID(),
    p_kind: "return",
    p_quantity: 1,
    p_reason: "Cliente devolvió el envase",
    p_returned_item_id: sale.id,
  };
  assert.equal((await person.rpc("record_business_inventory_adjustment", returnArgs)).error, null);
  assert.equal(
    (
      await person.rpc("record_business_inventory_adjustment", {
        ...returnArgs,
        p_operation_id: randomUUID(),
      })
    ).error?.message,
    "Ya se repuso toda la cantidad devuelta disponible",
  );
  const afterReturn = await person.rpc("list_business_inventory_items", {
    p_business_id: businessId,
  });
  assert.equal(
    afterReturn.data?.find((item) => item.id === stock.id)?.quantity_on_hand,
    4,
    "el sobrante confirmado suma uno, la merma resta dos, la venta resta una y el retorno físico suma una unidad",
  );
  const pendingAccount = (
    await person.rpc("create_business_account", {
      p_operation_id: randomUUID(),
      p_business_id: businessId,
      p_device_id: deviceId,
      p_actor_id: actorId,
      p_name: "Pedido incompleto",
      p_service_mode: "counter",
    })
  ).data!;
  const pendingSale = (
    await person.rpc("add_business_account_item", {
      p_operation_id: randomUUID(),
      p_business_id: businessId,
      p_device_id: deviceId,
      p_actor_id: actorId,
      p_account_id: pendingAccount.id,
      p_product_id: productId,
      p_quantity: 2,
      p_amount: null,
      p_delivered: false,
    })
  ).data!;
  const paid = await person.rpc("pay_business_account", {
    p_operation_id: randomUUID(),
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
    p_account_id: pendingAccount.id,
    p_received: "1800",
  });
  assert.equal(paid.error, null);
  assert.equal(
    (
      await person.rpc("record_business_item_service_movement", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: actorId,
        p_item_id: pendingSale.id,
        p_movement: "delivered",
        p_quantity: 1,
        p_recorded_at: new Date().toISOString(),
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("create_business_refund", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: actorId,
        p_payment_id: paid.data!.id,
        p_item_id: pendingSale.id,
        p_quantity: 2,
        p_reason: "Pedido cancelado",
        p_recorded_at: new Date().toISOString(),
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("cancel_paid_business_item", {
        p_operation_id: randomUUID(),
        p_business_id: businessId,
        p_device_id: deviceId,
        p_actor_id: actorId,
        p_item_id: pendingSale.id,
        p_reason: "Pedido cancelado",
        p_recorded_at: new Date().toISOString(),
      })
    ).error,
    null,
  );
  const afterCancellation = await person.rpc("list_business_inventory_sales_capacity", {
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
  });
  assert.equal(
    afterCancellation.data?.[0]?.reserved_quantity,
    0,
    "cancelling a partly delivered line releases only the unconsumed reservation",
  );
  assert.equal(
    afterCancellation.data?.[0]?.quantity_on_hand,
    3,
    "the delivered unit stays consumed after the remaining preparation is cancelled",
  );

  const reactivation = await person.rpc("create_test_business", {
    p_name: "Conteo para reactivar",
  });
  assert.equal(reactivation.error, null);
  const reactivationId = reactivation.data!;
  assert.equal(
    (
      await person.rpc("update_business_setup", {
        p_business_id: reactivationId,
        p_name: "Conteo para reactivar",
        p_accent: "menta",
        p_currency: "USD",
        p_locale: "en-US",
        p_time_zone: "America/Bogota",
        p_day_start: "04:00:00",
        p_enabled_modules: ["pedidos", "inventario"],
      })
    ).error,
    null,
  );
  const flour = (
    await person.rpc("create_business_inventory_item", {
      p_business_id: reactivationId,
      p_name: "Harina",
      p_item_kind: "ingredient",
      p_base_unit: "g",
    })
  ).data!;
  const countDevice = randomUUID();
  assert.equal(
    (
      await person.rpc("prepare_business_device", {
        p_business_id: reactivationId,
        p_device_id: countDevice,
        p_name: "Simulador de conteo",
        p_user_ids: [actorId],
        p_turn_ends_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      })
    ).error,
    null,
  );
  const acknowledgeCountDevice = async () => {
    const latest = (
      await person.rpc("get_business_device_snapshot", {
        p_business_id: reactivationId,
        p_device_id: countDevice,
      })
    ).data as { revision: number; snapshot: Json };
    assert.equal(
      (
        await person.rpc("acknowledge_business_device_sync", {
          p_business_id: reactivationId,
          p_device_id: countDevice,
          p_revision: latest.revision,
          p_snapshot: latest.snapshot,
        })
      ).error,
      null,
    );
  };
  await acknowledgeCountDevice();
  assert.equal(
    (
      await person.rpc("update_business_setup", {
        p_business_id: reactivationId,
        p_name: "Conteo actualizado",
        p_accent: "menta",
        p_currency: "USD",
        p_locale: "en-US",
        p_time_zone: "America/Bogota",
        p_day_start: "04:00:00",
        p_enabled_modules: ["pedidos", "inventario"],
      })
    ).error,
    null,
  );
  const staleDisable = await person.rpc("update_business_setup", {
    p_business_id: reactivationId,
    p_name: "Conteo actualizado",
    p_accent: "menta",
    p_currency: "USD",
    p_locale: "en-US",
    p_time_zone: "America/Bogota",
    p_day_start: "04:00:00",
    p_enabled_modules: ["pedidos"],
  });
  assert.equal(
    staleDisable.error?.message,
    "Cambio sensible pendiente: sincroniza estos celulares o decláralos perdidos para excluirlos",
  );
  await acknowledgeCountDevice();
  assert.equal(
    (
      await person.rpc("update_business_setup", {
        p_business_id: reactivationId,
        p_name: "Conteo actualizado",
        p_accent: "menta",
        p_currency: "USD",
        p_locale: "en-US",
        p_time_zone: "America/Bogota",
        p_day_start: "04:00:00",
        p_enabled_modules: ["pedidos"],
      })
    ).error,
    null,
  );
  await acknowledgeCountDevice();
  assert.equal(
    (
      await person.rpc("update_business_setup", {
        p_business_id: reactivationId,
        p_name: "Conteo actualizado",
        p_accent: "menta",
        p_currency: "USD",
        p_locale: "en-US",
        p_time_zone: "America/Bogota",
        p_day_start: "04:00:00",
        p_enabled_modules: ["pedidos", "inventario"],
      })
    ).error?.message,
    "Cuenta el inventario físico de cada artículo activo antes de reactivarlo",
  );
  assert.equal(
    (
      await person.rpc("record_business_inventory_reactivation_count", {
        p_business_id: reactivationId,
        p_item_id: flour.id,
        p_quantity: 275,
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("update_business_setup", {
        p_business_id: reactivationId,
        p_name: "Conteo actualizado",
        p_accent: "menta",
        p_currency: "USD",
        p_locale: "en-US",
        p_time_zone: "America/Bogota",
        p_day_start: "04:00:00",
        p_enabled_modules: ["pedidos", "inventario"],
      })
    ).error,
    null,
  );
  const counted = await person.rpc("list_business_inventory_items", {
    p_business_id: reactivationId,
  });
  assert.equal(
    counted.data?.find((item) => item.id === flour.id)?.quantity_on_hand,
    275,
    "reactivation sets the physical count and does not replay old sales",
  );
});

test("manual sales chat requires a fresh passing evaluation and stops at its daily budget", async () => {
  const person = client(),
    email = `nomos-manual-chat-${randomUUID()}@example.test`,
    password = `Local-${randomUUID()}!`;
  assert.equal((await person.auth.signUp({ email, password })).error, null);
  assert.equal((await person.auth.signInWithPassword({ email, password })).error, null);
  const businessId = (await person.rpc("create_test_business", { p_name: "Chat Manual" })).data!;
  const setup = await person.rpc("update_business_setup", {
    p_business_id: businessId,
    p_name: "Chat Manual",
    p_accent: "menta",
    p_currency: "COP",
    p_locale: "es-CO",
    p_time_zone: "America/Bogota",
    p_day_start: "04:00:00",
    p_enabled_modules: ["pedidos"],
  });
  assert.equal(setup.error, null);
  const saveEvaluation = (dailyLimit = 1.5) =>
    person.rpc("save_business_manual_chat_evaluation", {
      p_business_id: businessId,
      p_model: "test-model",
      p_evaluation_version: "manual-chat-v1",
      p_configuration_hash: "a".repeat(64),
      p_exact_proposal_rate: 0.9,
      p_clarification_rate: 0.95,
      p_invariant_violations: 0,
      p_daily_limit_usd: dailyLimit,
      p_input_usd_per_million: 10,
      p_output_usd_per_million: 10,
    });
  assert.equal(
    (
      await person.rpc("set_business_manual_chat_enabled", {
        p_business_id: businessId,
        p_enabled: true,
        p_evaluation_version: "manual-chat-v1",
        p_configuration_hash: "a".repeat(64),
      })
    ).error?.message,
    "Evalúa el chat antes de activarlo",
  );
  assert.equal(
    (
      await person.rpc("save_business_manual_chat_evaluation", {
        p_business_id: businessId,
        p_model: "test-model",
        p_evaluation_version: "manual-chat-v1",
        p_configuration_hash: "a".repeat(64),
        p_exact_proposal_rate: 0.89,
        p_clarification_rate: 0.95,
        p_invariant_violations: 0,
        p_daily_limit_usd: 1,
        p_input_usd_per_million: 10,
        p_output_usd_per_million: 10,
      })
    ).error?.message,
    "La evaluación o el límite de uso no cumplen los criterios acordados",
  );
  assert.equal((await saveEvaluation()).error, null);
  assert.equal(
    (
      await person.rpc("record_business_manual_chat_evaluation_usage", {
        p_business_id: businessId,
        p_model: "test-model",
        p_configuration_hash: "a".repeat(64),
        p_daily_limit_usd: 1.5,
        p_input_usd_per_million: 10,
        p_output_usd_per_million: 10,
        p_input_tokens: 10_000,
        p_output_tokens: 0,
      })
    ).data,
    false,
  );
  assert.equal(
    (
      await person.rpc("set_business_manual_chat_enabled", {
        p_business_id: businessId,
        p_enabled: true,
        p_evaluation_version: "manual-chat-v1",
        p_configuration_hash: "b".repeat(64),
      })
    ).error?.message,
    "Se requiere una evaluación vigente y aprobada",
  );
  assert.equal(
    (
      await person.rpc("set_business_manual_chat_enabled", {
        p_business_id: businessId,
        p_enabled: true,
        p_evaluation_version: "manual-chat-v1",
        p_configuration_hash: "a".repeat(64),
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("record_business_manual_chat_usage", {
        p_business_id: businessId,
        p_model: "test-model",
        p_evaluation_version: "manual-chat-v1",
        p_configuration_hash: "a".repeat(64),
        p_input_tokens: 100_000,
        p_output_tokens: 0,
      })
    ).data,
    1,
  );
  assert.equal(
    (
      await person.rpc("record_business_manual_chat_usage", {
        p_business_id: businessId,
        p_model: "test-model",
        p_evaluation_version: "manual-chat-v1",
        p_configuration_hash: "a".repeat(64),
        p_input_tokens: 40_000,
        p_output_tokens: 0,
      })
    ).data,
    0.4,
  );
  const settings = await person.rpc("get_business_manual_chat_settings", {
    p_business_id: businessId,
  });
  assert.equal(settings.data?.[0]?.enabled, false, "reaching the cap disables the capability");
  assert.equal(settings.data?.[0]?.daily_cost_usd, 1.5);
  assert.equal(
    (
      await person.rpc("record_business_manual_chat_usage", {
        p_business_id: businessId,
        p_model: "test-model",
        p_evaluation_version: "manual-chat-v1",
        p_configuration_hash: "a".repeat(64),
        p_input_tokens: 1,
        p_output_tokens: 0,
      })
    ).error?.message,
    "Chat desactivado",
  );
  assert.equal((await saveEvaluation()).error, null);
  assert.equal(
    (
      await person.rpc("set_business_manual_chat_enabled", {
        p_business_id: businessId,
        p_enabled: true,
        p_evaluation_version: "manual-chat-v1",
        p_configuration_hash: "a".repeat(64),
      })
    ).error?.message,
    "Se alcanzó el tope diario del chat",
  );
  assert.equal((await saveEvaluation(3)).error, null);
  assert.equal(
    (
      await person.rpc("set_business_manual_chat_enabled", {
        p_business_id: businessId,
        p_enabled: true,
        p_evaluation_version: "manual-chat-v1",
        p_configuration_hash: "a".repeat(64),
      })
    ).error,
    null,
  );
  assert.equal(
    (
      await person.rpc("save_business_product", {
        p_business_id: businessId,
        p_product_id: null,
        p_name: "Cambio de catálogo",
        p_price_minor_units: "100",
        p_sale_mode: "quantity",
        p_active: true,
      })
    ).error,
    null,
  );
  assert.equal(
    (await person.rpc("get_business_manual_chat_settings", { p_business_id: businessId })).data?.[0]
      ?.enabled,
    false,
    "catalog changes disable the prior evaluation",
  );
});
