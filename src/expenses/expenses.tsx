import { useRef, useState } from "react";
import { BusinessFrame } from "@/business/business-frame";
import { ModuleAccessNotice, type ModuleAccessCause } from "@/business/module-access";
import { Lede, PageHead, PageLoading } from "@/business/page";
import { Button } from "@/components/ui/button";
import { client } from "@/sync/use-business";
import { ExpenseDetail } from "./expense-detail";
import { ExpenseForm } from "./expense-form";
import type { RejectedExpense } from "./expense-views";
import { ExpensesHistory } from "./expenses-history";
import { useExpenses } from "./use-expenses";

export function Expenses() {
  const expenses = useExpenses();
  const { business, me, can, view, cash, online, error } = expenses;
  const [selectedId, setSelectedId] = useState("");
  const side = useRef<HTMLElement>(null);

  if (!client)
    return (
      <main className="mx-auto w-full max-w-[76rem] px-[clamp(20px,4vw,40px)] pt-6 pb-14">
        <PageHead eyebrow="Gestión" title="Gastos">
          <Lede>Configura el backend local para continuar.</Lede>
        </PageHead>
      </main>
    );

  const modules = business?.enabled_modules ?? [];
  const blocked: ModuleAccessCause | null = !business
    ? { kind: "no-session", detail: "Entra con tu correo o tu PIN para registrar gastos." }
    : !modules.includes("gastos")
      ? { kind: "module-disabled", moduleName: "Gastos" }
      : !can("expenses.write")
        ? {
            kind: "no-permission",
            moduleName: "Gastos",
            permissionLabel: "Operar Gastos",
            operator: me?.name ?? me?.email,
          }
        : null;
  const canPayFromCash = can("payments.write");
  const canLink = modules.includes("inventario") && can("inventory.write");
  const selected = view?.expenses.find(({ id }) => id === selectedId);

  function select(id: string) {
    const next = id === selectedId ? "" : id;
    setSelectedId(next);
    // On a phone the detail is above the history.
    if (next && !window.matchMedia("(min-width: 900px)").matches)
      requestAnimationFrame(() => side.current?.scrollIntoView({ block: "start" }));
  }

  return (
    <BusinessFrame
      business={business}
      permissions={Object.fromEntries(me?.permissions.map((id) => [id, true]) ?? [])}
      active="gastos"
      operator={me?.name ?? me?.email}
      pending={
        business
          ? {
              count: expenses.pendingCount,
              scope: "negocio",
              syncing: expenses.syncing,
              onSync: expenses.sync,
            }
          : undefined
      }
    >
      <main
        id="business-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-[76rem] px-[clamp(20px,4vw,40px)] pt-4 pb-16 outline-none"
      >
        <h1 className="mb-5 font-serif text-[2.375rem] leading-[1.05] font-normal tracking-[-0.02em]">
          Gastos
        </h1>
        {error && (
          <p role="alert" className="mb-4 text-[0.8125rem] text-destructive">
            {error}
          </p>
        )}
        {expenses.loading ? (
          <PageLoading label="Cargando gastos…" />
        ) : blocked || !business || !view ? (
          // When reading failed, why is in the error: nothing is known about the access.
          blocked && (business || !error) && <ModuleAccessNotice cause={blocked} />
        ) : (
          <div className="grid items-start gap-x-12 gap-y-8 min-[900px]:grid-cols-[minmax(0,1fr)_24rem]">
            <div className="min-w-0">
              <Rejected
                rejected={view.rejected}
                busy={!online || expenses.syncing}
                onRetry={expenses.sync}
                onDiscard={expenses.discard}
              />
              <ExpensesHistory
                entries={view.expenses}
                business={business}
                selectedId={selected?.id ?? null}
                onSelect={select}
              />
            </div>
            <aside
              ref={side}
              aria-label={selected ? `Gasto: ${selected.concept}` : "Registrar gasto"}
              className="order-first min-w-0 scroll-mt-20 rounded-lg border border-border bg-card p-5 min-[900px]:sticky min-[900px]:top-[4.5rem] min-[900px]:order-last"
            >
              {selected && (
                <ExpenseDetail
                  key={selected.id}
                  entry={selected}
                  business={business}
                  options={canLink ? view.unlinkedEntries : null}
                  online={online}
                  onClose={() => setSelectedId("")}
                  onOpenReceipt={expenses.openReceipt}
                  onLink={expenses.link}
                />
              )}
              {/* It stays mounted: looking at an expense does not lose a half-written one. */}
              <div hidden={Boolean(selected)}>
                <ExpenseForm
                  business={business}
                  concepts={view.concepts}
                  cash={canPayFromCash ? cash : null}
                  canPayFromCash={canPayFromCash}
                  save={expenses.save}
                />
              </div>
            </aside>
          </div>
        )}
      </main>
    </BusinessFrame>
  );
}

/** What the server did not accept: it stays here until someone decides. */
function Rejected({
  rejected,
  busy,
  onRetry,
  onDiscard,
}: {
  rejected: RejectedExpense[];
  busy: boolean;
  onRetry: () => void;
  onDiscard: (id: string) => void;
}) {
  if (!rejected.length) return null;
  return (
    <section
      aria-label="Por resolver"
      className="mb-6 rounded-lg border border-border bg-card px-4 py-3"
    >
      <h2 className="font-serif text-[1.25rem] font-normal">Por resolver</h2>
      <ul>
        {rejected.map(({ id, concept, reason }) => (
          <li
            key={id}
            className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-2 first:border-0"
          >
            <p className="min-w-0 text-[0.875rem]">
              <b className="block font-medium wrap-anywhere">{concept}</b>
              <small className="text-[0.8125rem] text-muted-foreground">
                No se guardó en el negocio: {reason}
              </small>
            </p>
            <div className="flex gap-2">
              <Button variant="outline" disabled={busy} onClick={onRetry}>
                Reintentar
              </Button>
              <Button variant="ghost" onClick={() => onDiscard(id)}>
                Descartar
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
