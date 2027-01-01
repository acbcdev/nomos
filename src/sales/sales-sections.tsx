import { type useSales } from "./use-sales";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { type Receipt, type SalesContext } from "./sales-model";
import { PaymentConflicts, SalesReviews } from "./sales-reviews";
import { OpenSale, SalesTablesSection, SalesTransfers, SelectedAccount } from "./sales-account";
import { ReceiptCorrections, SalesReceipt } from "./sales-receipt";
import { CashMovement, CashStatus, CashSummaryCard, CloseCash, OpenCash } from "./sales-cash";
import { SalesManualChat } from "./sales-manual-assistant";
import { TablePanel } from "./table-panel";

export type SalesState = ReturnType<typeof useSales>;

/** Everything a local person can operate once this device has an authorized session. */
export function SalesSections({ sales }: { sales: SalesState }) {
  const {
    accountHasOtherDeviceControlledSales,
    accountId,
    accountNameRequest,
    accountPaymentConflicts,
    accounts,
    actorId,
    addItem,
    attendTableAccount,
    cancelEmptyAccount,
    cash,
    cashEntryMode,
    cashSummary,
    chooseTable,
    createAccount,
    createTable,
    ctx,
    device,
    exactPaymentInput,
    isOnline,
    items,
    loadReceipt,
    localPerson,
    markServiceMovement,
    moveItem,
    paidAccounts,
    participantDevices,
    participatingDeviceIds,
    pay,
    payment,
    paymentTiming,
    pedidosEnabled,
    products,
    receipt,
    receiptAccountId,
    releaseTable,
    reload,
    reviewQueues,
    salesCache,
    selectSalesAccount,
    selectedAccount,
    selectedTableId,
    showRefundReviews,
    showTimeReviews,
    startTableAccount,
    tables,
    totalLabel,
  } = sales;
  if (!ctx) return null;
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
      {ctx.business.enabled_modules.includes("mesas") && (
        <SalesTablesSection
          ctx={ctx}
          tables={tables}
          accounts={accounts}
          salesCache={salesCache}
          accountId={accountId}
          preferredTableId={selectedAccount?.table_id ?? selectedTableId}
          canOpenAccount={Boolean(cash && pedidosEnabled)}
          pedidosEnabled={pedidosEnabled}
          onOpenAccount={startTableAccount}
          onSelectAccount={attendTableAccount}
          onReleaseTable={releaseTable}
          onCreateTable={createTable}
          onPickTable={sales.selectSalesAccount}
          renderPanel={
            cash && pedidosEnabled
              ? (table) => <TablePanel sales={sales} ctx={ctx} table={table} />
              : undefined
          }
        />
      )}
      <SalesManualChat
        client={ctx.client}
        business={ctx.business}
        authorization={ctx.authorization}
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
        onError={ctx.fail}
        loadReceipt={loadReceipt}
        reload={reload}
      />
      <CashSections ctx={ctx} sales={sales} />
      {(salesCache?.transfers?.length ?? 0) > 0 && (
        <SalesTransfers ctx={ctx} salesCache={salesCache} />
      )}
      {cash && (
        <OpenSale
          ctx={ctx}
          accounts={accounts}
          paidAccounts={paidAccounts}
          tables={tables}
          salesCache={salesCache}
          accountId={accountId}
          selectedTableId={selectedTableId}
          accountNameRequest={accountNameRequest}
          onChooseTable={chooseTable}
          onSelectAccount={selectSalesAccount}
          onOpenReceipt={loadReceipt}
          onOpenAccount={createAccount}
        />
      )}
      {cash && accountId && (
        <SelectedAccount
          ctx={ctx}
          products={products}
          items={items}
          accounts={accounts}
          accountId={accountId}
          selectedAccount={selectedAccount}
          salesCache={salesCache}
          accountHasOtherDeviceControlledSales={accountHasOtherDeviceControlledSales}
          paymentTiming={paymentTiming}
          cashEntryMode={cashEntryMode}
          totalLabel={totalLabel}
          exactPaymentInput={exactPaymentInput}
          onAddItem={addItem}
          onMarkService={markServiceMovement}
          onMoveItem={moveItem}
          payment={payment}
          onPay={pay}
          onCancel={cancelEmptyAccount}
        />
      )}
      <SalesReviews
        ctx={ctx}
        queues={reviewQueues}
        hasCash={Boolean(cash)}
        onTimeReviewed={showTimeReviews}
        onRefundReviewed={showRefundReviews}
      />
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
    toggleParticipant,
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
          onParticipantChange={toggleParticipant}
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
    continueFromReceipt,
  } = sales;
  return (
    <>
      <SalesReceipt
        ctx={ctx}
        receipt={receipt}
        receiptAccountId={receiptAccountId}
        loadReceipt={loadReceipt}
        onLinkAccount={continueFromReceipt}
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
