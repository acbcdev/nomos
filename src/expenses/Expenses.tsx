import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { createBackendClient, getSessionOrCreateAnonymous } from "@/backend/client";
import {
  formatMinorUnits,
  parseMinorUnits,
  currencyScale,
  decimalSeparator,
} from "@/business/money";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { BusinessFrame } from "@/business/BusinessFrame";
import { Lede, PageHead } from "@/business/page";
import { getLocalActiveUser, readLocalAuthorizations } from "@/devices/local-auth";
import type { LocalDeviceAuthorization } from "@/devices/local-auth";
import { expenseStorage, type ExpenseDraft } from "./storage";
import "../business/business.css";
import { attempt } from "@/lib/utils";
import { useOnline } from "@/lib/use-online";

// React Compiler cannot lower BigInt literals inside components.
const ZERO = 0n;

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client = url && key ? createBackendClient(url, key) : null;
type Business = {
  id: string;
  name: string;
  currency: string;
  locale: string;
  enabled_modules: string[];
};
type Expense = {
  operation_id: string;
  amount_minor_units: string;
  description: string;
  receipt_path: string | null;
  recorded_at: string;
  operational_day: string;
  created_by: string;
};
type InventoryMovement = {
  operation_id: string;
  item_name: string;
  quantity_base: number | null;
  operational_day: string;
};
type ExpenseInventoryLink = {
  expense_operation_id: string;
  expense_description: string;
  amount_minor_units: string;
  inventory_operation_id: string;
  item_name: string;
  quantity_base: number | null;
  linked_at: string;
};

function deviceId() {
  let id = localStorage.getItem("nomos-sync-device-id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("nomos-sync-device-id", id);
  }
  return id;
}
function errorText(error: unknown) {
  return error instanceof Error ? error.message : "No se pudo completar la operación.";
}

type Run = (action: () => Promise<string>) => Promise<void>;
type Permissions = Record<string, boolean> | undefined;

function ExpenseForm({
  business,
  authorization,
  actorId,
  person,
  cashRegisterId,
  online,
  working,
  run,
  storeDraft,
  syncDraft,
  children,
}: {
  business: Business;
  authorization: LocalDeviceAuthorization;
  actorId: string;
  person: Permissions;
  cashRegisterId: string | null;
  online: boolean;
  working: boolean;
  run: Run;
  storeDraft: (draft: ExpenseDraft) => Promise<void>;
  syncDraft: (draft: ExpenseDraft) => Promise<void>;
  children: ReactNode;
}) {
  const [payFromCash, setPayFromCash] = useState(false);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const receiptInput = useRef<HTMLInputElement>(null);
  const canPayFromCash = Boolean(cashRegisterId && person?.["cash.collect"]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const file = receiptInput.current?.files?.[0] ?? null;
    void run(async () => {
      if (
        file &&
        (file.size > 5 * 1024 * 1024 ||
          !["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(file.type))
      )
        throw new Error(
          "El comprobante debe ser una imagen JPG, PNG o WebP, o un PDF de hasta 5 MB.",
        );
      if (
        authorization.status !== "authorized" ||
        authorization.expiresAt <= Date.now() ||
        !person?.["expenses.write"]
      )
        throw new Error("Este celular no tiene permiso vigente para registrar gastos.");
      const separator = decimalSeparator(business.locale);
      const minor = parseMinorUnits(
        amount,
        currencyScale(business.currency, business.locale),
        separator,
      );
      if (minor === null || minor <= ZERO)
        throw new Error("Escribe un importe válido mayor que cero.");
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
      if (receiptInput.current) receiptInput.current.value = "";
      if (!online) return "Gasto guardado en este celular. Pendiente de sincronizar.";
      await syncDraft(draft);
      return "Gasto registrado.";
    });
  }

  return (
    <section className="business-card">
      <div className="business-section-title">
        <h2>Registrar gasto</h2>
        <Badge variant="outline">{online ? "Conectado" : "Sin conexión"}</Badge>
      </div>
      <form onSubmit={submit}>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="expense-amount">Importe ({business.currency})</FieldLabel>
            <Input
              id="expense-amount"
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="expense-description">Concepto</FieldLabel>
            <Input
              id="expense-description"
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
            />
            <p className="small-note">
              Máximo 5 MB. El archivo queda en este celular hasta completar la carga.
            </p>
          </Field>
          {canPayFromCash && (
            <Field>
              <label>
                <input
                  type="checkbox"
                  checked={payFromCash}
                  onChange={(event) => setPayFromCash(event.target.checked)}
                />{" "}
                Pagado desde la caja abierta
              </label>
              <p className="small-note">
                Al guardar, el gasto y una salida de caja se registran juntos.
              </p>
            </Field>
          )}
          <Button type="submit" disabled={working}>
            {working ? "Guardando…" : "Guardar gasto"}
          </Button>
        </FieldGroup>
      </form>
      {children}
    </section>
  );
}

function PendingExpenses({
  business,
  pending,
  disabled,
  onSync,
}: {
  business: Business;
  pending: ExpenseDraft[];
  disabled: boolean;
  onSync: () => void;
}) {
  return (
    <section className="business-card">
      <h2>Gastos pendientes</h2>
      {pending.map((draft) => (
        <article className="member-card" key={draft.operationId}>
          <strong>{draft.description}</strong>
          <p>
            {formatMinorUnits(BigInt(draft.amount), business.currency, business.locale)} ·{" "}
            {draft.receipt ? "Comprobante guardado localmente" : "Sin comprobante"} · Pendiente de
            sincronizar
          </p>
        </article>
      ))}
      <Button type="button" disabled={disabled} onClick={onSync}>
        Sincronizar ahora
      </Button>
    </section>
  );
}

function ExpenseHistory({
  business,
  rows,
  onError,
}: {
  business: Business;
  rows: Expense[];
  onError: (message: string) => void;
}) {
  async function openReceipt(path: string) {
    const result = await client!.storage.from("business-files").createSignedUrl(path, 60);
    if (result.error) onError(errorText(result.error));
    else window.open(result.data.signedUrl, "_blank", "noopener");
  }
  return (
    <section className="business-card">
      <h2>Historial sincronizado</h2>
      {rows.length === 0 ? (
        <p>Aún no hay gastos registrados.</p>
      ) : (
        rows.map((row) => (
          <article className="member-card" key={row.operation_id}>
            <strong>{row.description}</strong>
            <p>
              {formatMinorUnits(BigInt(row.amount_minor_units), business.currency, business.locale)}{" "}
              · Jornada {row.operational_day} ·{" "}
              {new Date(row.recorded_at).toLocaleString(business.locale)}
            </p>
            {row.receipt_path && (
              <button type="button" onClick={() => void openReceipt(row.receipt_path!)}>
                Abrir comprobante
              </button>
            )}
          </article>
        ))
      )}
    </section>
  );
}

function InventoryLinker({
  business,
  rows,
  movements,
  links,
  working,
  run,
  reload,
}: {
  business: Business;
  rows: Expense[];
  movements: InventoryMovement[];
  links: ExpenseInventoryLink[];
  working: boolean;
  run: Run;
  reload: () => Promise<void>;
}) {
  const [expenseToLink, setExpenseToLink] = useState(""),
    [movementToLink, setMovementToLink] = useState("");
  function link() {
    void run(async () => {
      const result = await client!.rpc("link_business_expense_inventory", {
        p_business_id: business.id,
        p_expense_operation_id: expenseToLink,
        p_inventory_operation_id: movementToLink,
      });
      if (result.error) throw result.error;
      setExpenseToLink("");
      setMovementToLink("");
      await reload();
      return "Gasto y entrada vinculados; el enlace no registra otro gasto, existencia o salida.";
    });
  }
  const money = (minor: string) =>
    formatMinorUnits(BigInt(minor), business.currency, business.locale);
  return (
    <section className="business-card">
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
                  {row.description} · {money(row.amount_minor_units)}
                </option>
              ))}
          </select>
        </Field>
        <Button
          type="button"
          disabled={working || !expenseToLink || !movementToLink}
          onClick={link}
        >
          Vincular registros
        </Button>
      </FieldGroup>
      {links.map((item) => (
        <article className="member-card" key={item.expense_operation_id}>
          <strong>
            {item.expense_description} ↔ {item.item_name}
          </strong>
          <p>
            {money(item.amount_minor_units)} · {item.quantity_base ?? "cantidad desconocida"}
          </p>
        </article>
      ))}
    </section>
  );
}

type Loaded = {
  session: Session | null;
  business: Business | null;
  authorization: LocalDeviceAuthorization | null;
  actorId: string | null;
  rows: Expense[];
  drafts: ExpenseDraft[];
  inventoryMovements: InventoryMovement[];
  inventoryLinks: ExpenseInventoryLink[];
  inventoryPermission: boolean;
  cashRegisterId: string | null;
};
const emptyLoaded: Loaded = {
  session: null,
  business: null,
  authorization: null,
  actorId: null,
  rows: [],
  drafts: [],
  inventoryMovements: [],
  inventoryLinks: [],
  inventoryPermission: false,
  cashRegisterId: null,
};

async function readCashRegisterId(businessId: string, deviceId: string, actorId: string) {
  const summary = await client!.rpc("get_business_cash_summary", {
    p_business_id: businessId,
    p_device_id: deviceId,
    p_actor_id: actorId,
  });
  if (summary.error) throw summary.error;
  const registerId = (summary.data as { register?: { id: string } } | null)?.register?.id ?? null;
  if (registerId) localStorage.setItem(`nomos-expense-cash-register:${businessId}`, registerId);
  else localStorage.removeItem(`nomos-expense-cash-register:${businessId}`);
  return registerId;
}

async function readInventoryLinks(businessId: string) {
  const [movements, links] = await Promise.all([
    client!.rpc("list_business_inventory_movements", { p_business_id: businessId }),
    client!.rpc("list_business_expense_inventory_links", { p_business_id: businessId }),
  ]);
  if (movements.error) throw movements.error;
  if (links.error) throw links.error;
  return {
    inventoryMovements: movements.data as InventoryMovement[],
    inventoryLinks: links.data as ExpenseInventoryLink[],
  };
}

function readOffline(session: Session, localAuthorizations: LocalDeviceAuthorization[]) {
  const local = localAuthorizations.find(
    (item) =>
      item.authorizedUsers.some((person) => person.id === session.user.id) &&
      item.status === "authorized",
  );
  if (!local) return Promise.resolve({ session });
  return expenseStorage.list(local.businessId).then((drafts) => ({
    session,
    authorization: local,
    actorId: getLocalActiveUser(local.businessId),
    business: local.snapshot.business as Business,
    cashRegisterId: localStorage.getItem(`nomos-expense-cash-register:${local.businessId}`),
    drafts,
  }));
}

// `apply` publishes the profile early so a later RPC failure still shows the business.
async function readExpenses(apply: (patch: Partial<Loaded>) => void): Promise<Partial<Loaded>> {
  if (!client) return {};
  const session = await getSessionOrCreateAnonymous(client);
  if (!session) return { session };
  const localAuthorizations = await readLocalAuthorizations();
  if (!navigator.onLine) return readOffline(session, localAuthorizations);
  const membership = await client
    .from("business_members")
    .select("business_id,permissions")
    .eq("user_id", session.user.id)
    .limit(1)
    .single();
  if (membership.error) throw membership.error;
  const person = membership.data.permissions as Record<string, boolean>;
  const businessId = membership.data.business_id;
  const actorId = getLocalActiveUser(businessId);
  const authorization =
    localAuthorizations.find(
      (item) => item.businessId === businessId && item.deviceId === deviceId(),
    ) ?? null;
  const profile = await client
    .from("test_businesses")
    .select("id,name,currency,locale,accent,enabled_modules")
    .eq("id", businessId)
    .single();
  if (profile.error) throw profile.error;
  const business = profile.data;
  apply({
    session,
    actorId,
    authorization,
    business,
    drafts: await expenseStorage.list(business.id),
  });
  const modules = business.enabled_modules;
  const canWrite = Boolean(person["expenses.write"] && modules.includes("gastos"));
  const canLink = Boolean(canWrite && person["inventory.write"] && modules.includes("inventario"));
  const rows = canWrite
    ? await client.rpc("list_business_expenses", { p_business_id: business.id })
    : { data: [], error: null };
  if (rows.error) throw rows.error;
  return {
    cashRegisterId:
      authorization && person["cash.collect"] && actorId
        ? await readCashRegisterId(business.id, authorization.deviceId, actorId)
        : null,
    rows: rows.data as Expense[],
    inventoryPermission: canLink,
    ...(canLink
      ? await readInventoryLinks(business.id)
      : { inventoryMovements: [], inventoryLinks: [] }),
  };
}

async function uploadDraft(draft: ExpenseDraft) {
  const receipt =
    draft.receipt instanceof Blob
      ? draft.receipt
      : draft.receipt
        ? new Blob([draft.receipt.data], { type: draft.receipt.type })
        : null;
  const path = receipt ? `${draft.businessId}/${draft.operationId}` : null;
  if (receipt) {
    const upload = await client!.storage
      .from("business-files")
      .upload(path!, receipt, { upsert: true });
    if (upload.error) throw upload.error;
  }
  const result = await client!.rpc("create_business_expense", {
    p_operation_id: draft.operationId,
    p_business_id: draft.businessId,
    p_device_id: draft.deviceId,
    p_actor_id: draft.actorId,
    p_amount: draft.amount,
    p_description: draft.description,
    p_receipt_path: path,
    p_recorded_at: draft.recordedAt,
    p_register_id: draft.cashRegisterId,
    p_cash_operation_id: draft.cashOperationId,
  });
  if (result.error) throw result.error;
  await expenseStorage.put({ ...draft, receipt: null, status: "sent" });
}

function access({ session, business, authorization, actorId }: Loaded) {
  const person = authorization?.authorizedUsers.find((item) => item.id === actorId)?.permissions;
  if (!session)
    return {
      person,
      message: (
        <p>
          Inicia sesión en <a href="/configuracion">Configuración</a> para consultar los gastos.
        </p>
      ),
    };
  if (!business?.enabled_modules.includes("gastos"))
    return { person, message: <p>El módulo Gastos está desactivado. Su historial se conserva.</p> };
  if (!actorId || !authorization)
    return {
      person,
      message: (
        <p>
          Prepara este celular y entra con tu PIN en{" "}
          <a href="/configuracion#dispositivos">Configuración → Dispositivos</a> para registrar
          gastos.
        </p>
      ),
    };
  if (!person?.["expenses.write"])
    return { person, message: <p>Esta persona no tiene permiso para operar Gastos.</p> };
  return { person, ready: { business, authorization, actorId } };
}

export function Expenses() {
  const [loaded, setLoaded] = useState(emptyLoaded);
  const { business, rows, drafts, cashRegisterId } = loaded;
  const setDrafts = (next: ExpenseDraft[]) =>
    setLoaded((current) => ({ ...current, drafts: next }));
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const online = useOnline();

  async function load() {
    const apply = (patch: Partial<Loaded>) => setLoaded((current) => ({ ...current, ...patch }));
    apply(await readExpenses(apply));
  }
  useEffect(() => {
    void load().catch((cause) => setError(errorText(cause)));
  }, []);

  async function syncDraft(draft: ExpenseDraft) {
    await uploadDraft(draft);
    setDrafts(await expenseStorage.list(draft.businessId));
    await load();
  }
  async function storeDraft(draft: ExpenseDraft) {
    await expenseStorage.put(draft);
    setDrafts(await expenseStorage.list(draft.businessId));
  }
  const run: Run = async (action) => {
    setWorking(true);
    setError("");
    setNotice("");
    const failure = await attempt(async () => setNotice(await action()));
    if (failure) setError(errorText(failure.cause));
    setWorking(false);
  };
  function syncPending() {
    if (!business) return;
    void run(async () => {
      for (const draft of await expenseStorage.pending(business.id)) await syncDraft(draft);
      return "Sincronización manual terminada.";
    });
  }

  if (!client)
    return (
      <main className="mx-auto w-full max-w-[1040px] px-[clamp(12px,3vw,32px)] pt-6 pb-12 [&_h1]:text-[clamp(24px,4vw,36px)] [&_h1]:font-extrabold [&>header]:pb-4">
        <h1>Gastos</h1>
        <p>Configura el backend local para continuar.</p>
      </main>
    );
  const gate = access(loaded);
  const { person, ready } = gate;
  const pending = drafts.filter((draft) => draft.status === "pending");
  return (
    <BusinessFrame
      business={business}
      permissions={person}
      active="gastos"
      operator={
        ready
          ? ready.authorization.authorizedUsers.find((item) => item.id === ready.actorId)?.email
          : undefined
      }
      device={ready?.authorization.name}
      pending={ready ? { count: pending.length, scope: "negocio" } : undefined}
    >
      <main
        id="business-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-[76rem] px-[clamp(20px,4vw,40px)] pt-4 pb-14 outline-none min-[860px]:pt-8"
      >
        <PageHead eyebrow="Gestión" title="Gastos" className="mb-10!">
          <Lede>Registra gastos manualmente y consulta el historial.</Lede>
        </PageHead>
        {!ready ? (
          gate.message
        ) : (
          <>
            <ExpenseForm
              business={ready.business}
              authorization={ready.authorization}
              actorId={ready.actorId}
              person={person}
              cashRegisterId={cashRegisterId}
              online={online}
              working={working}
              run={run}
              storeDraft={storeDraft}
              syncDraft={syncDraft}
            >
              {error && <p role="alert">{error}</p>}
              {notice && <p role="status">{notice}</p>}
            </ExpenseForm>
            {pending.length > 0 && (
              <PendingExpenses
                business={ready.business}
                pending={pending}
                disabled={working || !online}
                onSync={syncPending}
              />
            )}
            <ExpenseHistory business={ready.business} rows={rows} onError={setError} />
            {loaded.inventoryPermission && (
              <InventoryLinker
                business={ready.business}
                rows={rows}
                movements={loaded.inventoryMovements}
                links={loaded.inventoryLinks}
                working={working}
                run={run}
                reload={load}
              />
            )}
          </>
        )}
      </main>
    </BusinessFrame>
  );
}
