import { useState, type FormEvent } from "react";
import { Minus, Plus, X } from "lucide-react";
import {
  currencyScale,
  decimalSeparator,
  formatMinorUnits,
  parseMinorUnits,
} from "@/business/money";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CashKeypadDialog } from "@/sales/cash-keypad";
import type { OtherMethod, PaymentSettings } from "@/sales/payment-methods";
import type { CashActionResult } from "./home-cash-actions";
import type { HomeBusiness, HomeProduct } from "./read-home";

const ZERO = 0n;
type Line = { product: HomeProduct; quantity: number | null; lineTotal: bigint };

/** Quantity products send `quantity`; amount products send `amountMinor`. */
export type DirectSaleCollect = (input: {
  items: { productId: string; quantity?: number; amountMinor?: string }[];
  receivedMinor: string;
  /** Present when paid by a method other than cash. */
  method?: OtherMethod;
  reference?: string;
}) => Promise<CashActionResult>;

export function HomeDirectSale({
  business,
  products,
  online,
  onClose,
  onCollect,
  payment,
}: {
  business: HomeBusiness;
  products: HomeProduct[];
  online: boolean;
  onClose: () => void;
  onCollect: DirectSaleCollect;
  payment?: PaymentSettings;
}) {
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [amounts, setAmounts] = useState<Record<string, bigint>>({});
  const [asking, setAsking] = useState<string | null>(null);
  const [amountText, setAmountText] = useState("");
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  const currency = business.currency ?? "COP";
  const scale = currencyScale(currency, business.locale);
  const separator = decimalSeparator(business.locale);
  const available = products.filter(
    (product) =>
      product.active &&
      (product.sale_mode === "amount" || BigInt(product.price_minor_units) > ZERO),
  );
  const askingProduct = available.find(({ id }) => id === asking);
  const lines = available.flatMap<Line>((product) => {
    if (product.sale_mode === "amount") {
      const amount = amounts[product.id];
      return amount ? [{ product, quantity: null, lineTotal: amount }] : [];
    }
    const quantity = quantities[product.id] ?? 0;
    if (quantity <= 0) return [];
    const lineTotal = BigInt(product.price_minor_units) * BigInt(quantity);
    return [{ product, quantity, lineTotal }];
  });
  const total = lines.reduce((sum, line) => sum + line.lineTotal, ZERO);

  function bump(productId: string, delta: number) {
    setError("");
    setStatus("");
    setQuantities((current) => {
      const next = (current[productId] ?? 0) + delta;
      if (next <= 0) {
        const rest = { ...current };
        delete rest[productId];
        return rest;
      }
      return { ...current, [productId]: next };
    });
  }

  function addAmount(event: FormEvent) {
    event.preventDefault();
    const amount = parseMinorUnits(amountText, scale, separator);
    if (!asking || amount === null || amount <= ZERO) {
      setError("Escribe un importe válido.");
      return;
    }
    setAmounts((current) => ({ ...current, [asking]: amount }));
    setAsking(null);
    setAmountText("");
    setError("");
    setStatus("");
  }

  async function confirmCash(rawValue: string) {
    const received = parseMinorUnits(rawValue, scale, separator);
    if (received === null || received < total) {
      setError("El efectivo recibido debe cubrir el total.");
      return;
    }
    await collect(received);
  }

  async function collect(received: bigint, method?: OtherMethod, reference?: string) {
    setWorking(true);
    setError("");
    setStatus("");
    const result = await onCollect({
      items: lines.map((line) =>
        line.quantity === null
          ? { productId: line.product.id, amountMinor: line.lineTotal.toString() }
          : { productId: line.product.id, quantity: line.quantity },
      ),
      receivedMinor: received.toString(),
      ...(method && { method, reference }),
    });
    setWorking(false);
    setKeypadOpen(false);
    if (result.ok) {
      setQuantities({});
      setAmounts({});
      setStatus(result.message);
    } else {
      setError(result.message);
    }
  }

  return (
    <section
      aria-label="Venta directa"
      className="grid min-w-0 gap-4 rounded-lg border border-border bg-card p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[0.8125rem] text-muted-foreground">Venta directa</p>
          <h3 className="font-serif text-[1.5rem] leading-tight font-normal tracking-[-0.01em]">
            Nueva cuenta directa
          </h3>
        </div>
        <button
          type="button"
          aria-label="Cerrar venta directa"
          onClick={onClose}
          className="inline-flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      {!online && (
        <p className="rounded-lg border border-border bg-background px-3 py-2 text-[0.75rem] text-warn">
          La venta directa desde Inicio necesita conexión. Puedes registrar ventas sin conexión en
          Ventas.
        </p>
      )}

      {available.length > 0 ? (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Productos disponibles">
          {available.map((product) => (
            <button
              key={product.id}
              type="button"
              disabled={!online || working}
              onClick={() =>
                product.sale_mode === "amount" ? setAsking(product.id) : bump(product.id, 1)
              }
              className="flex min-h-10 items-baseline gap-2 rounded-lg border border-border bg-background px-2.5 py-1.5 text-left text-[0.8125rem] transition-colors hover:bg-muted disabled:opacity-50"
            >
              <span className="font-medium">{product.name}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {product.sale_mode === "amount"
                  ? "Por importe"
                  : formatMinorUnits(BigInt(product.price_minor_units), currency, business.locale)}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className="text-[0.8125rem] text-muted-foreground">
          No hay productos activos en el catálogo.
        </p>
      )}

      {askingProduct && (
        <form onSubmit={addAmount} noValidate className="flex items-end gap-2">
          <label className="grid flex-1 gap-1 text-[0.8125rem]">
            Importe de {askingProduct.name}
            <Input
              inputMode="decimal"
              autoComplete="off"
              autoFocus
              value={amountText}
              onChange={(event) => setAmountText(event.target.value)}
            />
          </label>
          <Button type="submit" variant="outline">
            Agregar
          </Button>
        </form>
      )}

      {lines.length > 0 && (
        <ul className="text-[0.8125rem]">
          {lines.map(({ product, quantity, lineTotal }) => (
            <li
              key={product.id}
              className="flex items-center justify-between gap-2 border-t border-border py-2"
            >
              <span className="min-w-0 flex-1 wrap-anywhere">
                {quantity === null ? product.name : `${quantity} × ${product.name}`}
              </span>
              <div className="flex items-center gap-1">
                {quantity === null && (
                  <button
                    type="button"
                    aria-label={`Quitar ${product.name}`}
                    onClick={() => setAmounts((current) => ({ ...current, [product.id]: 0n }))}
                    className="inline-flex size-7 items-center justify-center rounded border border-border hover:bg-muted"
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                )}
                {quantity !== null && (
                  <>
                    <button
                      type="button"
                      aria-label={`Quitar uno de ${product.name}`}
                      onClick={() => bump(product.id, -1)}
                      className="inline-flex size-7 items-center justify-center rounded border border-border hover:bg-muted"
                    >
                      <Minus size={13} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Agregar uno de ${product.name}`}
                      onClick={() => bump(product.id, 1)}
                      className="inline-flex size-7 items-center justify-center rounded border border-border hover:bg-muted"
                    >
                      <Plus size={13} aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
              <span className="font-semibold whitespace-nowrap tabular-nums">
                {formatMinorUnits(lineTotal, currency, business.locale)}
              </span>
            </li>
          ))}
        </ul>
      )}

      <p className="flex items-baseline justify-between gap-3 border-t border-border pt-3 text-[0.9375rem]">
        <span>Total</span>
        <strong className="font-semibold tabular-nums">
          {formatMinorUnits(total, currency, business.locale)}
        </strong>
      </p>

      {error && (
        <p role="alert" className="text-[0.75rem] text-destructive">
          {error}
        </p>
      )}
      {status && (
        <p role="status" className="text-[0.75rem] text-foreground">
          {status}
        </p>
      )}

      <Button
        type="button"
        disabled={!online || working || lines.length === 0}
        onClick={() => setKeypadOpen(true)}
      >
        Cobrar
      </Button>

      {keypadOpen && (
        <CashKeypadDialog
          open={keypadOpen}
          onOpenChange={setKeypadOpen}
          mode="collect"
          title="Cobrar venta directa"
          referenceLabel="Total de la cuenta"
          referenceMinor={total}
          currency={currency}
          locale={business.locale}
          initialValue=""
          onConfirm={confirmCash}
          payment={payment}
          onConfirmMethod={(method, reference) => collect(total, method, reference)}
        />
      )}
    </section>
  );
}
