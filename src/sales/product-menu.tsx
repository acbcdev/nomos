import { useState, type ReactNode } from "react";
import { Minus, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { lineTotal, moneyOf } from "./drafts";
import type { Product, SalesContext } from "./sales-model";
import type { ItemDraft } from "./sale-lines";

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("es");

const chip =
  "min-h-11 flex-none rounded-full border border-border px-3 text-[0.8125rem] whitespace-nowrap hover:bg-muted aria-pressed:border-foreground aria-pressed:bg-muted";

/** Search, categories and the catalog. Nothing reaches an account until it is confirmed. */
export function ProductMenu({
  products,
  draft,
  onDraft,
  ctx,
}: {
  products: Product[];
  draft: ItemDraft[];
  onDraft: (draft: ItemDraft[]) => void;
  ctx: SalesContext;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [asking, setAsking] = useState("");
  const [amount, setAmount] = useState("");
  const money = moneyOf(ctx);
  const wanted = plain(query.trim());
  const categories = [...new Set(products.flatMap((product) => product.category || []))].toSorted(
    (a, b) => a.localeCompare(b, "es"),
  );
  // What is typed is looked for everywhere, whatever category is open.
  const matches = products.filter((product) =>
    wanted ? plain(product.name).includes(wanted) : !category || product.category === category,
  );

  function step(product: Product, by: number) {
    const found = draft.find((line) => line.product.id === product.id);
    if (!found) return onDraft([...draft, { product, quantity: by, amount: "" }]);
    const quantity = found.quantity + by;
    onDraft(
      draft.flatMap((line) =>
        line !== found ? [line] : quantity > 0 ? [{ ...line, quantity }] : [],
      ),
    );
  }
  function add(product: Product) {
    if (product.sale_mode === "quantity") return step(product, 1);
    setAsking(product.id);
    setAmount("");
  }

  return (
    <>
      <label className="relative block flex-none">
        <Search
          size={16}
          className="absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          className="pl-9"
          placeholder="Buscar producto"
          aria-label="Buscar producto"
          enterKeyHint="done"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            // Type, Enter, type the next one.
            if (event.key !== "Enter" || !wanted || !matches[0]) return;
            event.preventDefault();
            add(matches[0]);
            setQuery("");
          }}
        />
      </label>
      {categories.length > 1 && !wanted && (
        <div
          role="group"
          aria-label="Categorías"
          className="flex flex-none gap-1.5 overflow-x-auto [scrollbar-width:none]"
        >
          {["", ...categories].map((name) => (
            <button
              key={name}
              type="button"
              className={chip}
              aria-pressed={category === name}
              onClick={() => setCategory(name)}
            >
              {name || "Todo"}
            </button>
          ))}
        </div>
      )}
      {matches.length ? (
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {matches.map((product) => {
            const byAmount = product.sale_mode === "amount";
            const mine = draft.filter((line) => line.product.id === product.id);
            const count = mine.reduce((total, line) => total + line.quantity, 0);
            const typed = { product, quantity: 1, amount };
            return (
              <li
                key={product.id}
                className={`flex flex-wrap items-center gap-2 border-t border-border py-1 ${count ? "bg-muted" : ""}`}
              >
                <button
                  type="button"
                  className="grid min-h-12 min-w-0 flex-1 content-center px-2 text-left"
                  onClick={() => add(product)}
                >
                  <span className="wrap-anywhere">{product.name}</span>
                  <small className="text-xs text-muted-foreground tabular-nums">
                    {byAmount
                      ? mine.map((line) => money(lineTotal(line, ctx) ?? BigInt(0))).join(" + ") ||
                        "Por importe"
                      : money(BigInt(product.price_minor_units))}
                  </small>
                </button>
                {count > 0 && (
                  <>
                    <Round
                      label={`Quitar uno de ${product.name}`}
                      onClick={() =>
                        byAmount
                          ? onDraft(draft.filter((line) => line !== mine.at(-1)))
                          : step(product, -1)
                      }
                    >
                      <Minus />
                    </Round>
                    <b className="min-w-[2ch] text-center tabular-nums" aria-live="polite">
                      {count}
                    </b>
                  </>
                )}
                <Round label={`Agregar ${product.name}`} onClick={() => add(product)}>
                  <Plus />
                </Round>
                {asking === product.id && (
                  <form
                    className="flex w-full gap-2 px-2 pb-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (lineTotal(typed, ctx) === null) return;
                      onDraft([...draft, typed]);
                      setAsking("");
                    }}
                  >
                    <Input
                      aria-label={`Importe de ${product.name}`}
                      inputMode="decimal"
                      autoFocus
                      value={amount}
                      onChange={(event) => setAmount(event.target.value)}
                    />
                    <Button
                      type="submit"
                      variant="outline"
                      disabled={lineTotal(typed, ctx) === null}
                    >
                      Poner
                    </Button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-[0.8125rem] text-muted-foreground">
          {wanted ? (
            `Nada con «${query.trim()}» en el catálogo.`
          ) : (
            <>
              Aún no hay productos.{" "}
              {ctx.can("products.write") && (
                <a
                  className="font-semibold text-foreground underline underline-offset-[3px]"
                  href="/configuracion#business-catalog"
                >
                  Crear el primero
                </a>
              )}
            </>
          )}
        </p>
      )}
    </>
  );
}

export function Round({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      size="icon"
      variant="outline"
      className="size-11 flex-none"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
