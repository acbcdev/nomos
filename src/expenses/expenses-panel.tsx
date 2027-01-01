import { Card, ItemCard } from "@/components/ui/card";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { State } from "@/business/page";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { LocalDeviceAuthorization } from "@/devices/local-authorization";
import type { ExpenseDraft } from "./storage";
import {
  EXPENSE_FILTERS,
  PAGE_SIZES,
  RECEIPT_ERROR,
  dayTotalsFor,
  errorText,
  formatExpenseMoney,
  groupExpensesByDay,
  isValidReceiptFile,
  narrowExpenses,
  pageNumbersFor,
  parseExpenseAmount,
  timeLabelFor,
  type ExpenseBusiness,
  type ExpenseEntry,
  type ExpenseFilter,
  type ExpenseInventoryLink,
  type InventoryMovementOption,
} from "./expense-views";

export type RunExpenseAction = (action: () => Promise<string>) => Promise<void>;

export function ExpensesStrip({
  pendingCount,
  online,
  working,
  onSyncAll,
}: {
  pendingCount: number;
  online: boolean;
  working: boolean;
  onSyncAll: () => void;
}) {
  if (online && pendingCount === 0) return null;
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
      {pendingCount > 0 ? (
        <State tone="warn">
          {pendingCount} {pendingCount === 1 ? "gasto" : "gastos"} por sincronizar
          {!online && " · sin conexión"}
        </State>
      ) : (
        <State>Sin conexión. Los gastos nuevos se guardan en este celular.</State>
      )}
      {pendingCount > 0 && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!online || working}
          onClick={onSyncAll}
        >
          {online ? "Sincronizar ahora" : "Sin conexión"}
        </Button>
      )}
    </div>
  );
}

export function ExpenseForm({
  business,
  authorization,
  actorId,
  permissions,
  cashRegisterId,
  cashExpectedMinor,
  online,
  working,
  run,
  storeDraft,
  syncDraft,
  children,
}: {
  business: ExpenseBusiness;
  authorization: LocalDeviceAuthorization;
  actorId: string;
  permissions: Record<string, boolean> | undefined;
  cashRegisterId: string | null;
  cashExpectedMinor: bigint | null;
  online: boolean;
  working: boolean;
  run: RunExpenseAction;
  storeDraft: (draft: ExpenseDraft) => Promise<void>;
  syncDraft: (draft: ExpenseDraft) => Promise<void>;
  children?: ReactNode;
}) {
  const [payFromCash, setPayFromCash] = useState(false);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileError, setFileError] = useState("");
  const receiptInput = useRef<HTMLInputElement>(null);
  const canCollectCash = Boolean(permissions?.["cash.collect"]);
  const canPayFromCash = Boolean(cashRegisterId && canCollectCash);
  const parsedAmount = parseExpenseAmount(amount, business);

  function handleFileChange(files: FileList | null) {
    const file = files?.[0] ?? null;
    if (file && !isValidReceiptFile(file)) {
      if (receiptInput.current) receiptInput.current.value = "";
      setFileName("");
      setFileError(RECEIPT_ERROR);
      return;
    }
    setFileName(file?.name ?? "");
    setFileError("");
  }

  function clearFile() {
    if (receiptInput.current) receiptInput.current.value = "";
    setFileName("");
    setFileError("");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const file = receiptInput.current?.files?.[0] ?? null;
    void run(async () => {
      if (file && !isValidReceiptFile(file)) throw new Error(RECEIPT_ERROR);
      if (
        authorization.status !== "authorized" ||
        authorization.expiresAt <= Date.now() ||
        !permissions?.["expenses.write"]
      )
        throw new Error("Este celular no tiene permiso vigente para registrar gastos.");
      const minor = parseExpenseAmount(amount, business);
      if (minor === null) throw new Error("Escribe un importe válido mayor que cero.");
      if (!description.trim()) throw new Error("Escribe el concepto del gasto.");
      if (payFromCash && !canPayFromCash)
        throw new Error("Caja cerrada o sin permiso para registrar la salida.");

      const draft: ExpenseDraft = {
        operationId: crypto.randomUUID(),
        businessId: business.id,
        deviceId: authorization.deviceId,
        actorId,
        amount: minor.toString(),
        description: description.trim(),
        recordedAt: new Date().toISOString(),
        receipt: file
          ? { name: file.name, type: file.type, size: file.size, data: await file.arrayBuffer() }
          : null,
        cashRegisterId: payFromCash ? cashRegisterId : null,
        cashOperationId: payFromCash ? crypto.randomUUID() : null,
        status: "pending",
      };
      await storeDraft(draft);
      setAmount("");
      setDescription("");
      setPayFromCash(false);
      clearFile();
      if (!online) return "Gasto guardado en este celular. Pendiente de sincronizar.";
      try {
        await syncDraft(draft);
      } catch (cause) {
        // The draft is already stored: report why it did not sync without inviting a second entry.
        throw new Error(
          `Gasto guardado en este celular, no lo registres de nuevo. Falló la sincronización: ${errorText(cause)}`,
          { cause },
        );
      }
      return payFromCash ? "Gasto registrado y salida de caja guardada." : "Gasto registrado.";
    });
  }

  return (
    <div>
      <h2 className="mb-4 font-serif text-[1.5rem] leading-tight font-normal tracking-[-0.02em]">
        Registrar gasto
      </h2>
      <form onSubmit={submit} className="grid gap-4">
        <FieldGroup className="grid gap-4">
          <Field>
            <FieldLabel htmlFor="expense-amount">Importe ({business.currency})</FieldLabel>
            <Input
              id="expense-amount"
              inputMode="decimal"
              autoComplete="off"
              className="tabular-nums"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="expense-description">Concepto</FieldLabel>
            <Input
              id="expense-description"
              autoComplete="off"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={500}
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="expense-receipt">Comprobante (opcional)</FieldLabel>
            <Input
              id="expense-receipt"
              type="file"
              accept="image/*,application/pdf"
              ref={receiptInput}
              onChange={(event) => handleFileChange(event.target.files)}
            />
            {fileName && (
              <div className="flex items-center justify-between gap-2 text-[0.8125rem] text-muted-foreground">
                <span className="min-w-0 truncate">{fileName}</span>
                <button
                  type="button"
                  className="shrink-0 font-semibold underline decoration-border underline-offset-[3px] hover:text-foreground"
                  onClick={clearFile}
                >
                  Quitar
                </button>
              </div>
            )}
            <p
              className={
                fileError
                  ? "text-[0.8125rem] font-medium text-warn"
                  : "text-[0.8125rem] text-muted-foreground"
              }
              data-error={fileError || undefined}
            >
              {fileError ||
                "JPG, PNG, WebP o PDF · máximo 5 MB. Queda en este celular hasta completar la carga."}
            </p>
          </Field>
          {canPayFromCash ? (
            <Field>
              <label className="flex min-h-10 cursor-pointer items-center gap-2 text-[0.875rem] font-medium">
                <input
                  type="checkbox"
                  className="size-4 accent-[var(--accent-ink)]"
                  checked={payFromCash}
                  onChange={(event) => setPayFromCash(event.target.checked)}
                />
                Pagado desde la caja abierta
              </label>
              <p className="text-[0.8125rem] text-muted-foreground">
                {payFromCash && parsedAmount !== null && cashExpectedMinor !== null
                  ? `Se registra también una salida de caja. Efectivo esperado: ${formatExpenseMoney(cashExpectedMinor, business)} → ${formatExpenseMoney(cashExpectedMinor - parsedAmount, business)}${online ? "" : " al sincronizar"}.`
                  : "Si el dinero salió del cajón, el gasto y una salida de caja se guardan juntos."}
              </p>
            </Field>
          ) : (
            <p className="text-[0.8125rem] text-muted-foreground">
              {canCollectCash
                ? "Caja cerrada: para pagar un gasto desde la caja, ábrela primero."
                : "Para pagar desde la caja necesitas el permiso «Cobrar en efectivo»."}
            </p>
          )}
          {!online && (
            <p className="text-[0.8125rem] text-muted-foreground">
              Sin conexión: queda «Por sincronizar» en este celular y no cambia nada más hasta
              enviarlo.
            </p>
          )}
          <Button type="submit" disabled={working} className="w-full">
            {working ? "Guardando…" : "Guardar gasto"}
          </Button>
        </FieldGroup>
      </form>
      {children}
    </div>
  );
}

function InlineLinkBlock({
  entry,
  business,
  inventoryPermission,
  unlinkedMovements,
  online,
  working,
  onLink,
}: {
  entry: ExpenseEntry;
  business: ExpenseBusiness;
  inventoryPermission: boolean;
  unlinkedMovements: InventoryMovementOption[];
  online: boolean;
  working: boolean;
  onLink: (expenseId: string, movementId: string) => void;
}) {
  if (entry.linkedPurchase) {
    return (
      <div className="mt-4 border-t border-border pt-4 text-[0.8125rem]">
        <p className="text-muted-foreground">Vinculado con Inventario</p>
        <p className="mt-1 font-medium">
          {entry.linkedPurchase.item_name} ·{" "}
          {entry.linkedPurchase.quantity_base ?? "cantidad desconocida"}
        </p>
        <p className="mt-1 text-muted-foreground">
          El vínculo no cuenta de nuevo el importe, las existencias ni la caja.
        </p>
      </div>
    );
  }
  if (!inventoryPermission) {
    return (
      <p className="mt-4 border-t border-border pt-4 text-[0.8125rem] text-muted-foreground">
        Para vincular con Inventario necesitas el permiso «Operar Inventario».
      </p>
    );
  }
  if (entry.pending) {
    return (
      <p className="mt-4 border-t border-border pt-4 text-[0.8125rem] text-muted-foreground">
        Podrás vincular este gasto con una entrada de Inventario cuando se sincronice.
      </p>
    );
  }

  const sorted = [...unlinkedMovements].sort((a, b) => {
    const aMatch = a.purchase_amount_minor_units === entry.amountMinor ? 1 : 0;
    const bMatch = b.purchase_amount_minor_units === entry.amountMinor ? 1 : 0;
    return bMatch - aMatch;
  });
  const hasSuggested = sorted.some((m) => m.purchase_amount_minor_units === entry.amountMinor);

  return (
    <div className="mt-4 border-t border-border pt-4">
      <details open={hasSuggested}>
        <summary className="cursor-pointer text-[0.8125rem] font-semibold">
          Vincular con una entrada de Inventario
        </summary>
        {sorted.length === 0 ? (
          <p className="mt-2 text-[0.8125rem] text-muted-foreground">
            No hay entradas de Inventario sin vincular.
          </p>
        ) : (
          <ul className="mt-2">
            {sorted.map((movement) => {
              const sameAmount = movement.purchase_amount_minor_units === entry.amountMinor;
              return (
                <li
                  key={movement.operation_id}
                  className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-2.5 text-[0.8125rem]"
                >
                  <span className="min-w-0">
                    <b className="block font-medium">
                      {movement.item_name} · {movement.quantity_base ?? "cantidad desconocida"}
                    </b>
                    <small className="block text-muted-foreground">
                      {movement.purchase_amount_minor_units
                        ? formatExpenseMoney(movement.purchase_amount_minor_units, business)
                        : "Sin valor"}{" "}
                      · {movement.operational_day}
                    </small>
                  </span>
                  <div className="flex items-center gap-2">
                    {sameAmount && <State tone="ok">Mismo valor</State>}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!online || working}
                      onClick={() => onLink(entry.id, movement.operation_id)}
                    >
                      {online ? "Vincular" : "Sin conexión"}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-2 text-[0.8125rem] text-muted-foreground">
          Vincula registros que ya existen; no vuelve a contar importes ni caja.
        </p>
      </details>
    </div>
  );
}

export function ExpenseDetail({
  entry,
  business,
  inventoryPermission,
  unlinkedMovements,
  online,
  working,
  onNewExpense,
  onOpenReceipt,
  onSyncEntry,
  onLink,
  children,
}: {
  entry: ExpenseEntry;
  business: ExpenseBusiness;
  inventoryPermission: boolean;
  unlinkedMovements: InventoryMovementOption[];
  online: boolean;
  working: boolean;
  onNewExpense: () => void;
  onOpenReceipt: (path: string) => void;
  onSyncEntry: (draft: ExpenseDraft) => void;
  onLink: (expenseId: string, movementId: string) => void;
  children?: ReactNode;
}) {
  return (
    <div>
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.8125rem] text-muted-foreground">Gasto</p>
          <h2 className="mt-0.5 font-serif text-[1.5rem] leading-tight font-normal tracking-[-0.02em] wrap-anywhere">
            {entry.concept}
          </h2>
          <p className="mt-1 text-[1.625rem] font-semibold tracking-[-0.02em] tabular-nums">
            {formatExpenseMoney(entry.amountMinor, business)}
          </p>
        </div>
        <button
          type="button"
          className="shrink-0 text-[0.8125rem] font-semibold text-muted-foreground underline decoration-border underline-offset-[3px] hover:text-foreground"
          onClick={onNewExpense}
        >
          Nuevo gasto
        </button>
      </header>
      <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-2 text-[0.8125rem]">
        <dt className="text-muted-foreground">Jornada</dt>
        <dd>{entry.operationalDay}</dd>
        <dt className="text-muted-foreground">Hora</dt>
        <dd className="tabular-nums">
          {timeLabelFor(entry.recordedAt, business.locale, business.time_zone) || "—"}
        </dd>
        <dt className="text-muted-foreground">Pago</dt>
        <dd>{entry.cash ? "Desde la caja abierta" : "Fuera de la caja"}</dd>
        <dt className="text-muted-foreground">Comprobante</dt>
        <dd className="flex flex-wrap items-center gap-2">
          {entry.hasReceipt ? (
            entry.pending ? (
              <span>{entry.receiptLabel} · Comprobante guardado localmente</span>
            ) : (
              <>
                <span>{entry.receiptLabel}</span>
                {entry.receiptPath && (
                  <button
                    type="button"
                    disabled={!online}
                    className="font-semibold underline decoration-border underline-offset-[3px] hover:text-foreground disabled:opacity-45"
                    onClick={() => onOpenReceipt(entry.receiptPath!)}
                  >
                    {online ? "Abrir comprobante" : "Sin conexión"}
                  </button>
                )}
              </>
            )
          ) : (
            "Sin comprobante"
          )}
        </dd>
        <dt className="text-muted-foreground">Estado</dt>
        <dd className="flex flex-wrap items-center gap-2">
          {entry.pending ? (
            <>
              <State tone="warn">Por sincronizar</State>
              {entry.draft && (
                <button
                  type="button"
                  disabled={!online || working}
                  className="font-semibold underline decoration-border underline-offset-[3px] hover:text-foreground disabled:opacity-45"
                  onClick={() => onSyncEntry(entry.draft!)}
                >
                  {online ? "Sincronizar" : "Sin conexión"}
                </button>
              )}
            </>
          ) : (
            <State tone="ok">Sincronizado</State>
          )}
        </dd>
      </dl>
      <InlineLinkBlock
        entry={entry}
        business={business}
        inventoryPermission={inventoryPermission}
        unlinkedMovements={unlinkedMovements}
        online={online}
        working={working}
        onLink={onLink}
      />
      {children}
    </div>
  );
}

export function ExpensesHistory({
  entries,
  business,
  selectedId,
  onSelect,
}: {
  entries: ExpenseEntry[];
  business: ExpenseBusiness;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ExpenseFilter>("all");
  const [pageSize, setPageSize] = useState<number>(20);
  const [page, setPage] = useState(0);

  const counts = {
    all: entries.length,
    pending: entries.filter((entry) => entry.pending).length,
    noreceipt: entries.filter((entry) => !entry.hasReceipt).length,
  };
  const filtered = narrowExpenses(entries, query, filter);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages - 1);
  const from = current * pageSize;
  const to = Math.min(filtered.length, from + pageSize);
  const visible = filtered.slice(from, to);
  const totals = dayTotalsFor(filtered);
  const groups = groupExpensesByDay(visible);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Input
          type="search"
          aria-label="Buscar gasto"
          placeholder="Buscar por concepto…"
          className="h-10 min-h-10! max-w-[18rem] flex-1 basis-48"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(0);
          }}
        />
        <div
          className="ml-auto inline-flex flex-wrap rounded-lg border border-border p-0.5"
          role="group"
          aria-label="Filtrar gastos"
        >
          {EXPENSE_FILTERS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-md px-2.5 text-[0.75rem] font-medium text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground"
              onClick={() => {
                setFilter(id);
                setPage(0);
              }}
            >
              {label}
              {id !== "all" && <span className="text-faint tabular-nums">{counts[id]}</span>}
            </button>
          ))}
        </div>
      </div>

      <h2 className="mb-4 font-serif text-[1.375rem] leading-tight font-normal tracking-[-0.01em]">
        Historial sincronizado
      </h2>

      {visible.length === 0 ? (
        <p className="border-t border-border py-4 text-[0.8125rem] text-muted-foreground">
          {entries.length === 0 ? "Aún no hay gastos registrados." : "Ningún gasto coincide."}
        </p>
      ) : (
        <div className="grid gap-6">
          {groups.map(({ day, items }) => (
            <section key={day} aria-label={day}>
              <h3 className="sticky top-14 z-1 mb-1.5 flex items-baseline gap-2.5 bg-background/95 py-1 font-serif text-[1.125rem] font-normal backdrop-blur-xs">
                {day}
                <span className="font-sans text-[0.8125rem] text-faint tabular-nums">
                  {items.length}
                  {(totals[day] ?? 0) > items.length ? ` de ${totals[day]}` : ""}
                </span>
              </h3>
              <ul>
                {items.map((entry) => {
                  const detailParts = [
                    entry.cash && "Caja",
                    entry.pending && entry.hasReceipt
                      ? "Comprobante guardado localmente"
                      : entry.hasReceipt
                        ? "Con comprobante"
                        : "Sin comprobante",
                    entry.linkedPurchase && "Vinculado",
                  ].filter(Boolean);
                  const active = selectedId === entry.id;
                  return (
                    <li key={entry.id} className="mb-0.5">
                      <button
                        type="button"
                        aria-pressed={active}
                        className={`-mx-3 grid min-h-14 w-[calc(100%+1.5rem)] grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-muted/55 min-[600px]:grid-cols-[3.25rem_minmax(0,1fr)_auto_6.5rem] ${
                          active ? "bg-muted shadow-[inset_3px_0_0_var(--accent-ink)]" : ""
                        }`}
                        onClick={() => onSelect(entry.id)}
                      >
                        <time className="text-[0.8125rem] text-faint tabular-nums">
                          {timeLabelFor(entry.recordedAt, business.locale, business.time_zone) ||
                            "—"}
                        </time>
                        <span className="min-w-0 wrap-anywhere">
                          <b className="block font-medium text-foreground">{entry.concept}</b>
                          <small className="block text-[0.8125rem] text-muted-foreground">
                            {detailParts.join(" · ")}
                          </small>
                        </span>
                        <span className="col-start-2 min-[600px]:col-start-auto">
                          {entry.pending && <State tone="warn">Por sincronizar</State>}
                        </span>
                        <span className="col-start-3 row-start-1 text-right font-semibold whitespace-nowrap tabular-nums min-[600px]:col-start-auto min-[600px]:row-auto">
                          {formatExpenseMoney(entry.amountMinor, business)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {filtered.length > PAGE_SIZES[0] && (
        <nav
          className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4 sm:grid sm:grid-cols-[1fr_auto_1fr]"
          aria-label="Páginas del historial"
        >
          <span className="text-[0.8125rem] text-muted-foreground tabular-nums" role="status">
            {from + 1}–{to} de {filtered.length} gastos
          </span>
          <div className="flex items-center justify-center gap-1">
            <button
              type="button"
              aria-label="Más recientes"
              disabled={current === 0}
              className="grid size-9 place-items-center rounded-md text-muted-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-35"
              onClick={() => {
                setPage(current - 1);
                if (!navigator.userAgent.includes("jsdom"))
                  window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <ol className="flex items-center gap-1">
              {pageNumbersFor(current, pages).map((item, idx) => (
                <li key={`${item}-${idx}`}>
                  {item === "…" ? (
                    <span className="grid h-9 w-6 place-items-center text-faint" aria-hidden="true">
                      …
                    </span>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Página ${item + 1}`}
                      aria-current={item === current ? "page" : undefined}
                      className="grid h-9 min-w-9 place-items-center rounded-md px-1.5 text-[0.8125rem] font-medium tabular-nums text-muted-foreground hover:bg-muted/60 aria-[current=page]:bg-muted aria-[current=page]:font-semibold aria-[current=page]:text-foreground aria-[current=page]:shadow-[inset_0_0_0_1px_var(--border)]"
                      onClick={() => {
                        setPage(item);
                        if (!navigator.userAgent.includes("jsdom"))
                          window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      {item + 1}
                    </button>
                  )}
                </li>
              ))}
            </ol>
            <button
              type="button"
              aria-label="Más antiguos"
              disabled={current >= pages - 1}
              className="grid size-9 place-items-center rounded-md text-muted-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-35"
              onClick={() => setPage(current + 1)}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
          <label className="inline-flex items-center gap-2 text-[0.8125rem] text-muted-foreground">
            <span>Mostrar</span>
            <select
              className="h-9 rounded-md border border-border bg-card px-2 text-[0.8125rem] text-foreground"
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setPage(0);
              }}
            >
              {PAGE_SIZES.map((n) => (
                <option key={n} value={n}>
                  {n} gastos
                </option>
              ))}
            </select>
          </label>
        </nav>
      )}
    </div>
  );
}

export function InventoryLinker({
  business,
  rows,
  movements,
  links,
  working,
  onLink,
}: {
  business: ExpenseBusiness;
  rows: Array<{ operation_id: string; description: string; amount_minor_units: string }>;
  movements: InventoryMovementOption[];
  links: ExpenseInventoryLink[];
  working: boolean;
  onLink: (expenseId: string, movementId: string) => void;
}) {
  const [expenseToLink, setExpenseToLink] = useState("");
  const [movementToLink, setMovementToLink] = useState("");

  function submitLink() {
    if (!expenseToLink || !movementToLink) return;
    onLink(expenseToLink, movementToLink);
    setExpenseToLink("");
    setMovementToLink("");
  }

  return (
    <Card>
      <h2>Vincular compra y gasto</h2>
      <p>
        Los vínculos conectan registros existentes y no vuelven a contabilizar importes ni caja.
      </p>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="expense-link-inventory">Entrada de Inventario</FieldLabel>
          <select
            id="expense-link-inventory"
            value={movementToLink}
            onChange={(event) => setMovementToLink(event.target.value)}
          >
            <option value="">Selecciona una entrada sin vínculo</option>
            {movements
              .filter(
                (movement) =>
                  !links.some((item) => item.inventory_operation_id === movement.operation_id),
              )
              .map((movement) => (
                <option key={movement.operation_id} value={movement.operation_id}>
                  {movement.item_name} · {movement.quantity_base ?? "cantidad desconocida"} ·{" "}
                  {movement.operational_day}
                </option>
              ))}
          </select>
        </Field>
        <Field>
          <FieldLabel htmlFor="expense-link-record">Gasto</FieldLabel>
          <select
            id="expense-link-record"
            value={expenseToLink}
            onChange={(event) => setExpenseToLink(event.target.value)}
          >
            <option value="">Selecciona un gasto sin vínculo</option>
            {rows
              .filter(
                (row) => !links.some((item) => item.expense_operation_id === row.operation_id),
              )
              .map((row) => (
                <option key={row.operation_id} value={row.operation_id}>
                  {row.description} · {formatExpenseMoney(row.amount_minor_units, business)}
                </option>
              ))}
          </select>
        </Field>
        <Button
          type="button"
          disabled={working || !expenseToLink || !movementToLink}
          onClick={submitLink}
        >
          Vincular registros
        </Button>
      </FieldGroup>
      {links.map((item) => (
        <ItemCard key={item.expense_operation_id}>
          <strong>
            {item.expense_description} ↔ {item.item_name}
          </strong>
          <p>
            {formatExpenseMoney(item.amount_minor_units, business)} ·{" "}
            {item.quantity_base ?? "cantidad desconocida"}
          </p>
        </ItemCard>
      ))}
    </Card>
  );
}
