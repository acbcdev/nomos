import { cn } from "cn";
import { Card, CardEyebrow, CardHeader, ItemCard } from "@/components/ui/card";
import { useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Calculator, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import {
  currencyScale,
  formatInputMinorUnits,
  formatMinorUnits,
  parseMinorUnits,
  suggestedCashTenders,
} from "@/business/money";
import type { PaymentTiming } from "@/business/business-types";
import { State } from "@/business/page";
import { CashKeypadDialog } from "./cash-keypad";
import type { PaymentSettings, PaymentVia } from "./payment-methods";
import {
  ZERO,
  type Account,
  type BusinessTable,
  type Line,
  type PaidAccount,
  type Product,
  type SalesContext,
} from "./sales-model";
import type { SalesSnapshot } from "./storage";
import { SalesTables } from "./sales-tables";
import { describeSalesTables, type TableView } from "./table-views";

type ServiceMode = "counter" | "takeout";
type LineServiceStatus = "delivered" | "pending";
type Movement = "prepared" | "delivered";

/** Transfers between accounts, newest first. */
export function SalesTransfers({
  ctx,
  salesCache,
}: {
  ctx: SalesContext;
  salesCache: SalesSnapshot | null;
}) {
  const { business } = ctx;
  return (
    <Card>
      <h2>Traslados entre cuentas</h2>
      <p>El registro conserva el origen, el destino y el importe trasladado.</p>
      <div className="grid gap-2.5">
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
    </Card>
  );
}

/** Opens a counter, takeout or table account and lists open and paid accounts. */
export function OpenSale({
  ctx,
  accounts,
  paidAccounts,
  tables,
  salesCache,
  accountId,
  selectedTableId,
  accountNameRequest,
  onChooseTable,
  onSelectAccount,
  onOpenReceipt,
  onOpenAccount,
}: {
  ctx: SalesContext;
  accounts: Account[];
  paidAccounts: PaidAccount[];
  tables: BusinessTable[];
  salesCache: SalesSnapshot | null;
  accountId: string;
  selectedTableId: string;
  accountNameRequest: { name: string } | null;
  onChooseTable: (tableId: string) => void;
  onSelectAccount: (accountId: string) => void;
  onOpenReceipt: (accountId: string) => Promise<void>;
  onOpenAccount: (draft: { name: string; serviceMode: ServiceMode }) => Promise<unknown>;
}) {
  const { business, working } = ctx;
  const [accountName, setAccountName] = useState("Mostrador");
  const [serviceMode, setServiceMode] = useState<ServiceMode>("counter");
  const [shownRequest, setShownRequest] = useState(accountNameRequest);
  if (shownRequest !== accountNameRequest) {
    setShownRequest(accountNameRequest);
    if (accountNameRequest) setAccountName(accountNameRequest.name);
  }
  function open(event: FormEvent) {
    event.preventDefault();
    void onOpenAccount({ name: accountName, serviceMode });
  }
  return (
    <Card>
      <CardHeader>
        <div>
          <CardEyebrow>03 / CUENTA</CardEyebrow>
          <h2>Abrir una venta</h2>
        </div>
      </CardHeader>
      <form onSubmit={open}>
        <FieldGroup>
          <Field>
            <label className="text-[0.9rem] font-medium" htmlFor="account-name">
              Nombre de la cuenta
            </label>
            <input
              className="h-10 w-full rounded-[10px] border border-border bg-transparent px-3 py-2 [font:inherit] text-inherit"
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
                onChange={(event) => onChooseTable(event.target.value)}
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
              onChange={(event) => setServiceMode(event.target.value as ServiceMode)}
            >
              <option value="counter">Mostrador</option>
              <option value="takeout">Para llevar</option>
            </select>
          </Field>
          <Button type="button" disabled={working} onClick={open}>
            <Plus data-icon="inline-start" /> Abrir cuenta
          </Button>
        </FieldGroup>
      </form>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5">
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
              onClick={() => onSelectAccount(account.id)}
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
        <div className="grid gap-2.5">
          <p>RECIBOS ANTERIORES</p>
          {paidAccounts.map((account) => (
            <Button
              key={account.id}
              variant="outline"
              onClick={() => void onOpenReceipt(account.id)}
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
    </Card>
  );
}

/** The open account: products, lines, service, transfers, payment and cancellation. */
export function SelectedAccount({
  ctx,
  products,
  items,
  accounts,
  accountId,
  selectedAccount,
  salesCache,
  accountHasOtherDeviceControlledSales,
  paymentTiming,
  cashEntryMode,
  totalLabel,
  exactPaymentInput,
  onAddItem,
  onMarkService,
  onMoveItem,
  payment,
  onPay,
  onCancel,
}: {
  ctx: SalesContext;
  products: Product[];
  items: Line[];
  accounts: Account[];
  accountId: string;
  selectedAccount: Account | undefined;
  salesCache: SalesSnapshot | null;
  accountHasOtherDeviceControlledSales: boolean;
  paymentTiming: PaymentTiming;
  cashEntryMode: string;
  totalLabel: string;
  exactPaymentInput: string;
  onAddItem: (line: {
    product: Product;
    quantity: string;
    amount: string;
    lineServiceStatus: LineServiceStatus;
  }) => Promise<boolean | undefined>;
  onMarkService: (item: Line, movement: Movement, quantity: string) => Promise<void>;
  onMoveItem: (item: Line, destinationId: string, quantity: string) => Promise<boolean | undefined>;
  payment?: PaymentSettings;
  onPay: (received: string, via?: PaymentVia) => Promise<boolean | undefined>;
  onCancel: (reason: string) => Promise<boolean | undefined>;
}) {
  const { business, working } = ctx;
  const [selectedProduct, setSelectedProduct] = useState("");
  const [serviceQuantity, setServiceQuantity] = useState("1");
  const [transferItemId, setTransferItemId] = useState("");
  const [transferQuantity, setTransferQuantity] = useState("1");
  const selected = products.find((product) => product.id === selectedProduct);
  const selectedCapacity = salesCache?.capacities?.find(
    (capacity) => capacity.product_id === selectedProduct,
  );
  const awaitingPayment = paymentTiming === "before_service" && selectedAccount?.status !== "paid";
  const totalMinor = items.reduce((sum, item) => sum + BigInt(item.line_total_minor_units), ZERO);
  return (
    <Card
      id="sales-current-account"
      className="focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
      tabIndex={-1}
      aria-labelledby="sales-current-account-title"
    >
      <CardHeader>
        <div>
          <CardEyebrow>03 / PRODUCTOS</CardEyebrow>
          <h2 id="sales-current-account-title">Cuenta seleccionada</h2>
        </div>
        <Badge variant="outline">{selectedAccount?.name}</Badge>
      </CardHeader>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5 max-[601px]:grid-cols-2">
        {products.map((product) => (
          <button
            type="button"
            key={product.id}
            className={cn(
              "grid cursor-pointer gap-2 rounded-[14px] border border-border bg-card p-3.5 text-left text-inherit [&_b]:text-[0.84rem] [&_b]:text-muted-foreground [&_span]:text-[0.84rem] [&_span]:text-muted-foreground",
              selectedProduct === product.id &&
                "border-seed shadow-[0_0_0_2px_color-mix(in_srgb,var(--seed)_18%,transparent)]",
            )}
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
        <p>
          Cupo de este celular para {selected?.name}: {selectedCapacity.available_quantity}{" "}
          disponibles · {selectedCapacity.reserved_quantity} reservadas.
        </p>
      )}
      {accountHasOtherDeviceControlledSales && (
        <p role="status">
          La copia puede estar incompleta. Este celular solo puede continuar usando sus propios
          cupos.
        </p>
      )}
      {selected && selectedAccount?.status !== "paid" && (
        <AddItemForm
          key={`add-${accountId}`}
          ctx={ctx}
          product={selected}
          available={selectedCapacity?.available_quantity}
          paymentTiming={paymentTiming}
          initialStatus={
            selectedAccount?.payment_timing_at_open === "before_service" ? "pending" : "delivered"
          }
          onAddItem={onAddItem}
        />
      )}
      {selectedAccount?.status === "open" && selectedAccount.table_id && (
        <TableTransfer
          ctx={ctx}
          accounts={accounts}
          items={items}
          selectedAccount={selectedAccount}
          transferItemId={transferItemId}
          transferQuantity={transferQuantity}
          onQuantityChange={setTransferQuantity}
          onMoveItem={onMoveItem}
        />
      )}
      {selectedAccount?.service_tracking_at_open && (
        <ServiceMovements
          ctx={ctx}
          items={items}
          serviceQuantity={serviceQuantity}
          awaitingPayment={awaitingPayment}
          onQuantityChange={setServiceQuantity}
          onMark={(item, movement) => void onMarkService(item, movement, serviceQuantity)}
        />
      )}
      <Separator />
      <ul className="m-0 grid list-none gap-2.5 p-0 [&_li]:flex [&_li]:justify-between [&_li]:gap-4">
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
                disabled={working || awaitingPayment}
                onClick={() => void onMarkService(item, "delivered", serviceQuantity)}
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
      <div className="flex items-center justify-between text-[1.15rem] [&_strong]:text-[1.6rem]">
        <span>Total</span>
        <strong className="tabular-nums">{totalLabel}</strong>
      </div>
      {items.length > 0 && selectedAccount?.status !== "paid" && (
        <PayForm
          key={`pay-${accountId}`}
          ctx={ctx}
          accountName={selectedAccount?.name ?? "Cuenta"}
          cashEntryMode={cashEntryMode}
          totalMinor={totalMinor}
          totalLabel={totalLabel}
          exactPaymentInput={exactPaymentInput}
          payment={payment}
          onPay={onPay}
        />
      )}
      {items.length === 0 && <CancelEmptyAccount ctx={ctx} onCancel={onCancel} />}
    </Card>
  );
}

/** Adds a product line to the selected account. */
function AddItemForm({
  ctx,
  product,
  available,
  paymentTiming,
  initialStatus,
  onAddItem,
}: {
  ctx: SalesContext;
  product: Product;
  available: number | undefined;
  paymentTiming: PaymentTiming;
  initialStatus: LineServiceStatus;
  onAddItem: (line: {
    product: Product;
    quantity: string;
    amount: string;
    lineServiceStatus: LineServiceStatus;
  }) => Promise<boolean | undefined>;
}) {
  const { business, working } = ctx;
  const [quantity, setQuantity] = useState("1");
  const [amount, setAmount] = useState("");
  const [lineServiceStatus, setLineServiceStatus] = useState(initialStatus);
  async function add(event: FormEvent) {
    event.preventDefault();
    if (await onAddItem({ product, quantity, amount, lineServiceStatus })) {
      setAmount("");
      setQuantity("1");
    }
  }
  return (
    <form className="max-w-[460px]" onSubmit={(event) => void add(event)}>
      <FieldGroup>
        {product.sale_mode === "quantity" ? (
          <Field>
            <FieldLabel htmlFor="product-quantity">Cantidad de {product.name}</FieldLabel>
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
              Importe de {product.name} ({business.currency})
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
            onChange={(event) => setLineServiceStatus(event.target.value as LineServiceStatus)}
          >
            <option value="delivered" disabled={paymentTiming === "before_service"}>
              Ya entregado
            </option>
            <option value="pending">Por preparar</option>
          </select>
          <p>
            {paymentTiming === "before_service"
              ? "Cobra antes de entregar; los productos quedan por preparar."
              : "Entrega todos los productos antes de cobrar."}
          </p>
        </Field>
        <Button
          type="button"
          disabled={working || (available !== undefined && available < Number(quantity))}
          onClick={(event) => void add(event)}
        >
          Añadir producto
        </Button>
      </FieldGroup>
    </form>
  );
}

/** Moves lines between accounts of the same table. */
function TableTransfer({
  ctx,
  accounts,
  items,
  selectedAccount,
  transferItemId,
  transferQuantity,
  onQuantityChange,
  onMoveItem,
}: {
  ctx: SalesContext;
  accounts: Account[];
  items: Line[];
  selectedAccount: Account;
  transferItemId: string;
  transferQuantity: string;
  onQuantityChange: (quantity: string) => void;
  onMoveItem: (item: Line, destinationId: string, quantity: string) => Promise<boolean | undefined>;
}) {
  const { working } = ctx;
  const [destinationId, setDestinationId] = useState("");
  const transferItem = items.find((item) => item.id === transferItemId);
  async function move() {
    if (transferItem && (await onMoveItem(transferItem, destinationId, transferQuantity)))
      setDestinationId("");
  }
  return (
    <ItemCard as="div">
      <h3>Separar productos sin cobrar</h3>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="transfer-destination">Cuenta de destino</FieldLabel>
          <select
            id="transfer-destination"
            value={destinationId}
            onChange={(event) => setDestinationId(event.target.value)}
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
        {transferItem?.sale_mode === "quantity" && (
          <Field>
            <FieldLabel htmlFor="transfer-quantity">Cantidad a trasladar</FieldLabel>
            <Input
              id="transfer-quantity"
              type="number"
              min="1"
              max={transferItem.quantity ?? 1}
              value={transferQuantity}
              onChange={(event) => onQuantityChange(event.target.value)}
            />
          </Field>
        )}
        <p>
          El importe registrado se reparte entre origen y destino. El último traslado conserva el
          saldo exacto.
        </p>
        <Button
          type="button"
          disabled={working || !transferItemId || !destinationId}
          onClick={() => void move()}
        >
          Trasladar producto
        </Button>
      </FieldGroup>
    </ItemCard>
  );
}

/** Marks lines prepared or delivered when service tracking is on. */
function ServiceMovements({
  ctx,
  items,
  serviceQuantity,
  awaitingPayment,
  onQuantityChange,
  onMark,
}: {
  ctx: SalesContext;
  items: Line[];
  serviceQuantity: string;
  awaitingPayment: boolean;
  onQuantityChange: (quantity: string) => void;
  onMark: (item: Line, movement: Movement) => void;
}) {
  const { working } = ctx;
  return (
    <ItemCard as="div">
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
          onChange={(event) => onQuantityChange(event.target.value)}
        />
      </Field>
      {items.map((item) => {
        const units = item.quantity ?? 1;
        const ready = item.ready_quantity ?? 0;
        const delivered =
          item.delivered_quantity ?? (item.service_status === "delivered" ? units : 0);
        const pending = units - ready - delivered;
        return (
          <ItemCard key={`service-${item.id}`}>
            <strong>{item.product_name}</strong>
            <p>
              Pendientes {Math.max(0, pending)} · Listas {ready} · Entregadas {delivered}
              {pending < 0 ? ` · Excedente ${Math.abs(pending)}` : ""}
            </p>
            <div className="flex flex-wrap gap-2.5">
              <Button
                type="button"
                variant="outline"
                disabled={working || pending <= 0}
                onClick={() => onMark(item, "prepared")}
              >
                Marcar listas
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={working || ready < Number(serviceQuantity) || awaitingPayment}
                onClick={() => onMark(item, "delivered")}
              >
                Marcar entregadas
              </Button>
            </div>
          </ItemCard>
        );
      })}
    </ItemCard>
  );
}

/** Collects payment for the selected account. */
export function PayForm({
  ctx,
  accountName,
  cashEntryMode,
  totalMinor,
  totalLabel,
  exactPaymentInput,
  payment,
  onPay,
}: {
  ctx: SalesContext;
  accountName: string;
  cashEntryMode: string;
  totalMinor: bigint;
  totalLabel: string;
  exactPaymentInput: string;
  payment?: PaymentSettings;
  onPay: (received: string, via?: PaymentVia) => Promise<boolean | undefined>;
}) {
  const { business, decimalSeparator, working } = ctx;
  const [received, setReceived] = useState("");
  const [keypadOpen, setKeypadOpen] = useState(false);
  const scale = currencyScale(business.currency, business.locale);
  const parsed = parseMinorUnits(received, scale, decimalSeparator);
  const diff = parsed !== null ? parsed - totalMinor : null;
  const otherMethodsOn = Boolean(payment?.methods.length) && ctx.isOnline;
  const tenders =
    cashEntryMode === "exact"
      ? []
      : suggestedCashTenders(totalMinor, business.currency, business.locale);

  async function pay(event: FormEvent) {
    event.preventDefault();
    if (await onPay(received)) setReceived("");
  }
  return (
    <>
      <form className="max-w-[460px]" onSubmit={(event) => void pay(event)}>
        <FieldGroup>
          {cashEntryMode === "exact" ? (
            <p>Cobro rápido configurado: recibe exactamente {totalLabel}.</p>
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
          {cashEntryMode !== "exact" && (
            <div
              className="flex flex-wrap items-center gap-2"
              role="group"
              aria-label="Billetes sugeridos"
            >
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setReceived(exactPaymentInput)}
              >
                Efectivo exacto · {totalLabel}
              </Button>
              {tenders.map((value) => (
                <Button
                  key={value.toString()}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setReceived(formatInputMinorUnits(value, business.currency, business.locale))
                  }
                >
                  {formatMinorUnits(value, business.currency, business.locale)}
                </Button>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={() => setKeypadOpen(true)}>
                <Calculator data-icon="inline-start" aria-hidden="true" /> Teclado de cobro
              </Button>
            </div>
          )}
          {cashEntryMode !== "exact" && diff !== null && (
            <State tone={diff < ZERO ? "warn" : "ok"}>
              {diff < ZERO
                ? `Faltan ${formatMinorUnits(-diff, business.currency, business.locale)}`
                : diff === ZERO
                  ? "Pago exacto · sin cambio"
                  : `Cambio a entregar: ${formatMinorUnits(diff, business.currency, business.locale)}`}
            </State>
          )}
          <div className="flex flex-wrap gap-2.5">
            <Button type="button" disabled={working} onClick={(event) => void pay(event)}>
              Cobrar cuenta completa
            </Button>
            {otherMethodsOn && (
              <Button
                type="button"
                variant="outline"
                disabled={working}
                onClick={() => setKeypadOpen(true)}
              >
                Cobrar con otro medio
              </Button>
            )}
          </div>
        </FieldGroup>
      </form>
      {(cashEntryMode !== "exact" || otherMethodsOn) && (
        <CashKeypadDialog
          key={`${keypadOpen}-${accountName}-${received}`}
          open={keypadOpen}
          onOpenChange={setKeypadOpen}
          mode="collect"
          title={`Cobrar ${accountName}`}
          referenceLabel="Total"
          referenceMinor={totalMinor}
          currency={business.currency}
          locale={business.locale}
          initialValue={received}
          onConfirm={async (value) => {
            if (await onPay(value)) setReceived("");
          }}
          payment={otherMethodsOn ? payment : undefined}
          onConfirmMethod={async (method, reference) => {
            if (await onPay("", { method, reference })) setReceived("");
          }}
        />
      )}
    </>
  );
}

/** Cancels an account that has no lines. */
function CancelEmptyAccount({
  ctx,
  onCancel,
}: {
  ctx: SalesContext;
  onCancel: (reason: string) => Promise<boolean | undefined>;
}) {
  const { working } = ctx;
  const [reason, setReason] = useState("");
  async function cancel() {
    if (await onCancel(reason)) setReason("");
  }
  return (
    <FieldGroup>
      <Field>
        <FieldLabel htmlFor="cancel-reason">Motivo de cancelación sin cobro</FieldLabel>
        <Input
          id="cancel-reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={500}
        />
      </Field>
      <Button variant="outline" disabled={working || !reason.trim()} onClick={() => void cancel()}>
        Cancelar cuenta sin cobro
      </Button>
    </FieldGroup>
  );
}

/** Table map with account shortcuts and the new-table form. */
export function SalesTablesSection({
  ctx,
  tables,
  accounts,
  salesCache,
  accountId,
  preferredTableId,
  canOpenAccount,
  pedidosEnabled,
  onOpenAccount,
  onSelectAccount,
  onReleaseTable,
  onCreateTable,
  renderPanel,
  onPickTable,
}: {
  renderPanel?: (table: TableView) => ReactNode;
  onPickTable: (accountId: string) => void;
  ctx: SalesContext;
  tables: BusinessTable[];
  accounts: Account[];
  salesCache: SalesSnapshot | null;
  accountId: string;
  preferredTableId: string;
  canOpenAccount: boolean;
  pedidosEnabled: boolean;
  onOpenAccount: (tableId: string) => void;
  onSelectAccount: (accountId: string) => void;
  onReleaseTable: (table: BusinessTable) => Promise<void>;
  onCreateTable: (name: string) => Promise<boolean | undefined>;
}) {
  const { business, isOnline, working } = ctx;
  const [tableName, setTableName] = useState("");
  async function create(event: FormEvent) {
    event.preventDefault();
    if (await onCreateTable(tableName)) setTableName("");
  }
  return (
    <SalesTables
      key={business.id}
      shapes={business.floor_areas}
      tables={describeSalesTables(tables, accounts, salesCache?.items ?? {}, {
        counter: business.counter_payment_timing,
        takeout: business.takeout_payment_timing,
      })}
      accountId={accountId}
      preferredTableId={preferredTableId}
      isOnline={isOnline}
      working={working}
      canOpenAccount={canOpenAccount}
      accountBlockReason={
        pedidosEnabled
          ? "Abre caja para atender o abrir cuentas."
          : "Pedidos está desactivado. Puedes consultar las mesas."
      }
      onOpenAccount={onOpenAccount}
      onSelectAccount={onSelectAccount}
      onReleaseTable={(table) => void onReleaseTable(table)}
      renderPanel={renderPanel}
      onPickTable={(table) => {
        const first = table.accounts[0];
        if (first && !table.accounts.some((account) => account.id === accountId))
          onPickTable(first.id);
      }}
      createTableForm={
        <form
          className="my-5 flex flex-wrap items-end gap-2 **:data-[slot=field]:flex-[1_1_170px]"
          onSubmit={(event) => void create(event)}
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
