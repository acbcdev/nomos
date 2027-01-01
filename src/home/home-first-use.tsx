import { useState, type FormEvent, type ReactNode } from "react";
import { Plus, X } from "lucide-react";
import type { Json } from "@/backend/database-types";
import type { BackendClient } from "@/business/business-types";
import {
  currencyScale,
  decimalSeparator,
  formatMinorUnits,
  parseMinorUnits,
} from "@/business/money";
import { Lede, Section, State } from "@/business/page";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { PaymentSettings } from "@/sales/payment-methods";
import { HomeDirectSale, type DirectSaleCollect } from "./home-direct-sale";
import type { HomeBusiness, HomeProduct } from "./read-home";

type Step = "productos" | "caja" | "mesas";
/** Runs one write and reports whether it was saved. */
type Save = (write: () => PromiseLike<{ error: { message: string } | null }>) => Promise<boolean>;

const muted = "text-[0.8125rem] text-muted-foreground wrap-anywhere";
const openingSuggestions = [50_000, 100_000, 200_000];
const noTablesKey = (businessId: string) => `nomos-no-tables:${businessId}`;

/** Inicio of a business that has not charged anything yet: what is missing and where to fill it in. */
export function HomeFirstUse({
  client,
  business,
  products,
  cashOpen,
  tableCount,
  actorId,
  deviceId,
  online,
  onRefresh,
  onCollect,
  payment,
}: {
  client: BackendClient;
  business: HomeBusiness;
  products: HomeProduct[];
  cashOpen: boolean;
  /** Null while the business has no Mesas module or its tables are unknown. */
  tableCount: number | null;
  actorId: string | null;
  deviceId: string;
  online: boolean;
  onRefresh: () => void;
  onCollect?: DirectSaleCollect;
  payment?: PaymentSettings;
}) {
  const [open, setOpen] = useState<Step | "venta">("productos");
  const [noTables, setNoTables] = useState(
    () => localStorage.getItem(noTablesKey(business.id)) === "1",
  );
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const currency = business.currency ?? "COP";
  const money = (value: bigint) => formatMinorUnits(value, currency, business.locale);
  const ready = products.length > 0 && cashOpen;
  const blocked = !online || working;

  const save: Save = async (write) => {
    setWorking(true);
    setError("");
    try {
      const result = await write();
      if (result.error) {
        setError(result.error.message);
        return false;
      }
      onRefresh();
      return true;
    } catch {
      setError("No se pudo guardar. Revisa la conexión.");
      return false;
    } finally {
      setWorking(false);
    }
  };

  function pick(step: Step | "venta") {
    setError("");
    setOpen(step);
  }

  const steps: { id: Step; name: string; detail: string; done: boolean; required: boolean }[] = [
    {
      id: "productos",
      name: "Lo que vendes",
      detail: products.length ? `${products.length} en el catálogo` : "Aún sin productos",
      done: products.length > 0,
      required: true,
    },
    {
      id: "caja",
      name: "Caja",
      detail: cashOpen ? "Abierta" : "Cerrada",
      done: cashOpen,
      required: true,
    },
    {
      id: "mesas",
      name: "Mesas",
      detail: tableCount ? `${tableCount} mesas` : noTables ? "Sin mesas" : "Sin crear",
      done: Boolean(tableCount) || noTables,
      required: false,
    },
  ];
  const missing = [!products.length && "lo que vendes", !cashOpen && "abrir la caja"].filter(
    Boolean,
  );

  return (
    <>
      <div className="-mt-9 mb-12">
        <Lede>
          {ready ? (
            <>
              Ya puedes hacer <b>tu primera venta</b>.
            </>
          ) : (
            <>
              Para tu primera venta falta <b>{missing.join(" y ")}</b>.
            </>
          )}
        </Lede>
      </div>
      <div className="grid gap-x-12 gap-y-10 min-[1024px]:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          <Section
            id="home-start"
            title="Para empezar"
            action={
              <Button type="button" disabled={!ready || !onCollect} onClick={() => pick("venta")}>
                <Plus aria-hidden="true" /> Venta directa
              </Button>
            }
          >
            <ul aria-labelledby="home-start">
              {steps.map((step) => (
                <li key={step.id} className="border-t border-border">
                  <button
                    type="button"
                    aria-pressed={open === step.id}
                    onClick={() => pick(step.id)}
                    className="flex min-h-14 w-full items-center justify-between gap-3 rounded-md px-2 py-2.5 text-left transition-colors hover:bg-muted aria-pressed:bg-muted"
                  >
                    <span className="min-w-0">
                      <b className="block font-semibold">{step.name}</b>
                      <small className={muted}>{step.detail}</small>
                    </span>
                    {step.done ? (
                      <State tone="ok">Listo</State>
                    ) : step.required ? (
                      <State tone="warn">Falta</State>
                    ) : (
                      <span className="text-[0.8125rem] text-faint">Opcional</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </Section>
          <Later />
        </div>

        <aside className="min-w-0 content-start min-[1024px]:col-start-2">
          {open === "venta" && ready && onCollect ? (
            <HomeDirectSale
              business={business}
              products={products}
              online={online}
              onClose={() => pick("productos")}
              onCollect={onCollect}
              payment={payment}
            />
          ) : open === "caja" ? (
            <Card eyebrow="Necesario para vender" title="Caja">
              {cashOpen ? (
                <p className={muted}>La caja está abierta.</p>
              ) : actorId ? (
                <OpenCash
                  business={business}
                  blocked={blocked}
                  onOpen={(amount) =>
                    save(() =>
                      client.rpc("open_business_cash", {
                        p_operation_id: crypto.randomUUID(),
                        p_business_id: business.id,
                        p_device_id: deviceId,
                        p_actor_id: actorId,
                        p_opening_amount: amount,
                        p_participating_device_ids: [deviceId],
                      }),
                    )
                  }
                />
              ) : (
                <>
                  <p className={muted}>
                    Antes de abrir la caja, este dispositivo debe quedar listo.
                  </p>
                  <a
                    className="mt-3 inline-flex min-h-11 items-center text-[0.8125rem] font-semibold underline underline-offset-[3px]"
                    href="/configuracion#dispositivos"
                  >
                    Preparar este dispositivo
                  </a>
                </>
              )}
            </Card>
          ) : open === "mesas" ? (
            <Card eyebrow="Opcional" title="Mesas">
              {tableCount ? (
                <p className={muted}>
                  Hay {tableCount} mesas. Su lugar se acomoda en Configuración.
                </p>
              ) : (
                <TablesForm
                  blocked={blocked}
                  onNone={() => {
                    localStorage.setItem(noTablesKey(business.id), "1");
                    setNoTables(true);
                    pick(products.length ? "caja" : "productos");
                  }}
                  onCreate={(count) => save(() => createTables(client, business, deviceId, count))}
                />
              )}
            </Card>
          ) : (
            <Card eyebrow="Necesario para vender" title="Lo que vendes">
              <Catalog
                products={products}
                money={money}
                blocked={blocked}
                onRemove={(product) => save(() => saveProduct(client, business.id, product, false))}
              />
              <AddProduct
                business={business}
                products={products}
                blocked={blocked}
                onAdd={(product) =>
                  save(() => saveProduct(client, business.id, { ...product, id: null }, true))
                }
              />
            </Card>
          )}
          {!online && <p className={`${muted} mt-3`}>Guardar necesita conexión.</p>}
          {error && (
            <p role="alert" className="mt-3 text-[0.8125rem] text-destructive">
              {error}
            </p>
          )}
        </aside>
      </div>
    </>
  );
}

function saveProduct(
  client: BackendClient,
  businessId: string,
  product: {
    id: string | null;
    name: string;
    price_minor_units: string | number;
    sale_mode: string;
  },
  active: boolean,
) {
  return client.rpc("save_business_product", {
    p_business_id: businessId,
    p_product_id: product.id,
    p_name: product.name,
    p_price_minor_units: String(product.price_minor_units),
    p_sale_mode: product.sale_mode,
    p_active: active,
  } as never);
}

// A new business only has Pedidos, so creating tables also turns Mesas on.
async function createTables(
  client: BackendClient,
  business: HomeBusiness,
  deviceId: string,
  count: number,
) {
  if (!business.enabled_modules.includes("mesas")) {
    const current = await client.from("test_businesses").select("*").eq("id", business.id).single();
    if (current.error) return current;
    const settings = current.data;
    // With no charge yet nothing is pending, so this device confirms its copy and does not block the change.
    const ids = { p_business_id: business.id, p_device_id: deviceId };
    const copy = await client.rpc("get_business_device_snapshot", ids);
    const confirmed = copy.data as { revision: number; snapshot: Json } | null;
    if (confirmed?.snapshot)
      await client.rpc("acknowledge_business_device_sync", {
        ...ids,
        p_revision: confirmed.revision,
        p_snapshot: confirmed.snapshot,
      });
    const enabled = await client.rpc("update_business_configuration", {
      p_business_id: business.id,
      p_name: settings.name,
      p_accent: settings.accent,
      p_currency: settings.currency,
      p_locale: settings.locale,
      p_time_zone: settings.time_zone,
      p_day_start: settings.operational_day_start,
      p_enabled_modules: [...settings.enabled_modules, "mesas"],
      p_margin_hours: settings.offline_margin_hours,
      p_hard_limit_hours: settings.offline_hard_limit_hours,
      p_cash_mode: settings.cash_entry_mode,
      p_counter_timing: settings.counter_payment_timing,
      p_takeout_timing: settings.takeout_payment_timing,
      p_refund_mode: settings.refund_mode,
      p_counter_service_tracking: settings.counter_service_tracking,
      p_takeout_service_tracking: settings.takeout_service_tracking,
    });
    if (enabled.error) return enabled;
  }
  for (let index = 1; index <= count; index++) {
    const created = await client.rpc("create_business_table", {
      p_business_id: business.id,
      p_name: `Mesa ${String(index).padStart(2, "0")}`,
    });
    if (created.error) return created;
  }
  return { error: null };
}

function Card({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="rounded-lg border border-border bg-card p-5">
      <p className="text-[0.8125rem] text-muted-foreground">{eyebrow}</p>
      <h3 className="mb-4 font-serif text-[1.5rem] leading-tight font-normal tracking-[-0.01em]">
        {title}
      </h3>
      {children}
    </section>
  );
}

function Catalog({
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

function AddProduct({
  business,
  products,
  blocked,
  onAdd,
}: {
  business: HomeBusiness;
  products: HomeProduct[];
  blocked: boolean;
  onAdd: (product: {
    name: string;
    price_minor_units: string;
    sale_mode: string;
  }) => Promise<boolean>;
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
          currencyScale(business.currency ?? "COP", business.locale),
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

function OpenCash({
  business,
  blocked,
  onOpen,
}: {
  business: HomeBusiness;
  blocked: boolean;
  onOpen: (minorUnits: string) => void;
}) {
  const [raw, setRaw] = useState("");
  const [error, setError] = useState("");
  const currency = business.currency ?? "COP";

  function submit(event: FormEvent) {
    event.preventDefault();
    const minor = parseMinorUnits(
      raw || "0",
      currencyScale(currency, business.locale),
      decimalSeparator(business.locale),
    );
    setError(minor === null || minor < 0n ? "Escribe un fondo inicial válido." : "");
    if (minor !== null && minor >= 0n) onOpen(minor.toString());
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-3">
      <Field>
        <FieldLabel htmlFor="start-opening">Efectivo con el que empieza</FieldLabel>
        <Input
          id="start-opening"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          value={raw}
          onChange={(event) => setRaw(event.target.value)}
        />
      </Field>
      {currency === "COP" && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Montos comunes">
          {openingSuggestions.map((value) => (
            <Button
              key={value}
              type="button"
              variant="outline"
              aria-pressed={raw === String(value)}
              onClick={() => setRaw(String(value))}
            >
              {formatMinorUnits(BigInt(value), currency, business.locale)}
            </Button>
          ))}
        </div>
      )}
      {error && (
        <p role="alert" className="text-[0.8125rem] text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={blocked}>
        {raw ? "Abrir caja" : "Abrir caja sin efectivo"}
      </Button>
    </form>
  );
}

function TablesForm({
  blocked,
  onNone,
  onCreate,
}: {
  blocked: boolean;
  onNone: () => void;
  onCreate: (count: number) => void;
}) {
  const [count, setCount] = useState(6);
  return (
    <div className="grid gap-3">
      <Field>
        <FieldLabel htmlFor="start-tables">Cuántas mesas</FieldLabel>
        <Input
          id="start-tables"
          type="number"
          min={1}
          max={40}
          value={count}
          onChange={(event) =>
            setCount(Math.min(40, Math.max(1, Math.trunc(Number(event.target.value)) || 1)))
          }
        />
      </Field>
      <p className={muted}>El lugar de cada una se acomoda después en Configuración.</p>
      <Button type="button" disabled={blocked} onClick={() => onCreate(count)}>
        Crear {count} mesas
      </Button>
      <Button type="button" variant="outline" onClick={onNone}>
        No atiendo en mesas
      </Button>
    </div>
  );
}

// What can wait until after the first sale.
function Later() {
  const rows = [
    ["Equipo", "Invita a quien trabaja contigo"],
    ["Cobros", "Cómo y cuándo se cobra"],
    ["Módulos", "Enciende Inventario, Gastos o Notas cuando los necesites"],
  ];
  return (
    <Section id="home-later" title="Cuando quieras" count="En Configuración" className="mt-12">
      <ul>
        {rows.map(([name, text]) => (
          <li key={name} className="border-t border-border">
            <a
              href="/configuracion"
              className="grid min-h-11 grid-cols-[6rem_minmax(0,1fr)] items-baseline gap-3 rounded-md px-2 py-2.5 hover:bg-muted"
            >
              <b className="font-semibold">{name}</b>
              <span className={muted}>{text}</span>
            </a>
          </li>
        ))}
      </ul>
    </Section>
  );
}
