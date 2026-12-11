import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { createBackendClient, getSessionOrCreateAnonymous } from "@/backend/client";
import { formatMinorUnits, parseMinorUnits, currencyScale } from "@/business/money";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { BusinessFrame } from "@/business/BusinessFrame";
import { getLocalActiveUser, readLocalAuthorizations } from "@/devices/local-auth";
import type { LocalDeviceAuthorization } from "@/devices/local-auth";
import { expenseStorage, type ExpenseDraft } from "./storage";
import "../business/business.css";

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

export function Expenses() {
  const [session, setSession] = useState<Session | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [authorization, setAuthorization] = useState<LocalDeviceAuthorization | null>(null);
  const [actorId, setActorId] = useState<string | null>(null);
  const [rows, setRows] = useState<Expense[]>([]);
  const [drafts, setDrafts] = useState<ExpenseDraft[]>([]);
  const [inventoryMovements, setInventoryMovements] = useState<InventoryMovement[]>([]),
    [inventoryLinks, setInventoryLinks] = useState<ExpenseInventoryLink[]>([]),
    [inventoryPermission, setInventoryPermission] = useState(false),
    [expenseToLink, setExpenseToLink] = useState(""),
    [movementToLink, setMovementToLink] = useState("");
  const [cashRegisterId, setCashRegisterId] = useState<string | null>(null);
  const [payFromCash, setPayFromCash] = useState(false);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [online, setOnline] = useState(navigator.onLine);

  async function load() {
    if (!client) return;
    const session = await getSessionOrCreateAnonymous(client);
    setSession(session);
    if (!session) return;
    const localAuthorizations = await readLocalAuthorizations();
    if (!navigator.onLine) {
      const local = localAuthorizations.find(
        (item) =>
          item.authorizedUsers.some((person) => person.id === session.user.id) &&
          item.status === "authorized",
      );
      if (!local) return;
      const actor = getLocalActiveUser(local.businessId);
      setAuthorization(local);
      setActorId(actor);
      setBusiness(local.snapshot.business as Business);
      setCashRegisterId(localStorage.getItem(`nomos-expense-cash-register:${local.businessId}`));
      setDrafts(await expenseStorage.list(local.businessId));
      return;
    }
    const membership = await client
      .from("business_members")
      .select("business_id,permissions")
      .eq("user_id", session.user.id)
      .limit(1)
      .single();
    if (membership.error) throw membership.error;
    const person = membership.data.permissions as Record<string, boolean>;
    setActorId(getLocalActiveUser(membership.data.business_id));
    const current =
      localAuthorizations.find(
        (item) => item.businessId === membership.data.business_id && item.deviceId === deviceId(),
      ) ?? null;
    setAuthorization(current);
    const profile = await client
      .from("test_businesses")
      .select("id,name,currency,locale,enabled_modules")
      .eq("id", membership.data.business_id)
      .single();
    if (profile.error) throw profile.error;
    setBusiness(profile.data);
    setDrafts(await expenseStorage.list(profile.data.id));
    if (current && person["cash.collect"] && getLocalActiveUser(profile.data.id)) {
      const summary = await client.rpc("get_business_cash_summary", {
        p_business_id: profile.data.id,
        p_device_id: current.deviceId,
        p_actor_id: getLocalActiveUser(profile.data.id)!,
      });
      if (summary.error) throw summary.error;
      const registerId =
        (summary.data as { register?: { id: string } } | null)?.register?.id ?? null;
      setCashRegisterId(registerId);
      if (registerId)
        localStorage.setItem(`nomos-expense-cash-register:${profile.data.id}`, registerId);
      else localStorage.removeItem(`nomos-expense-cash-register:${profile.data.id}`);
    } else setCashRegisterId(null);
    if (person["expenses.write"] && profile.data.enabled_modules.includes("gastos")) {
      const result = await client.rpc("list_business_expenses", { p_business_id: profile.data.id });
      if (result.error) throw result.error;
      setRows(result.data as Expense[]);
    } else setRows([]);
    const canLink = Boolean(
      person["inventory.write"] &&
      profile.data.enabled_modules.includes("inventario") &&
      person["expenses.write"] &&
      profile.data.enabled_modules.includes("gastos"),
    );
    setInventoryPermission(canLink);
    if (canLink) {
      const [movements, links] = await Promise.all([
        client.rpc("list_business_inventory_movements", { p_business_id: profile.data.id }),
        client.rpc("list_business_expense_inventory_links", { p_business_id: profile.data.id }),
      ]);
      if (movements.error) throw movements.error;
      if (links.error) throw links.error;
      setInventoryMovements(movements.data as InventoryMovement[]);
      setInventoryLinks(links.data as ExpenseInventoryLink[]);
    } else {
      setInventoryMovements([]);
      setInventoryLinks([]);
    }
  }
  useEffect(() => {
    void load().catch((cause) => setError(errorText(cause)));
    const online = () => setOnline(navigator.onLine);
    window.addEventListener("online", online);
    window.addEventListener("offline", online);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", online);
    };
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!client || !business || !session || !actorId || !authorization) return;
    setWorking(true);
    setError("");
    setNotice("");
    try {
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
        !authorization.authorizedUsers.find((person) => person.id === actorId)?.permissions[
          "expenses.write"
        ]
      )
        throw new Error("Este celular no tiene permiso vigente para registrar gastos.");
      const separator =
        new Intl.NumberFormat(business.locale)
          .formatToParts(1.1)
          .find((part) => part.type === "decimal")?.value ?? ",";
      const minor = parseMinorUnits(
        amount,
        currencyScale(business.currency, business.locale),
        separator,
      );
      if (minor === null || minor <= 0n)
        throw new Error("Escribe un importe válido mayor que cero.");
      if (
        payFromCash &&
        (!cashRegisterId ||
          !authorization.authorizedUsers.find((person) => person.id === actorId)?.permissions[
            "cash.collect"
          ])
      )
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
      await expenseStorage.put(draft);
      setDrafts(await expenseStorage.list(business.id));
      setAmount("");
      setDescription("");
      setFile(null);
      if (online) {
        await syncDraft(draft);
        setNotice("Gasto registrado.");
      } else setNotice("Gasto guardado en este celular. Pendiente de sincronizar.");
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setWorking(false);
    }
  }

  async function syncDraft(draft: ExpenseDraft) {
    if (!client) return;
    const receipt =
      draft.receipt instanceof Blob
        ? draft.receipt
        : draft.receipt
          ? new Blob([draft.receipt.data], { type: draft.receipt.type })
          : null;
    const path = receipt ? `${draft.businessId}/${draft.operationId}` : null;
    if (receipt) {
      const upload = await client.storage
        .from("business-files")
        .upload(path!, receipt, { upsert: true });
      if (upload.error) throw upload.error;
    }
    const result = await client.rpc("create_business_expense", {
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
    if (business) setDrafts(await expenseStorage.list(business.id));
    await load();
  }
  async function syncPending() {
    if (!business) return;
    setWorking(true);
    setError("");
    setNotice("");
    try {
      for (const draft of await expenseStorage.pending(business.id)) await syncDraft(draft);
      setNotice("Sincronización manual terminada.");
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setWorking(false);
    }
  }
  async function linkInventory() {
    if (!client || !business || !expenseToLink || !movementToLink) return;
    setWorking(true);
    setError("");
    setNotice("");
    try {
      const result = await client.rpc("link_business_expense_inventory", {
        p_business_id: business.id,
        p_expense_operation_id: expenseToLink,
        p_inventory_operation_id: movementToLink,
      });
      if (result.error) throw result.error;
      setNotice(
        "Gasto y entrada vinculados; el enlace no registra otro gasto, existencia o salida.",
      );
      setExpenseToLink("");
      setMovementToLink("");
      await load();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setWorking(false);
    }
  }

  if (!client)
    return (
      <main className="business-page">
        <h1>Gastos</h1>
        <p>Configura el backend local para continuar.</p>
      </main>
    );
  const content = (
    <main id="business-content" className="business-page">
      <header className="business-header">
        <div>
          <p className="eyebrow">REGISTROS DEL NEGOCIO</p>
          <h1>Gastos</h1>
          <p>Registra gastos manualmente y consulta el historial.</p>
        </div>
      </header>
      {!session ? (
        <p>
          Inicia sesión en <a href="/configuracion">Configuración</a> para consultar los gastos.
        </p>
      ) : !business?.enabled_modules.includes("gastos") ? (
        <p>El módulo Gastos está desactivado. Su historial se conserva.</p>
      ) : !actorId || !authorization ? (
        <p>
          Prepara este celular y entra con tu PIN en{" "}
          <a href="/configuracion#dispositivos">Configuración → Dispositivos</a> para registrar
          gastos.
        </p>
      ) : !authorization.authorizedUsers.find((person) => person.id === actorId)?.permissions[
          "expenses.write"
        ] ? (
        <p>Esta persona no tiene permiso para operar Gastos.</p>
      ) : (
        <>
          <section className="business-card">
            <div className="business-section-title">
              <h2>Registrar gasto</h2>
              <Badge variant="outline">{online ? "Conectado" : "Sin conexión"}</Badge>
            </div>
            <form onSubmit={(event) => void submit(event)}>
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
                    onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                  />
                  <p className="small-note">
                    Máximo 5 MB. El archivo queda en este celular hasta completar la carga.
                  </p>
                </Field>
                {cashRegisterId &&
                  authorization?.authorizedUsers.find((person) => person.id === actorId)
                    ?.permissions["cash.collect"] && (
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
            {error && <p role="alert">{error}</p>}
            {notice && <p role="status">{notice}</p>}
          </section>
          {drafts.some((draft) => draft.status === "pending") && (
            <section className="business-card">
              <h2>Gastos pendientes</h2>
              {drafts
                .filter((draft) => draft.status === "pending")
                .map((draft) => (
                  <article className="member-card" key={draft.operationId}>
                    <strong>{draft.description}</strong>
                    <p>
                      {formatMinorUnits(BigInt(draft.amount), business.currency, business.locale)} ·{" "}
                      {draft.receipt ? "Comprobante guardado localmente" : "Sin comprobante"} ·
                      Pendiente de sincronizar
                    </p>
                  </article>
                ))}
              <Button
                type="button"
                disabled={working || !online}
                onClick={() => void syncPending()}
              >
                Sincronizar ahora
              </Button>
            </section>
          )}
          <section className="business-card">
            <h2>Historial sincronizado</h2>
            {rows.length === 0 ? (
              <p>Aún no hay gastos registrados.</p>
            ) : (
              rows.map((row) => (
                <article className="member-card" key={row.operation_id}>
                  <strong>{row.description}</strong>
                  <p>
                    {formatMinorUnits(
                      BigInt(row.amount_minor_units),
                      business.currency,
                      business.locale,
                    )}{" "}
                    · Jornada {row.operational_day} ·{" "}
                    {new Date(row.recorded_at).toLocaleString(business.locale)}
                  </p>
                  {row.receipt_path && (
                    <button
                      type="button"
                      onClick={async () => {
                        const result = await client.storage
                          .from("business-files")
                          .createSignedUrl(row.receipt_path!, 60);
                        if (result.error) setError(errorText(result.error));
                        else window.open(result.data.signedUrl, "_blank", "noopener");
                      }}
                    >
                      Abrir comprobante
                    </button>
                  )}
                </article>
              ))
            )}
          </section>
          {inventoryPermission && (
            <section className="business-card">
              <h2>Vincular compra y gasto</h2>
              <p>
                Los vínculos conectan registros existentes y no vuelven a contabilizar importes ni
                caja.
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
                    {inventoryMovements
                      .filter(
                        (movement) =>
                          !inventoryLinks.some(
                            (link) => link.inventory_operation_id === movement.operation_id,
                          ),
                      )
                      .map((movement) => (
                        <option key={movement.operation_id} value={movement.operation_id}>
                          {movement.item_name} · {movement.quantity_base ?? "cantidad desconocida"}{" "}
                          · {movement.operational_day}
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
                        (row) =>
                          !inventoryLinks.some(
                            (link) => link.expense_operation_id === row.operation_id,
                          ),
                      )
                      .map((row) => (
                        <option key={row.operation_id} value={row.operation_id}>
                          {row.description} ·{" "}
                          {formatMinorUnits(
                            BigInt(row.amount_minor_units),
                            business.currency,
                            business.locale,
                          )}
                        </option>
                      ))}
                  </select>
                </Field>
                <Button
                  type="button"
                  disabled={working || !expenseToLink || !movementToLink}
                  onClick={() => void linkInventory()}
                >
                  Vincular registros
                </Button>
              </FieldGroup>
              {inventoryLinks.map((link) => (
                <article className="member-card" key={link.expense_operation_id}>
                  <strong>
                    {link.expense_description} ↔ {link.item_name}
                  </strong>
                  <p>
                    {formatMinorUnits(
                      BigInt(link.amount_minor_units),
                      business.currency,
                      business.locale,
                    )}{" "}
                    · {link.quantity_base ?? "cantidad desconocida"}
                  </p>
                </article>
              ))}
            </section>
          )}
        </>
      )}
    </main>
  );
  return (
    <BusinessFrame
      business={business}
      permissions={
        authorization?.authorizedUsers.find((person) => person.id === actorId)?.permissions
      }
      active="gastos"
    >
      {content}
    </BusinessFrame>
  );
}
