import type { Product } from "@/business/business-types";
import { formatInputMinorUnits } from "@/business/money";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { methodLabel, type OtherMethod } from "@/sales/payment-methods";
import { addDays, money, weekday, type OrderBusiness } from "./order-model";
import { OrderProducts } from "./order-products";
import { muted } from "./order-styles";
import { QuantityStepper } from "./quantity-stepper";
import { useOrderDraft, type OrderDraft, type OrderMethod } from "./use-order-draft";

/** Two columns: the catalog to pick from, and the order being written. */
export function OrderBuilder({
  business,
  products,
  frequent,
  today,
  time,
  canTakeAdvance,
  methods,
  blocked,
  onSave,
  onCancel,
}: {
  business: OrderBusiness;
  products: Product[];
  /** Product ids, most ordered first. */
  frequent: string[];
  today: string;
  time: string;
  canTakeAdvance: boolean;
  /** Methods besides cash the business accepts. */
  methods: OtherMethod[];
  blocked: boolean;
  onSave: (draft: OrderDraft) => void;
  onCancel: () => void;
}) {
  const form = useOrderDraft({ business, products, today, time, methods, onSave });
  const {
    lines,
    total,
    customerName,
    setCustomerName,
    customerPhone,
    setCustomerPhone,
    dueDate,
    setDueDate,
    dueTime,
    setDueTime,
    advance,
    setAdvance,
    advanceMinor,
    note,
    setNote,
    method,
    setMethod,
    missing,
    submit,
  } = form;

  // Saturday and Monday are the next ones after tomorrow.
  const next = (day: number) => addDays(today, (day - weekday(today) + 7) % 7 || 7);
  const shortcuts = [
    ["Mañana", addDays(today, 1)],
    ["Sábado", next(6)],
    ["Lunes", next(1)],
  ];

  return (
    <>
      <OrderProducts form={form} business={business} frequent={frequent} onCancel={onCancel} />

      <form
        onSubmit={submit}
        noValidate
        role="complementary"
        aria-label="Nuevo encargo"
        className="grid min-w-0 content-start gap-4 rounded-lg border border-border bg-card p-5"
      >
        <p className="text-[0.8125rem] text-muted-foreground">Nuevo encargo</p>
        {lines.length ? (
          <ul>
            {lines.map(({ product, amount }) => (
              <li key={product.id} className="grid gap-1 border-t border-border py-2">
                <span className="flex items-baseline justify-between gap-3 text-[0.875rem]">
                  <span className="wrap-anywhere">{product.name}</span>
                  <span className="tabular-nums">{money(amount, business)}</span>
                </span>
                <QuantityStepper product={product} form={form} />
              </li>
            ))}
          </ul>
        ) : (
          <p className={muted}>Elige productos para armar el encargo.</p>
        )}
        <p className="flex items-baseline justify-between border-t border-border pt-3">
          <span>Total</span>
          <strong className="tabular-nums">{money(total, business)}</strong>
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Field>
            <FieldLabel htmlFor="order-name">Nombre</FieldLabel>
            <Input
              id="order-name"
              autoComplete="off"
              maxLength={120}
              value={customerName}
              onChange={(event) => setCustomerName(event.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="order-phone">Teléfono (opcional)</FieldLabel>
            <Input
              id="order-phone"
              type="tel"
              maxLength={40}
              value={customerPhone}
              onChange={(event) => setCustomerPhone(event.target.value)}
            />
          </Field>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Atajos de fecha">
          {shortcuts.map(([label, date]) => (
            <Button
              key={label}
              type="button"
              variant={dueDate === date ? "secondary" : "outline"}
              aria-pressed={dueDate === date}
              onClick={() => setDueDate(date)}
            >
              {label}
            </Button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field>
            <FieldLabel htmlFor="order-date">Fecha</FieldLabel>
            <Input
              id="order-date"
              type="date"
              min={today}
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="order-time">Hora de entrega</FieldLabel>
            <Input
              id="order-time"
              type="time"
              step={900}
              value={dueTime}
              onChange={(event) => setDueTime(event.target.value)}
            />
          </Field>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
          <Field>
            <FieldLabel htmlFor="order-advance">Anticipo (opcional)</FieldLabel>
            <Input
              id="order-advance"
              inputMode="decimal"
              placeholder="0"
              disabled={!canTakeAdvance}
              value={advance}
              onChange={(event) => setAdvance(event.target.value)}
            />
          </Field>
          <Button
            type="button"
            variant="outline"
            disabled={!canTakeAdvance || total === 0n}
            onClick={() =>
              setAdvance(formatInputMinorUnits(total / 2n, business.currency, business.locale))
            }
          >
            Mitad
          </Button>
        </div>
        {methods.length > 0 && (
          <label className="grid gap-1 text-[0.8125rem] font-semibold">
            Medio del anticipo
            <select
              value={method}
              onChange={(event) => setMethod(event.target.value as OrderMethod)}
            >
              <option value="efectivo">Efectivo</option>
              {methods.map((id) => (
                <option key={id} value={id}>
                  {methodLabel(id)}
                </option>
              ))}
            </select>
          </label>
        )}
        <p className={muted}>
          {!canTakeAdvance
            ? "Para recibir un anticipo, la caja debe estar abierta y necesitas el permiso «Cobrar»."
            : total
              ? `Saldo al entregar: ${money(total - (advanceMinor ?? 0n), business)}.`
              : "Agrega productos para calcular el saldo."}
        </p>
        <Field>
          <FieldLabel htmlFor="order-note">Nota (opcional)</FieldLabel>
          <textarea
            id="order-note"
            rows={2}
            maxLength={500}
            className="w-full rounded-lg border border-input bg-transparent px-3 py-2.5 text-[0.9375rem] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
        <p id="order-missing" className={muted}>
          {missing.length ? `Falta: ${missing.join(", ")}.` : "Todo listo para guardar."}
        </p>
        <Button
          type="submit"
          disabled={blocked || missing.length > 0}
          aria-describedby="order-missing"
        >
          Guardar encargo{total ? ` · ${money(total, business)}` : ""}
        </Button>
      </form>
    </>
  );
}
