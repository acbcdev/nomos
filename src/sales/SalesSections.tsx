import type { Dispatch, SetStateAction } from "react";
import { client, type useSales } from "./use-sales";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { salesStorage } from "./storage";
import { type Business, type Receipt, type SalesContext, errorOf } from "./sales-types";
import { PaymentConflicts, SalesReviews } from "./SalesReviews";
import {
  AccountLines,
  AccountProducts,
  AddItemForm,
  CancelEmptyAccount,
  OpenSale,
  PayForm,
  SalesTransfers,
  SalesTablesSection,
  ServiceMovements,
  TableTransfer,
} from "./SalesAccount";
import { ReceiptCorrections, SalesReceipt } from "./SalesReceipt";
import { CashMovement, CashStatus, CashSummaryCard, CloseCash, OpenCash } from "./SalesCash";
import { SalesManualChat } from "./SalesManualChat";
import "./sales.css";
import { attempt } from "@/lib/utils";

type SalesContextInput = Omit<
  SalesContext,
  | "client"
  | "business"
  | "actorId"
  | "authorization"
  | "perform"
  | "fail"
  | "confirm"
  | "refresh"
  | "countQueuedOperation"
  | "recountPendingSales"
  | "markReviewQueueChanged"
> & {
  client: SalesContext["client"] | null;
  business: Business | null;
  actorId: string | null;
  authorization: SalesContext["authorization"] | null;
  setWorking: (working: boolean) => void;
  setError: (message: string) => void;
  setNotice: (message: string) => void;
  reload: (businessId: string, deviceId?: string, actorId?: string | null) => Promise<void>;
  setPendingSalesCount: Dispatch<SetStateAction<number>>;
  setReviewQueueRevision: Dispatch<SetStateAction<number>>;
};

/** Binds the shared feedback and sync actions once a local person may operate. */
function salesContext({
  client,
  business,
  actorId,
  authorization,
  setWorking,
  setError,
  setNotice,
  reload,
  setPendingSalesCount,
  setReviewQueueRevision,
  ...rest
}: SalesContextInput): SalesContext | null {
  if (!client || !business || !authorization || !actorId) return null;
  async function perform(task: () => Promise<void>) {
    setWorking(true);
    const failure = await attempt(task);
    if (failure) setError(errorOf(failure.cause));
    setWorking(false);
  }
  return {
    ...rest,
    client,
    business,
    actorId,
    authorization,
    perform,
    fail: setError,
    confirm: setNotice,
    refresh: () => reload(business.id, rest.device, actorId),
    countQueuedOperation: () => setPendingSalesCount((count) => count + 1),
    recountPendingSales: async () =>
      setPendingSalesCount((await salesStorage.pending(business.id)).length),
    markReviewQueueChanged: () => setReviewQueueRevision((current) => current + 1),
  };
}

export type SalesState = ReturnType<typeof useSales>;

/** Everything a local person can operate once this device has an authorized session. */
export function SalesSections({ sales }: { sales: SalesState }) {
  const {
    accountId,
    accountPaymentConflicts,
    accounts,
    actorId,
    authorization,
    business,
    cash,
    cashSummary,
    decimalSeparator,
    device,
    isOnline,
    items,
    loadReceipt,
    localPerson,
    offlineAllowed,
    paidAccounts,
    participantDevices,
    participatingDeviceIds,
    pedidosEnabled,
    products,
    receipt,
    receiptAccountId,
    reload,
    requirePedidosEnabled,
    salesCache,
    setError,
    setNotice,
    setPendingSalesCount,
    setReviewQueueRevision,
    setWorking,
    tables,
    working,
  } = sales;
  const ctx = salesContext({
    client,
    business,
    device,
    actorId,
    authorization,
    isOnline,
    localPerson,
    decimalSeparator,
    working,
    setWorking,
    setError,
    setNotice,
    reload,
    requirePedidosEnabled,
    offlineAllowed,
    setPendingSalesCount,
    setReviewQueueRevision,
  });
  if (!ctx || !business || !authorization) return null;
  return (
    <>
      {!pedidosEnabled && (
        <Alert data-tone="error">
          <AlertTitle>Pedidos desactivado</AlertTitle>
          <AlertDescription>
            El historial permanece disponible para consulta. Las ventas, cobros y movimientos nuevos
            están bloqueados.
          </AlertDescription>
        </Alert>
      )}
      {business.enabled_modules.includes("mesas") && <SalesTablesSection ctx={ctx} sales={sales} />}
      <SalesManualChat
        client={ctx.client}
        business={business}
        authorization={authorization}
        actorId={actorId}
        pedidosEnabled={pedidosEnabled}
        products={products}
        accounts={accounts}
        paidAccounts={paidAccounts}
        tables={tables}
        salesCache={salesCache}
        items={items}
        accountId={accountId}
        receipt={receipt}
        receiptAccountId={receiptAccountId}
        participantDevices={participantDevices}
        participatingDeviceIds={participatingDeviceIds}
        device={device}
        cash={cash}
        cashSummary={cashSummary}
        isOnline={isOnline}
        localPerson={localPerson}
        onError={setError}
        loadReceipt={loadReceipt}
        reload={reload}
      />
      <CashSections ctx={ctx} sales={sales} />
      {(salesCache?.transfers?.length ?? 0) > 0 && <SalesTransfers ctx={ctx} sales={sales} />}
      {cash && <OpenSale ctx={ctx} sales={sales} />}
      {cash && accountId && (
        <section
          id="sales-current-account"
          className="business-card"
          tabIndex={-1}
          aria-labelledby="sales-current-account-title"
        >
          <AccountProducts ctx={ctx} sales={sales} />
          <AddItemForm ctx={ctx} sales={sales} />
          <TableTransfer ctx={ctx} sales={sales} />
          <ServiceMovements ctx={ctx} sales={sales} />
          <AccountLines ctx={ctx} sales={sales} />
          <PayForm ctx={ctx} sales={sales} />
          <CancelEmptyAccount ctx={ctx} sales={sales} />
        </section>
      )}
      <SalesReviews ctx={ctx} sales={sales} />
      {isOnline &&
        localPerson?.permissions["operations.review"] &&
        accountPaymentConflicts.length > 0 && (
          <PaymentConflicts
            ctx={ctx}
            accountPaymentConflicts={accountPaymentConflicts}
            tables={tables}
          />
        )}
      {receipt && <ReceiptSections ctx={ctx} sales={sales} receipt={receipt} />}
    </>
  );
}

/** Opening, status, summary, movements and closing of the shared cash register. */
function CashSections({ ctx, sales }: { ctx: SalesContext; sales: SalesState }) {
  const { localPerson } = ctx;
  const {
    cash,
    cashSummary,
    session,
    pendingSalesCount,
    participantDevices,
    participatingDeviceIds,
    setParticipatingDeviceIds,
    openCash,
    syncSales,
  } = sales;
  return (
    <>
      {!cash && (
        <OpenCash
          ctx={ctx}
          participantDevices={participantDevices}
          participatingDeviceIds={participatingDeviceIds}
          onParticipantChange={(deviceId, participates) =>
            setParticipatingDeviceIds((current) =>
              participates ? [...current, deviceId] : current.filter((id) => id !== deviceId),
            )
          }
          onOpen={openCash}
        />
      )}
      {cash && (
        <CashStatus
          ctx={ctx}
          cash={cash}
          pendingSalesCount={pendingSalesCount}
          signedIn={Boolean(session)}
          onSync={() => void syncSales()}
        />
      )}
      {cash && cashSummary && (
        <CashSummaryCard
          ctx={ctx}
          cash={cash}
          cashSummary={cashSummary}
          pendingSalesCount={pendingSalesCount}
        />
      )}
      {cash && cashSummary && <CashMovement ctx={ctx} cash={cash} cashSummary={cashSummary} />}
      {cash && cashSummary && localPerson?.permissions["cash.open"] && (
        <CloseCash
          ctx={ctx}
          cash={cash}
          cashSummary={cashSummary}
          pendingSalesCount={pendingSalesCount}
        />
      )}
    </>
  );
}

/** The last receipt shown and what can still be corrected on it. */
function ReceiptSections({
  ctx,
  sales,
  receipt,
}: {
  ctx: SalesContext;
  sales: SalesState;
  receipt: Receipt;
}) {
  const {
    cash,
    receiptAccountId,
    loadReceipt,
    refundReviews,
    receiptRefundReview,
    accountPaymentConflicts,
    setLinkedFrom,
    setSelectedTableId,
    setAccountName,
    setNotice,
  } = sales;
  return (
    <>
      <SalesReceipt
        ctx={ctx}
        receipt={receipt}
        receiptAccountId={receiptAccountId}
        loadReceipt={loadReceipt}
        onLinkAccount={() => {
          setLinkedFrom(receiptAccountId);
          setSelectedTableId(receipt.account.table_id ?? "");
          setAccountName(`${receipt.account.name} · continuación`);
          setNotice("Escribe y abre la nueva cuenta vinculada al consumo anterior.");
        }}
      />
      <ReceiptCorrections
        ctx={ctx}
        receipt={receipt}
        receiptAccountId={receiptAccountId}
        cash={cash}
        refundReviews={refundReviews}
        receiptRefundReview={receiptRefundReview}
        accountPaymentConflicts={accountPaymentConflicts}
        loadReceipt={loadReceipt}
      />
    </>
  );
}
