import type { Dispatch, FormEvent, SetStateAction } from "react";
import { client, type useSales } from "./use-sales";
import { Plus } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { formatMinorUnits } from "@/business/money";
import { salesStorage } from "./storage";
import { SalesTables } from "./SalesTables";
import { describeSalesTables } from "./table-views";
import { ZERO, type Business, type SalesContext, errorOf } from "./sales-types";
import {
  CashReviewHistory,
  CashReviews,
  PaymentConflicts,
  RefundReviews,
  TimeReviews,
  UnverifiedReviews,
} from "./SalesReviews";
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

export type Sales = ReturnType<typeof useSales>;

/** Everything a local person can operate once this device has an authorized session. */
export function SalesSections({ sales }: { sales: Sales }) {
  const {
    accountHasOtherDeviceControlledSales,
    accountId,
    accountName,
    accountPaymentConflicts,
    accounts,
    actorId,
    addItem,
    amount,
    attendTableAccount,
    authorization,
    business,
    cancelEmptyAccount,
    cancelReason,
    cash,
    cashEntryMode,
    cashReviewHistory,
    cashSummary,
    createAccount,
    createTable,
    decimalSeparator,
    device,
    exactPaymentInput,
    isOnline,
    items,
    lineServiceStatus,
    loadReceipt,
    localPerson,
    markDelivered,
    markPrepared,
    moveItem,
    offlineAllowed,
    openCash,
    paidAccounts,
    participantDevices,
    participatingDeviceIds,
    pay,
    paymentTiming,
    pedidosEnabled,
    pendingCashReviews,
    pendingSalesCount,
    products,
    quantity,
    receipt,
    receiptAccountId,
    receiptRefundReview,
    received,
    refundReviewHistory,
    refundReviews,
    releaseTable,
    reload,
    requirePedidosEnabled,
    salesCache,
    selectSalesAccount,
    selected,
    selectedAccount,
    selectedCapacity,
    selectedProduct,
    selectedTableId,
    serviceMode,
    serviceQuantity,
    session,
    setAccountName,
    setAmount,
    setCancelReason,
    setError,
    setLineServiceStatus,
    setLinkedFrom,
    setNotice,
    setParticipatingDeviceIds,
    setPendingSalesCount,
    setQuantity,
    setReceived,
    setRefundReviewHistory,
    setRefundReviews,
    setReviewQueueRevision,
    setSelectedProduct,
    setSelectedTableId,
    setServiceMode,
    setServiceQuantity,
    setTableName,
    setTimeReviewHistory,
    setTimeReviews,
    setTransferDestinationId,
    setTransferItemId,
    setTransferQuantity,
    setWorking,
    startTableAccount,
    syncSales,
    tableName,
    tables,
    timeReviewHistory,
    timeReviews,
    totalLabel,
    transferDestinationId,
    transferItemId,
    transferQuantity,
    unverifiedReviewHistory,
    unverifiedReviews,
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
      {business.enabled_modules.includes("mesas") && (
        <SalesTables
          key={business.id}
          tables={describeSalesTables(tables, accounts, salesCache?.items ?? {}, {
            counter: business.counter_payment_timing,
            takeout: business.takeout_payment_timing,
          })}
          accountId={accountId}
          preferredTableId={selectedAccount?.table_id ?? selectedTableId}
          isOnline={isOnline}
          working={working}
          canOpenAccount={Boolean(cash && pedidosEnabled)}
          accountBlockReason={
            pedidosEnabled
              ? "Abre caja para atender o abrir cuentas."
              : "Pedidos está desactivado. Puedes consultar las mesas."
          }
          onOpenAccount={startTableAccount}
          onSelectAccount={attendTableAccount}
          onReleaseTable={(table) => void releaseTable(table)}
          createTableForm={
            <form
              className="inline-form tables-create-form"
              onSubmit={(event) => void createTable(event)}
            >
              <Field>
                <FieldLabel htmlFor="new-table-name">Nueva mesa</FieldLabel>
                <Input
                  id="new-table-name"
                  value={tableName}
                  onChange={(event) => setTableName(event.target.value)}
                  placeholder="Ej. Mesa 1"
                  maxLength={80}
                  required
                />
              </Field>
              <Button type="submit" variant="outline" disabled={working || !isOnline}>
                Crear mesa
              </Button>
            </form>
          }
        />
      )}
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
      {(salesCache?.transfers?.length ?? 0) > 0 && (
        <section className="business-card">
          <h2>Traslados entre cuentas</h2>
          <p>El registro conserva el origen, el destino y el importe trasladado.</p>
          <div className="sales-history">
            {(salesCache?.transfers ?? []).slice(0, 10).map((transfer) => (
              <p key={transfer.operation_id}>
                {transfer.source_account_name} → {transfer.destination_account_name} ·{" "}
                {formatMinorUnits(
                  BigInt(transfer.amount_minor_units),
                  business!.currency,
                  business!.locale,
                )}{" "}
                · {transfer.status === "pending" ? "Pendiente de sincronizar" : "Registrado"}
              </p>
            ))}
          </div>
        </section>
      )}
      {cash && (
        <section className="business-card">
          <div className="business-section-title">
            <div>
              <p className="eyebrow">03 / CUENTA</p>
              <h2>Abrir una venta</h2>
            </div>
          </div>
          <form onSubmit={(event) => void createAccount(event)}>
            <FieldGroup>
              <Field>
                <label className="sales-label" htmlFor="account-name">
                  Nombre de la cuenta
                </label>
                <input
                  className="sales-input"
                  id="account-name"
                  value={accountName}
                  onChange={(event) => setAccountName(event.target.value)}
                  maxLength={120}
                  required
                />
              </Field>
              {business.enabled_modules.includes("mesas") && (
                <Field>
                  <FieldLabel htmlFor="sale-table">Mesa (opcional)</FieldLabel>
                  <select
                    id="sale-table"
                    value={selectedTableId}
                    onChange={(event) => setSelectedTableId(event.target.value)}
                  >
                    <option value="">Sin mesa</option>
                    {tables.map((table) => (
                      <option key={table.id} value={table.id}>
                        {table.name} · {table.status === "occupied" ? "ocupada" : "disponible"}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <Field>
                <FieldLabel htmlFor="service-mode">Tipo de atención</FieldLabel>
                <select
                  id="service-mode"
                  value={serviceMode}
                  onChange={(event) => {
                    const mode = event.target.value as "counter" | "takeout";
                    setServiceMode(mode);
                    setLineServiceStatus(
                      (mode === "counter"
                        ? business.counter_payment_timing
                        : business.takeout_payment_timing) === "before_service"
                        ? "pending"
                        : "delivered",
                    );
                  }}
                >
                  <option value="counter">Mostrador</option>
                  <option value="takeout">Para llevar</option>
                </select>
              </Field>
              <Button
                type="button"
                disabled={working}
                onClick={(event) => void createAccount(event as unknown as FormEvent)}
              >
                <Plus data-icon="inline-start" /> Abrir cuenta
              </Button>
            </FieldGroup>
          </form>
          <div className="sales-accounts">
            {accounts.map((account) => {
              const accountItems = salesCache?.items[account.id] ?? [];
              const accountTotal = accountItems.reduce(
                (sum, item) => sum + BigInt(item.line_total_minor_units),
                ZERO,
              );
              const tableName = tables.find((table) => table.id === account.table_id)?.name;
              return (
                <Button
                  key={account.id}
                  variant={account.id === accountId ? "secondary" : "outline"}
                  onClick={() => selectSalesAccount(account.id)}
                >
                  {account.name}
                  {tableName ? ` · ${tableName}` : ""} ·{" "}
                  {formatMinorUnits(accountTotal, business.currency, business.locale)} ·{" "}
                  {account.status === "paid" ? "Pagada" : "Abierta"} ·{" "}
                  {accountItems.reduce(
                    (sum, item) =>
                      sum +
                      Math.max(
                        0,
                        (item.quantity ?? 1) -
                          (item.delivered_quantity ??
                            (item.service_status === "delivered" ? (item.quantity ?? 1) : 0)),
                      ),
                    0,
                  )}{" "}
                  por entregar
                </Button>
              );
            })}
          </div>
          {paidAccounts.length > 0 && (
            <div className="sales-history">
              <p className="eyebrow">RECIBOS ANTERIORES</p>
              {paidAccounts.map((account) => (
                <Button
                  key={account.id}
                  variant="outline"
                  onClick={() => void loadReceipt(account.id)}
                >
                  {account.name}
                  {tables.find((table) => table.id === account.table_id)
                    ? ` · ${tables.find((table) => table.id === account.table_id)?.name}`
                    : ""}{" "}
                  · {new Date(account.paid_at).toLocaleString(business.locale)}
                </Button>
              ))}
            </div>
          )}
        </section>
      )}
      {cash && accountId && (
        <section
          id="sales-current-account"
          className="business-card"
          tabIndex={-1}
          aria-labelledby="sales-current-account-title"
        >
          <div className="business-section-title">
            <div>
              <p className="eyebrow">03 / PRODUCTOS</p>
              <h2 id="sales-current-account-title">Cuenta seleccionada</h2>
            </div>
            <Badge variant="outline">{selectedAccount?.name}</Badge>
          </div>
          <div className="sales-products">
            {products.map((product) => (
              <button
                type="button"
                key={product.id}
                className={`sales-product${selectedProduct === product.id ? " selected" : ""}`}
                onClick={() => setSelectedProduct(product.id)}
              >
                <strong>{product.name}</strong>
                <span>{product.sale_mode === "amount" ? "Por importe" : "Por cantidad"}</span>
                <b>
                  {formatMinorUnits(
                    BigInt(product.price_minor_units),
                    business.currency,
                    business.locale,
                  )}
                </b>
              </button>
            ))}
          </div>
          {selectedCapacity && (
            <p className="small-note">
              Cupo de este celular para {selected?.name}: {selectedCapacity.available_quantity}{" "}
              disponibles · {selectedCapacity.reserved_quantity} reservadas.
            </p>
          )}
          {accountHasOtherDeviceControlledSales && (
            <p className="small-note" role="status">
              La copia puede estar incompleta. Este celular solo puede continuar usando sus propios
              cupos.
            </p>
          )}
          {selected && selectedAccount?.status !== "paid" && (
            <form className="sales-add" onSubmit={(event) => void addItem(event)}>
              <FieldGroup>
                {selected.sale_mode === "quantity" ? (
                  <Field>
                    <FieldLabel htmlFor="product-quantity">Cantidad de {selected.name}</FieldLabel>
                    <Input
                      id="product-quantity"
                      type="number"
                      min="1"
                      step="1"
                      value={quantity}
                      onChange={(event) => setQuantity(event.target.value)}
                    />
                  </Field>
                ) : (
                  <Field>
                    <FieldLabel htmlFor="product-amount">
                      Importe de {selected.name} ({business.currency})
                    </FieldLabel>
                    <Input
                      id="product-amount"
                      inputMode="decimal"
                      value={amount}
                      onChange={(event) => setAmount(event.target.value)}
                      placeholder="Ej. 2000"
                    />
                  </Field>
                )}
                <Field>
                  <FieldLabel htmlFor="item-service-status">Estado del producto</FieldLabel>
                  <select
                    id="item-service-status"
                    value={lineServiceStatus}
                    onChange={(event) =>
                      setLineServiceStatus(event.target.value as "delivered" | "pending")
                    }
                  >
                    <option value="delivered" disabled={paymentTiming === "before_service"}>
                      Ya entregado
                    </option>
                    <option value="pending">Por preparar</option>
                  </select>
                  <p className="small-note">
                    {paymentTiming === "before_service"
                      ? "Cobra antes de entregar; los productos quedan por preparar."
                      : "Entrega todos los productos antes de cobrar."}
                  </p>
                </Field>
                <Button
                  type="button"
                  disabled={
                    working ||
                    Boolean(
                      selectedCapacity && selectedCapacity.available_quantity < Number(quantity),
                    )
                  }
                  onClick={(event) => void addItem(event as unknown as FormEvent)}
                >
                  Añadir producto
                </Button>
              </FieldGroup>
            </form>
          )}
          {selectedAccount?.status === "open" && selectedAccount.table_id && (
            <div className="member-card">
              <h3>Separar productos sin cobrar</h3>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="transfer-destination">Cuenta de destino</FieldLabel>
                  <select
                    id="transfer-destination"
                    value={transferDestinationId}
                    onChange={(event) => setTransferDestinationId(event.target.value)}
                  >
                    <option value="">Selecciona cuenta</option>
                    {accounts
                      .filter(
                        (account) =>
                          account.status !== "paid" &&
                          account.id !== selectedAccount.id &&
                          account.table_id === selectedAccount.table_id,
                      )
                      .map((account) => (
                        <option key={account.id} value={account.id}>
                          {account.name}
                        </option>
                      ))}
                  </select>
                </Field>
                {items.find((item) => item.id === transferItemId)?.sale_mode === "quantity" && (
                  <Field>
                    <FieldLabel htmlFor="transfer-quantity">Cantidad a trasladar</FieldLabel>
                    <Input
                      id="transfer-quantity"
                      type="number"
                      min="1"
                      max={items.find((item) => item.id === transferItemId)?.quantity ?? 1}
                      value={transferQuantity}
                      onChange={(event) => setTransferQuantity(event.target.value)}
                    />
                  </Field>
                )}
                <p className="small-note">
                  El importe registrado se reparte entre origen y destino. El último traslado
                  conserva el saldo exacto.
                </p>
                <Button
                  type="button"
                  disabled={working || !transferItemId || !transferDestinationId}
                  onClick={() => {
                    const item = items.find((candidate) => candidate.id === transferItemId);
                    if (item) void moveItem(item);
                  }}
                >
                  Trasladar producto
                </Button>
              </FieldGroup>
            </div>
          )}
          {selectedAccount?.service_tracking_at_open && (
            <div className="member-card">
              <h3>Preparación de esta cuenta</h3>
              <p>
                Marca cantidades listas y registra cada entrega por separado. Sin conexión, los
                cambios quedan locales hasta sincronizar.
              </p>
              <Field>
                <FieldLabel htmlFor="service-quantity">Cantidad del movimiento</FieldLabel>
                <Input
                  id="service-quantity"
                  type="number"
                  min="1"
                  step="1"
                  value={serviceQuantity}
                  onChange={(event) => setServiceQuantity(event.target.value)}
                />
              </Field>
              {items.map((item) => {
                const units = item.quantity ?? 1;
                const ready = item.ready_quantity ?? 0;
                const delivered =
                  item.delivered_quantity ?? (item.service_status === "delivered" ? units : 0);
                const pending = units - ready - delivered;
                return (
                  <article key={`service-${item.id}`} className="member-card">
                    <strong>{item.product_name}</strong>
                    <p>
                      Pendientes {Math.max(0, pending)} · Listas {ready} · Entregadas {delivered}
                      {pending < 0 ? ` · Excedente ${Math.abs(pending)}` : ""}
                    </p>
                    <div className="sales-actions">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={working || pending <= 0}
                        onClick={() => void markPrepared(item)}
                      >
                        Marcar listas
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={
                          working ||
                          ready < Number(serviceQuantity) ||
                          (paymentTiming === "before_service" && selectedAccount?.status !== "paid")
                        }
                        onClick={() => void markDelivered(item)}
                      >
                        Marcar entregadas
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          <Separator />
          <ul className="sales-lines">
            {items.map((item) => (
              <li key={item.id}>
                <span>
                  {item.quantity ? `${item.quantity} × ` : ""}
                  {item.product_name} ·{" "}
                  {item.service_status === "delivered" ? "Entregado" : "Por preparar"}
                </span>
                <strong>
                  {formatMinorUnits(
                    BigInt(item.line_total_minor_units),
                    business.currency,
                    business.locale,
                  )}
                </strong>
                {!selectedAccount?.service_tracking_at_open &&
                  item.service_status === "pending" && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={
                        working ||
                        (paymentTiming === "before_service" && selectedAccount?.status !== "paid")
                      }
                      onClick={() => void markDelivered(item)}
                    >
                      Marcar entregado
                    </Button>
                  )}
                {selectedAccount?.status === "open" && selectedAccount.table_id && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={working}
                    onClick={() => {
                      setTransferItemId(item.id);
                      setTransferQuantity(String(item.quantity ?? 1));
                    }}
                  >
                    Separar
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <div className="sales-total">
            <span>Total</span>
            <strong>{totalLabel}</strong>
          </div>
          {items.length > 0 && selectedAccount?.status !== "paid" && (
            <form className="sales-pay" onSubmit={(event) => void pay(event)}>
              <FieldGroup>
                {cashEntryMode === "exact" ? (
                  <p className="small-note">
                    Cobro rápido configurado: recibe exactamente {totalLabel}.
                  </p>
                ) : (
                  <Field>
                    <FieldLabel htmlFor="cash-received">
                      Efectivo recibido ({business.currency})
                    </FieldLabel>
                    <Input
                      id="cash-received"
                      inputMode="decimal"
                      value={received}
                      onChange={(event) => setReceived(event.target.value)}
                      placeholder={totalLabel}
                      required
                    />
                  </Field>
                )}
                <div className="sales-actions">
                  {cashEntryMode === "received" && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setReceived(exactPaymentInput)}
                    >
                      Efectivo exacto · {totalLabel}
                    </Button>
                  )}
                  <Button
                    type="button"
                    disabled={working}
                    onClick={(event) => void pay(event as unknown as FormEvent)}
                  >
                    Cobrar cuenta completa
                  </Button>
                </div>
              </FieldGroup>
            </form>
          )}
          {items.length === 0 && (
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="cancel-reason">Motivo de cancelación sin cobro</FieldLabel>
                <Input
                  id="cancel-reason"
                  value={cancelReason}
                  onChange={(event) => setCancelReason(event.target.value)}
                  maxLength={500}
                />
              </Field>
              <Button
                variant="outline"
                disabled={working || !cancelReason.trim()}
                onClick={() => void cancelEmptyAccount()}
              >
                Cancelar cuenta sin cobro
              </Button>
            </FieldGroup>
          )}
        </section>
      )}
      {isOnline &&
        ((localPerson?.permissions["operations.review"] &&
          (unverifiedReviews.length > 0 ||
            unverifiedReviewHistory.length > 0 ||
            timeReviews.length > 0 ||
            timeReviewHistory.length > 0 ||
            cashReviewHistory.length > 0 ||
            refundReviews.length > 0 ||
            refundReviewHistory.length > 0)) ||
          (localPerson?.permissions["cash.open"] && pendingCashReviews.length > 0)) && (
          <section className="business-card">
            <h2>Por revisar</h2>
            {localPerson?.permissions["operations.review"] &&
              isOnline &&
              (unverifiedReviews.length > 0 || unverifiedReviewHistory.length > 0) && (
                <UnverifiedReviews
                  ctx={ctx}
                  unverifiedReviews={unverifiedReviews}
                  unverifiedReviewHistory={unverifiedReviewHistory}
                />
              )}
            {localPerson?.permissions["operations.review"] &&
              isOnline &&
              (timeReviews.length > 0 || timeReviewHistory.length > 0) && (
                <TimeReviews
                  ctx={ctx}
                  timeReviews={timeReviews}
                  timeReviewHistory={timeReviewHistory}
                  hasCash={Boolean(cash)}
                  onReviewed={(queue, history) => {
                    setTimeReviews(queue);
                    setTimeReviewHistory(history);
                  }}
                />
              )}
            {(localPerson?.permissions["cash.open"] ||
              localPerson?.permissions["operations.review"]) &&
              isOnline &&
              pendingCashReviews.length > 0 && (
                <CashReviews ctx={ctx} pendingCashReviews={pendingCashReviews} />
              )}
            {localPerson?.permissions["operations.review"] &&
              isOnline &&
              cashReviewHistory.length > 0 && (
                <CashReviewHistory ctx={ctx} cashReviewHistory={cashReviewHistory} />
              )}
            {localPerson?.permissions["operations.review"] &&
              isOnline &&
              (refundReviews.length > 0 || refundReviewHistory.length > 0) && (
                <RefundReviews
                  ctx={ctx}
                  refundReviews={refundReviews}
                  refundReviewHistory={refundReviewHistory}
                  onReviewed={(queue, history) => {
                    setRefundReviews(queue);
                    setRefundReviewHistory(history);
                  }}
                />
              )}
          </section>
        )}
      {isOnline &&
        localPerson?.permissions["operations.review"] &&
        accountPaymentConflicts.length > 0 && (
          <PaymentConflicts
            ctx={ctx}
            accountPaymentConflicts={accountPaymentConflicts}
            tables={tables}
          />
        )}
      {receipt && (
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
      )}
      {receipt && (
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
      )}
    </>
  );
}
