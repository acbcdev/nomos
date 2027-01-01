import { type useSales } from "./use-sales";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { type Receipt, type SalesContext } from "./sales-model";
import { OpenSale, SalesTablesSection, SelectedAccount } from "./sales-account";
import { ReceiptCorrections, SalesReceipt } from "./sales-receipt";
import { CashMovement, CashStatus, CashSummaryCard, CloseCash, OpenCash } from "./sales-cash";
import { SalesPending } from "./sales-pending";
import { TablePanel } from "./table-panel";

export type SalesState = ReturnType<typeof useSales>;

/** Everything a member can operate with the copy this device holds. */
export function SalesSections({ sales }: { sales: SalesState }) {
  const { accounts, accountId, cash, ctx, pedidosEnabled, receipt, selectedAccount, tables } =
    sales;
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
          itemsByAccount={sales.itemsByAccount}
          accountId={accountId}
          preferredTableId={selectedAccount?.table_id ?? sales.selectedTableId}
          canOpenAccount={Boolean(cash && pedidosEnabled)}
          pedidosEnabled={pedidosEnabled}
          onOpenAccount={sales.startTableAccount}
          onSelectAccount={sales.attendTableAccount}
          onCreateTable={sales.createTable}
          onPickTable={sales.selectSalesAccount}
          renderPanel={
            cash && pedidosEnabled
              ? (table) => <TablePanel sales={sales} ctx={ctx} table={table} />
              : undefined
          }
        />
      )}
      <CashSections ctx={ctx} sales={sales} />
      <SalesPending ctx={ctx} sales={sales} />
      {cash && (
        <OpenSale
          ctx={ctx}
          accounts={accounts}
          paidAccounts={sales.paidAccounts}
          tables={tables}
          itemsByAccount={sales.itemsByAccount}
          accountId={accountId}
          selectedTableId={sales.selectedTableId}
          accountNameRequest={sales.accountNameRequest}
          onChooseTable={sales.chooseTable}
          onSelectAccount={sales.selectSalesAccount}
          onOpenReceipt={sales.loadReceipt}
          onOpenAccount={sales.createAccount}
        />
      )}
      {cash && accountId && (
        <SelectedAccount
          ctx={ctx}
          products={sales.products}
          items={sales.items}
          accounts={accounts}
          accountId={accountId}
          selectedAccount={selectedAccount}
          paymentTiming={sales.paymentTiming}
          cashEntryMode={sales.cashEntryMode}
          totalLabel={sales.totalLabel}
          exactPaymentInput={sales.exactPaymentInput}
          onAddItem={sales.addItem}
          onMarkService={sales.markServiceMovement}
          onMoveItem={sales.moveItem}
          payment={sales.payment}
          onPay={sales.pay}
          onCancel={sales.cancelEmptyAccount}
        />
      )}
      {receipt && <ReceiptSections ctx={ctx} sales={sales} receipt={receipt} />}
    </>
  );
}

/** Opening, status, summary, movements and closing of the shared cash register. */
function CashSections({ ctx, sales }: { ctx: SalesContext; sales: SalesState }) {
  const { cash, cashSummary, pendingSalesCount } = sales;
  if (!cash || !cashSummary) return ctx.can("cash_registers.write") ? <OpenCash ctx={ctx} /> : null;
  return (
    <>
      <CashStatus
        ctx={ctx}
        cash={cash}
        pendingSalesCount={pendingSalesCount}
        onSync={() => void sales.syncSales()}
      />
      <CashSummaryCard ctx={ctx} cashSummary={cashSummary} pendingSalesCount={pendingSalesCount} />
      {ctx.can("payments.write") && <CashMovement ctx={ctx} cash={cash} />}
      {ctx.can("cash_registers.write") && (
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
  return (
    <>
      <SalesReceipt ctx={ctx} receipt={receipt} onLinkAccount={sales.continueFromReceipt} />
      {ctx.can("payments.write") && (
        <ReceiptCorrections ctx={ctx} receipt={receipt} cash={sales.cash} />
      )}
    </>
  );
}
