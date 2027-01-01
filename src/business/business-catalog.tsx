import { Card, CardEyebrow, CardHeader } from "@/components/ui/card";
import { useState } from "react";
import type { FormEvent } from "react";
import { Check, PackagePlus, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { currencyScale, decimalSeparator, formatMinorUnits, parseMinorUnits } from "./money";
import { State } from "./page";
import type { BackendClient, Business, Feedback, Product } from "./business-types";

function priceInput(amount: bigint, currency: string, locale: string) {
  const scale = currencyScale(currency, locale);
  const factor = 10n ** BigInt(scale);
  const whole = amount / factor;
  if (!scale) return whole.toString();
  return `${whole}${decimalSeparator(locale)}${(amount % factor).toString().padStart(scale, "0")}`;
}

function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

function ProductGroup({
  title,
  items,
  selectedId,
  business,
  onSelect,
}: {
  title: string;
  items: Product[];
  selectedId: string | null;
  business: Business;
  onSelect: (product: Product) => void;
}) {
  if (!items.length) return null;
  return (
    <div className="space-y-1.5">
      <p className="flex items-baseline justify-between text-[0.75rem] font-semibold tracking-[0.06em] text-muted-foreground uppercase">
        <span>{title}</span>
        <span className="tabular-nums">{items.length}</span>
      </p>
      <div className="divide-y divide-border border-y border-border">
        {items.map((product) => {
          const selected = selectedId === product.id;
          return (
            <div
              key={product.id}
              className={`flex items-center justify-between gap-3 py-2.5 transition-colors ${
                selected ? "bg-primary/35 px-2.5 -mx-2.5 rounded-lg" : ""
              }`}
            >
              <div className="min-w-0 flex-1">
                <strong
                  className={`block text-[0.9375rem] font-semibold wrap-anywhere ${
                    product.active ? "" : "text-muted-foreground line-through decoration-border"
                  }`}
                >
                  {product.name}
                </strong>
                <small className="block text-[0.8125rem] text-muted-foreground">
                  {product.sale_mode === "amount" ? "Venta por importe" : "Venta por cantidad"}
                </small>
              </div>
              <strong className="shrink-0 text-[0.9375rem] font-semibold tabular-nums">
                {formatMinorUnits(
                  BigInt(product.price_minor_units),
                  business.currency,
                  business.locale,
                )}
              </strong>
              <Button variant="outline" size="sm" onClick={() => onSelect(product)}>
                Editar
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function BusinessCatalog({
  client,
  business,
  products,
  feedback,
}: {
  client: BackendClient;
  business: Business;
  products: Product[];
  feedback: Feedback;
}) {
  const [productName, setProductName] = useState("");
  const [productPrice, setProductPrice] = useState("");
  const [productId, setProductId] = useState<string | null>(null);
  const [saleMode, setSaleMode] = useState("quantity");
  const [productActive, setProductActive] = useState(true);
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");

  function edit(product: Product | null) {
    setProductId(product?.id ?? null);
    setProductName(product?.name ?? "");
    setProductPrice(
      product
        ? priceInput(BigInt(product.price_minor_units), business.currency, business.locale)
        : "",
    );
    setSaleMode(product?.sale_mode ?? "quantity");
    setProductActive(product ? product.active : true);
    setCategory(product?.category ?? "");
  }

  async function saveProduct(event: FormEvent) {
    event.preventDefault();
    const scale = currencyScale(business.currency, business.locale);
    const minor = parseMinorUnits(productPrice, scale, decimalSeparator(business.locale));
    if (minor === null) {
      feedback.fail(`Escribe un importe válido con máximo ${scale} decimales.`);
      return;
    }
    await feedback.perform(async () => {
      feedback.fail("");
      const previous = products.find(({ id }) => id === productId)?.category ?? "";
      const { data: savedId, error: saveError } = await client.rpc("save_business_product", {
        p_business_id: business.id,
        p_product_id: productId,
        p_name: productName.trim(),
        p_price_minor_units: minor.toString(),
        p_sale_mode: saleMode,
        p_active: productActive,
      });
      // Only when it changes, so saving a product does not depend on categories.
      const categoryError =
        !saveError && category.trim() !== previous
          ? (
              await client.rpc("set_business_product_category", {
                p_business_id: business.id,
                p_product_id: productId ?? (savedId as string),
                p_category: category.trim(),
              })
            ).error
          : null;
      if (saveError) feedback.fail(saveError.message);
      else if (categoryError) feedback.fail(categoryError.message);
      else {
        edit(null);
        feedback.confirm(
          productId
            ? "Producto actualizado."
            : "Producto guardado. Su precio queda visible en el catálogo.",
        );
      }
    });
  }

  const needle = normalize(query);
  const filtered = needle
    ? products.filter((item) => normalize(item.name).includes(needle))
    : products;
  const activeProducts = filtered.filter((item) => item.active);
  const inactiveProducts = filtered.filter((item) => !item.active);

  return (
    <Card id="business-catalog">
      <CardHeader>
        <div>
          <CardEyebrow>03 / CATÁLOGO COMPARTIDO</CardEyebrow>
          <h2>
            <PackagePlus aria-hidden="true" /> Productos y precios
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline">No activa existencias</Badge>
          {productId && (
            <Button type="button" variant="outline" size="sm" onClick={() => edit(null)}>
              <Plus size={14} aria-hidden="true" />
              Nuevo
            </Button>
          )}
        </div>
      </CardHeader>
      <p>
        Los precios se muestran antes de vender. Vender por importe no exige cantidad física ni
        control de stock.
      </p>

      <div className="mt-5 grid gap-7 min-[860px]:grid-cols-[minmax(0,1fr)_22rem] min-[860px]:items-start">
        <div className="space-y-5">
          {products.length > 0 && (
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar producto"
              aria-label="Buscar producto"
            />
          )}
          {filtered.length === 0 ? (
            <p className="text-[0.875rem] text-muted-foreground">
              {products.length === 0
                ? "Todavía no hay productos en el catálogo. Crea el primero en el panel."
                : "Ningún producto coincide con la búsqueda."}
            </p>
          ) : (
            <>
              <ProductGroup
                title="Disponibles"
                items={activeProducts}
                selectedId={productId}
                business={business}
                onSelect={edit}
              />
              <ProductGroup
                title="Inactivos"
                items={inactiveProducts}
                selectedId={productId}
                business={business}
                onSelect={edit}
              />
            </>
          )}
        </div>

        <form
          className="space-y-4 rounded-xl border border-border bg-background/45 p-4 min-[860px]:sticky min-[860px]:top-20"
          onSubmit={(event) => void saveProduct(event)}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-serif text-[1.1875rem] leading-tight font-normal">
              {productId ? "Editar producto" : "Nuevo producto"}
            </h3>
            {productId && (
              <State tone={productActive ? "ok" : "none"}>
                {productActive ? "Disponible" : "Inactivo"}
              </State>
            )}
          </div>
          <Field>
            <FieldLabel htmlFor="product-name">Producto</FieldLabel>
            <Input
              id="product-name"
              value={productName}
              onChange={(event) => setProductName(event.target.value)}
              maxLength={120}
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="product-price">Precio de venta ({business.currency})</FieldLabel>
            <Input
              id="product-price"
              inputMode="decimal"
              value={productPrice}
              onChange={(event) => setProductPrice(event.target.value)}
              placeholder={business.locale === "en-US" ? "0.00" : "0,00"}
              required
            />
            <small>
              Máximo {currencyScale(business.currency, business.locale)} decimales; el importe se
              guarda en unidades menores.
            </small>
          </Field>
          <Field>
            <FieldLabel htmlFor="sale-mode">Cómo se vende</FieldLabel>
            <select
              id="sale-mode"
              value={saleMode}
              onChange={(event) => setSaleMode(event.target.value)}
            >
              <option value="quantity">Por cantidad</option>
              <option value="amount">Por importe</option>
            </select>
          </Field>
          <Field>
            <FieldLabel htmlFor="product-category">Categoría (opcional)</FieldLabel>
            <Input
              id="product-category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              maxLength={40}
              list="product-categories"
            />
            <datalist id="product-categories">
              {[...new Set(products.flatMap((item) => (item.category ? [item.category] : [])))].map(
                (name) => (
                  <option key={name} value={name} />
                ),
              )}
            </datalist>
          </Field>
          <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-[0.875rem]">
            <input
              type="checkbox"
              className="size-4 accent-(--accent-ink)"
              checked={productActive}
              onChange={(event) => setProductActive(event.target.checked)}
            />
            <span>Disponible para vender</span>
          </label>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button type="submit" disabled={feedback.working}>
              <Check data-icon="inline-start" aria-hidden="true" />
              {productId ? "Actualizar producto" : "Guardar producto"}
            </Button>
            {productId && (
              <Button type="button" variant="outline" onClick={() => edit(null)}>
                Cancelar edición
              </Button>
            )}
          </div>
        </form>
      </div>
    </Card>
  );
}
