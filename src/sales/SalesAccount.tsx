import type { FormEvent } from "react";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { formatMinorUnits } from "@/business/money";
import { ZERO, type SalesContext } from "./sales-types";
import type { SalesState } from "./SalesSections";
import { SalesTables } from "./SalesTables";
import { describeSalesTables } from "./table-views";

/** Transfers between accounts, newest first. */
export function SalesTransfers({ ctx, sales }: { ctx: SalesContext; sales: SalesState }) {
  const { business } = ctx;
  const { salesCache } = sales;
  return (
    <section className="business-card">
      <h2>Traslados entre cuentas</h2>
      <p>El registro conserva el origen, el destino y el importe trasladado.</p>
      <div className="sales-history">
        {(salesCache?.transfers ?? []).slice(0, 10).map((transfer) => (
          <p key={transfer.operation_id}>
            {transfer.source_account_name} → {transfer.destination_account_name} ·{" "}
            {formatMinorUnits(
              BigInt(transfer.amount_minor_units),
              business.currency,
              business.locale,
            )}{" "}
            · {transfer.status === "pending" ? "Pendiente de sincronizar" : "Registrado"}
          </p>
        ))}
      </div>
    </section>
  );
}

/** Opens a counter, takeout or table account and lists open and paid accounts. */
export function OpenSale({ ctx, sales }: { ctx: SalesContext; sales: SalesState }) {
  const { business, working } = ctx;
  const {
    accountId,
    accountName,
    accounts,
    createAccount,
    loadReceipt,
    paidAccounts,
    salesCache,
    selectSalesAccount,
    selectedTableId,
    serviceMode,
    setAccountName,
    setLineServiceStatus,
    setSelectedTableId,
    setServiceMode,
    tables,
  } = sales;
  return (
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
            <Button key={account.id} variant="outline" onClick={() => void loadReceipt(account.id)}>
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
  );
}

/** Selected account header, product shortcuts and capacity notices. */
export function AccountProducts({ ctx, sales }: { ctx: SalesContext; sales: SalesState }) {
  const { business } = ctx;
  const {
    accountHasOtherDeviceControlledSales,
    products,
    selected,
    selectedAccount,
    selectedCapacity,
    selectedProduct,
    setSelectedProduct,
  } = sales;
  return (
    <>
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
    </>
  );
}

/** Adds a product line to the selected account. */
export function AddItemForm({ ctx, sales }: { ctx: SalesContext; sales: SalesState }) {
  const { business, working } = ctx;
  const {
    addItem,
    amount,
    lineServiceStatus,
    paymentTiming,
    quantity,
    selected,
    selectedAccount,
    selectedCapacity,
    setAmount,
    setLineServiceStatus,
    setQuantity,
  } = sales;
  return (
    <>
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
                Boolean(selectedCapacity && selectedCapacity.available_quantity < Number(quantity))
              }
              onClick={(event) => void addItem(event as unknown as FormEvent)}
            >
              Añadir producto
            </Button>
          </FieldGroup>
        </form>
      )}
    </>
  );
}

/** Moves lines between table accounts. */
export function TableTransfer({ ctx, sales }: { ctx: SalesContext; sales: SalesState }) {
  const { working } = ctx;
  const {
    accounts,
    items,
    moveItem,
    selectedAccount,
    setTransferDestinationId,
    setTransferQuantity,
    transferDestinationId,
    transferItemId,
    transferQuantity,
  } = sales;
  return (
    <>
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
              El importe registrado se reparte entre origen y destino. El último traslado conserva
              el saldo exacto.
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
    </>
  );
}

/** Marks lines prepared or delivered when service tracking is on. */
export function ServiceMovements({ ctx, sales }: { ctx: SalesContext; sales: SalesState }) {
  const { working } = ctx;
  const {
    items,
    markDelivered,
    markPrepared,
    paymentTiming,
    selectedAccount,
    serviceQuantity,
    setServiceQuantity,
  } = sales;
  return (
    <>
      {selectedAccount?.service_tracking_at_open && (
        <div className="member-card">
          <h3>Preparación de esta cuenta</h3>
          <p>
            Marca cantidades listas y registra cada entrega por separado. Sin conexión, los cambios
            quedan locales hasta sincronizar.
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
    </>
  );
}

/** Lines and total of the selected account. */
export function AccountLines({ ctx, sales }: { ctx: SalesContext; sales: SalesState }) {
  const { business, working } = ctx;
  const {
    items,
    markDelivered,
    paymentTiming,
    selectedAccount,
    setTransferItemId,
    setTransferQuantity,
    totalLabel,
  } = sales;
  return (
    <>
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
            {!selectedAccount?.service_tracking_at_open && item.service_status === "pending" && (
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
    </>
  );
}

/** Collects payment for the selected account. */
export function PayForm({ ctx, sales }: { ctx: SalesContext; sales: SalesState }) {
  const { business, working } = ctx;
  const {
    cashEntryMode,
    exactPaymentInput,
    items,
    pay,
    received,
    selectedAccount,
    setReceived,
    totalLabel,
  } = sales;
  return (
    <>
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
    </>
  );
}

/** Cancels an account that has no lines. */
export function CancelEmptyAccount({ ctx, sales }: { ctx: SalesContext; sales: SalesState }) {
  const { working } = ctx;
  const { cancelEmptyAccount, cancelReason, items, setCancelReason } = sales;
  return (
    <>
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
    </>
  );
}

/** Table map with account shortcuts and the new-table form. */
export function SalesTablesSection({ ctx, sales }: { ctx: SalesContext; sales: SalesState }) {
  const { business, isOnline, working } = ctx;
  const {
    tables,
    accounts,
    salesCache,
    accountId,
    selectedAccount,
    selectedTableId,
    cash,
    pedidosEnabled,
    startTableAccount,
    attendTableAccount,
    releaseTable,
    createTable,
    tableName,
    setTableName,
  } = sales;
  return (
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
  );
}
