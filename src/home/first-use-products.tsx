import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { currencyScale, decimalSeparator, parseMinorUnits } from "@/business/money";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { HomeBusiness, HomeProduct } from "./home-view";

export function Catalog({
  products,
  money,
  blocked,
  onRemove,
}: {
  products: HomeProduct[];
  money: (value: bigint) => string;
  blocked: boolean;
  onRemove: (product: HomeProduct) => void;
}) {
  if (!products.length) return null;
  return (
    <ul aria-label="Catálogo" className="mb-4 text-[0.8125rem]">
      {products.map((product) => (
        <li
          key={product.id}
          className="flex items-center justify-between gap-2 border-b border-border py-1.5"
        >
          <span className="min-w-0 flex-1 wrap-anywhere">{product.name}</span>
          <span className="tabular-nums">
            {product.sale_mode === "amount"
              ? "Por importe"
              : money(BigInt(product.price_minor_units))}
          </span>
          <button
            type="button"
            aria-label={`Quitar ${product.name}`}
            disabled={blocked}
            onClick={() => onRemove(product)}
            className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function AddProduct({
  business,
  products,
  blocked,
  onAdd,
}: {
  business: HomeBusiness;
  products: HomeProduct[];
  blocked: boolean;
  onAdd: (product: Omit<HomeProduct, "id">) => Promise<boolean>;
}) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [byAmount, setByAmount] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    const clean = name.trim();
    const minor = byAmount
      ? 0n
      : parseMinorUnits(
          price,
          currencyScale(business.currency, business.locale),
          decimalSeparator(business.locale),
        );
    const problem = !clean
      ? "Escribe un nombre."
      : minor === null || (!byAmount && minor <= 0n)
        ? "Escribe un precio."
        : products.some((product) => product.name.toLowerCase() === clean.toLowerCase())
          ? "Ya está en el catálogo."
          : "";
    setError(problem);
    if (problem) return;
    const saved = await onAdd({
      name: clean,
      price_minor_units: String(minor),
      sale_mode: byAmount ? "amount" : "quantity",
    });
    if (!saved) return;
    setName("");
    setPrice("");
    setByAmount(false);
  }

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="grid gap-3">
      <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-2">
        <Field>
          <FieldLabel htmlFor="start-product">Producto</FieldLabel>
          <Input
            id="start-product"
            value={name}
            maxLength={120}
            autoComplete="off"
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="start-price">Precio</FieldLabel>
          <Input
            id="start-price"
            inputMode="decimal"
            autoComplete="off"
            disabled={byAmount}
            placeholder={byAmount ? "Al vender" : undefined}
            value={byAmount ? "" : price}
            onChange={(event) => setPrice(event.target.value)}
          />
        </Field>
      </div>
      <label className="flex min-h-11 items-center gap-2 text-[0.8125rem]">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={byAmount}
          onChange={(event) => setByAmount(event.target.checked)}
        />
        Se vende por importe
      </label>
      {error && (
        <p role="alert" className="text-[0.8125rem] text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" variant="outline" disabled={blocked}>
        Agregar
      </Button>
    </form>
  );
}
