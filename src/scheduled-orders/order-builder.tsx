import { useState, type FormEvent } from "react";
import { Minus, Plus } from "lucide-react";
import type { Product } from "@/business/business-types";
import {
  currencyScale,
  decimalSeparator,
  formatInputMinorUnits,
  parseMinorUnits,
} from "@/business/money";
import { Section } from "@/business/page";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { methodLabel, type OtherMethod } from "@/sales/payment-methods";
import { addDays, money, weekday, type OrderBusiness } from "./order-model";

export type OrderDraft = {
  customerName: string;
  customerPhone: string;
  dueDate: string;
  dueTime: string;
  items: { product_id: string; quantity: number }[];
  advanceMinor: string;
  method: string;
  note: string;
};

const FREQUENT = "Frecuentes";
const ALL = "Todos";
const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const muted = "text-[0.8125rem] text-muted-foreground wrap-anywhere";

/** Two columns: the catalog to pick from, and the order being written. */
export function OrderBuilder({
  business,
  products,
  frequent,
  today,
  time,
  canTakeAdvance,
  methods,
  cashOpen,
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
  cashOpen: boolean;
  blocked: boolean;
  onSave: (draft: OrderDraft) => void;
  onCancel: () => void;
}) {
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState(FREQUENT);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [advance, setAdvance] = useState("");
  const [note, setNote] = useState("");
  const [method, setMethod] = useState<string>(cashOpen ? "efectivo" : (methods[0] ?? "efectivo"));

  const catalog = products.filter(
    (product) =>
      product.active && product.sale_mode === "quantity" && BigInt(product.price_minor_units) > 0n,
  );
  const price = (product: Product) => money(BigInt(product.price_minor_units), business);
  const lines = catalog
    .filter(({ id }) => quantities[id] > 0)
    .map((product) => ({
      product,
      quantity: quantities[product.id],
      amount: BigInt(product.price_minor_units) * BigInt(quantities[product.id]),
    }));
  const total = lines.reduce((sum, line) => sum + line.amount, 0n);
  const scale = currencyScale(business.currency, business.locale);
  const advanceMinor = advance
    ? parseMinorUnits(advance, scale, decimalSeparator(business.locale))
    : 0n;
  const past = dueDate !== "" && dueTime !== "" && `${dueDate}T${dueTime}` <= `${today}T${time}`;
  const missing = [
    !customerName.trim() && "cliente",
    !lines.length && "productos",
    (!dueDate || !dueTime) && "fecha y hora",
    past && "una hora que no haya pasado",
    (advanceMinor === null || advanceMinor < 0n || advanceMinor > total) &&
      "un anticipo que no supere el total",
  ].filter(Boolean);

  const setQuantity = (id: string, quantity: number) =>
    setQuantities((current) => ({
      ...current,
      [id]: Math.max(0, Math.min(999, Math.trunc(quantity) || 0)),
    }));

  const categories = [...new Set(catalog.flatMap(({ category }) => (category ? [category] : [])))];
  const groups = [FREQUENT, ...categories, ALL];
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const searching = words.length > 0;
  const results = searching
    ? catalog.filter(({ name }) => words.every((word) => normalize(name).includes(word)))
    : [];
  const ranked = frequent.flatMap((id) => catalog.find((product) => product.id === id) ?? []);
  const shown =
    group === ALL
      ? catalog
      : group === FREQUENT
        ? (ranked.length ? ranked : catalog).slice(0, 6)
        : catalog.filter(({ category }) => category === group);

  // Saturday and Monday are the next ones after tomorrow.
  const next = (day: number) => addDays(today, (day - weekday(today) + 7) % 7 || 7);
  const shortcuts = [
    ["Mañana", addDays(today, 1)],
    ["Sábado", next(6)],
    ["Lunes", next(1)],
  ];

  function submit(event: FormEvent) {
    event.preventDefault();
    if (missing.length || advanceMinor === null) return;
    onSave({
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      dueDate,
      dueTime,
      items: lines.map(({ product, quantity }) => ({ product_id: product.id, quantity })),
      advanceMinor: advanceMinor.toString(),
      method,
      note: note.trim(),
    });
  }

  const stepper = (product: Product) => (
    <div role="group" aria-label={product.name} className="flex items-center gap-1">
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label={`Quitar uno de ${product.name}`}
        disabled={!quantities[product.id]}
        onClick={() => setQuantity(product.id, (quantities[product.id] ?? 0) - 1)}
      >
        <Minus aria-hidden="true" />
      </Button>
      <Input
        inputMode="numeric"
        aria-label={`Cantidad de ${product.name}`}
        placeholder="0"
        className="w-14 px-1 text-center"
        value={quantities[product.id] || ""}
        onChange={(event) => setQuantity(product.id, Number(event.target.value.replace(/\D/g, "")))}
      />
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label={`Agregar uno de ${product.name}`}
        onClick={() => setQuantity(product.id, (quantities[product.id] ?? 0) + 1)}
      >
        <Plus aria-hidden="true" />
      </Button>
    </div>
  );

  return (
    <>
      <Section
        id="order-products"
        title="Productos"
        count={lines.length ? `${lines.length} en el encargo` : "Ninguno aún"}
        action={
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancelar
          </Button>
        }
      >
        <Input
          type="search"
          autoComplete="off"
          aria-label="Buscar producto"
          placeholder={`Buscar entre ${catalog.length} productos`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || !results[0]) return;
            event.preventDefault();
            setQuantity(results[0].id, (quantities[results[0].id] ?? 0) + 1);
          }}
        />
        <div className="my-3 flex flex-wrap gap-1.5" role="group" aria-label="Categoría">
          {groups.map((name) => {
            const chosen = lines.filter(({ product }) => product.category === name).length;
            return (
              <Button
                key={name}
                type="button"
                variant={!searching && group === name ? "secondary" : "ghost"}
                aria-pressed={!searching && group === name}
                onClick={() => {
                  setQuery("");
                  setGroup(name);
                }}
              >
                {name}
                {chosen > 0 && ` · ${chosen}`}
              </Button>
            );
          })}
        </div>
        {searching ? (
          results.length ? (
            <ul>
              {results.map((product) => (
                <li
                  key={product.id}
                  className="flex items-center justify-between gap-3 border-t border-border py-2"
                >
                  <span className="min-w-0 wrap-anywhere">
                    {product.name}
                    <small className={`block ${muted}`}>{price(product)}</small>
                  </span>
                  {stepper(product)}
                </li>
              ))}
            </ul>
          ) : (
            <p className={muted}>Nada coincide con «{query.trim()}».</p>
          )
        ) : (
          <div className="grid grid-cols-2 gap-2 min-[640px]:grid-cols-3">
            {shown.map((product) => (
              <button
                key={product.id}
                type="button"
                aria-label={`Agregar ${product.name}, ${price(product)}`}
                onClick={() => setQuantity(product.id, (quantities[product.id] ?? 0) + 1)}
                className="relative grid min-h-20 content-between gap-2 rounded-lg border border-border bg-card p-3 text-left transition-colors hover:bg-muted"
              >
                <span className="text-[0.875rem] font-medium wrap-anywhere">{product.name}</span>
                <small className="text-muted-foreground tabular-nums">{price(product)}</small>
                {quantities[product.id] > 0 && (
                  <b
                    aria-hidden="true"
                    className="absolute top-2 right-2 rounded-full bg-primary px-2 text-[0.75rem] text-primary-foreground"
                  >
                    {quantities[product.id]}
                  </b>
                )}
              </button>
            ))}
          </div>
        )}
      </Section>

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
                {stepper(product)}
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
            <select value={method} onChange={(event) => setMethod(event.target.value)}>
              {cashOpen && <option value="efectivo">Efectivo</option>}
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
            ? "Para recibir un anticipo, la caja debe estar abierta y necesitas cobrar en efectivo."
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
