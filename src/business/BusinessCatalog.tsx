import { useState } from "react";
import type { FormEvent } from "react";
import { Check, PackagePlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { currencyScale, decimalSeparator, formatMinorUnits, parseMinorUnits } from "./money";
import type { BackendClient, Business, Feedback, Product } from "./business-types";

function priceInput(amount: bigint, currency: string, locale: string) {
  const scale = currencyScale(currency, locale);
  const factor = 10n ** BigInt(scale);
  const whole = amount / factor;
  if (!scale) return whole.toString();
  return `${whole}${decimalSeparator(locale)}${(amount % factor).toString().padStart(scale, "0")}`;
}

function ProductList({
  products,
  business,
  onEdit,
}: {
  products: Product[];
  business: Business;
  onEdit: (product: Product) => void;
}) {
  return (
    <div className="catalog-list">
      {products
        .filter((product) => product.active)
        .map((product) => (
          <article key={product.id}>
            <div>
              <strong>{product.name}</strong>
              <small>
                {product.sale_mode === "amount" ? "Venta por importe" : "Venta por cantidad"}
              </small>
            </div>
            <strong>
              {formatMinorUnits(
                BigInt(product.price_minor_units),
                business.currency,
                business.locale,
              )}
            </strong>
            <Button variant="outline" size="sm" onClick={() => onEdit(product)}>
              Editar
            </Button>
          </article>
        ))}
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

  function edit(product: Product | null) {
    setProductId(product?.id ?? null);
    setProductName(product?.name ?? "");
    setProductPrice(
      product
        ? priceInput(BigInt(product.price_minor_units), business.currency, business.locale)
        : "",
    );
    if (product) setSaleMode(product.sale_mode);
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
      const { error: saveError } = await client.rpc("save_business_product", {
        p_business_id: business.id,
        p_product_id: productId,
        p_name: productName.trim(),
        p_price_minor_units: minor.toString(),
        p_sale_mode: saleMode,
        p_active: true,
      });
      if (saveError) feedback.fail(saveError.message);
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

  return (
    <section id="business-catalog" className="business-card">
      <div className="business-section-title">
        <div>
          <p className="eyebrow">03 / CATÁLOGO COMPARTIDO</p>
          <h2>
            <PackagePlus aria-hidden="true" /> Productos y precios
          </h2>
        </div>
        <Badge variant="outline">No activa existencias</Badge>
      </div>
      <p className="small-note">
        Los precios se muestran antes de vender. Vender por importe no exige cantidad física ni
        control de stock.
      </p>
      <form className="product-form" onSubmit={(event) => void saveProduct(event)}>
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
        <div className="product-form-actions">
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
      <ProductList products={products} business={business} onEdit={edit} />
    </section>
  );
}
