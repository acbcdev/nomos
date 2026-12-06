import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { ArrowLeft, Cloud, CloudOff, FileUp, RefreshCw } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import {
  createBackendClient,
  getSessionOrCreateAnonymous,
  readTestOperations,
  saveTestOperation,
} from "@/backend/client";
import type { Database } from "@/backend/database.types";
import { createLocalStore, type LocalRecord } from "@/local/storage";
import { canDeviceWrite, hasDeviceQuotaRemaining } from "./authorization";
import { getLocalActiveUser, readLocalAuthorizations } from "@/devices/local-auth";
import type { LocalDeviceAuthorization } from "@/devices/local-auth";
import { refreshDeviceAuthorization as refreshLocalDeviceAuthorization } from "@/devices/refresh-authorization";
import "./sync.css";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client = url && key ? createBackendClient(url, key) : null;
const store = createLocalStore("nomos-sync-viability");
const allowance = 5;
const testAuthorizationMs = 30 * 60 * 1000;
type DeviceSetup = { businessId: string; canWrite: boolean; expiresAt: number };
type Membership = { businessId: string; canWrite: boolean };

function setupKey(userId: string) {
  return `nomos-sync-device:${userId}`;
}
function errorMessage(cause: unknown, fallback: string) {
  if (cause instanceof Error) return cause.message;
  if (typeof cause === "object" && cause !== null && "message" in cause)
    return String(cause.message);
  return fallback;
}
async function readBusinessWritePermission(businessId: string, userId: string) {
  if (!client) return false;
  const { data, error } = await client
    .from("business_members")
    .select("can_write")
    .eq("business_id", businessId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data?.can_write);
}
function getDeviceId() {
  const key = "nomos-sync-device-id";
  let id = localStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(key, id);
  }
  return id;
}

export function SyncViability() {
  const [session, setSession] = useState<Session | null>(null);
  const [setup, setSetup] = useState<DeviceSetup | null>(null);
  const [membership, setMembership] = useState<Membership | null>(null);
  const [deviceAuthorization, setDeviceAuthorization] = useState<LocalDeviceAuthorization | null>(
    null,
  );
  const [records, setRecords] = useState<LocalRecord[]>([]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [businessName, setBusinessName] = useState("Negocio de prueba");
  const [label, setLabel] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [online, setOnline] = useState(navigator.onLine);
  const [now, setNow] = useState(0);
  const [deviceId] = useState(getDeviceId);
  const used = useMemo(
    () => records.filter((record) => record.originDeviceId === deviceId).length,
    [records, deviceId],
  );
  const activeBusinessId = setup?.businessId ?? membership?.businessId;
  const localUserId = deviceAuthorization
    ? getLocalActiveUser(deviceAuthorization.businessId)
    : null;
  const localActor = deviceAuthorization?.authorizedUsers.find(
    (person) => person.id === localUserId,
  );
  const canWrite = deviceAuthorization
    ? Boolean(
        localActor?.permissions["orders.write"] &&
        deviceAuthorization.expiresAt > now &&
        (!deviceAuthorization.status || deviceAuthorization.status === "authorized"),
      )
    : canDeviceWrite(setup, now);

  useEffect(() => {
    void store.read().then(({ records: saved }) => setRecords(saved));
    if (!client) return;
    const applySession = (next: Session | null) => {
      setSession(next);
      setMembership(null);
      setSetup(
        next
          ? (JSON.parse(
              localStorage.getItem(setupKey(next.user.id)) ?? "null",
            ) as DeviceSetup | null)
          : null,
      );
    };
    void getSessionOrCreateAnonymous(client)
      .then(applySession)
      .catch((cause: unknown) => setError(errorMessage(cause, "No se pudo iniciar la sesión.")));
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, next) => applySession(next));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setNow(Date.now()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!activeBusinessId) return;
    let alive = true;
    void readLocalAuthorizations().then((authorizations) => {
      if (alive)
        setDeviceAuthorization(
          authorizations.find(
            (item) => item.deviceId === deviceId && item.businessId === activeBusinessId,
          ) ?? null,
        );
    });
    return () => {
      alive = false;
    };
  }, [activeBusinessId, deviceId]);

  useEffect(() => {
    if (!deviceAuthorization || deviceAuthorization.expiresAt <= now) return;
    const timer = window.setTimeout(() => setNow(Date.now()), deviceAuthorization.expiresAt - now);
    return () => window.clearTimeout(timer);
  }, [deviceAuthorization, now]);

  const refreshDeviceAuthorization = useCallback(async () => {
    if (!client || !deviceAuthorization || !activeBusinessId) return null;
    const updated = await refreshLocalDeviceAuthorization(client, deviceAuthorization);
    if (updated) setDeviceAuthorization(updated);
    return updated;
  }, [deviceAuthorization, activeBusinessId]);

  useEffect(() => {
    const update = () => {
      setOnline(navigator.onLine);
      if (navigator.onLine)
        void refreshDeviceAuthorization().catch((cause) =>
          setError(errorMessage(cause, "No se pudo actualizar la autorización del celular.")),
        );
    };
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, [refreshDeviceAuthorization]);

  useEffect(() => {
    if (!setup || setup.expiresAt <= now) return;
    const timer = window.setTimeout(() => setNow(Date.now()), setup.expiresAt - now);
    return () => window.clearTimeout(timer);
  }, [setup, now]);

  useEffect(() => {
    if (!client || !session) return;
    void Promise.resolve(
      client
        .from("business_members")
        .select("business_id,can_write")
        .eq("user_id", session.user.id)
        .limit(1)
        .maybeSingle(),
    )
      .then(({ data, error: loadError }) => {
        if (loadError) throw loadError;
        const nextMembership = data
          ? { businessId: data.business_id, canWrite: data.can_write }
          : null;
        setMembership(nextMembership);
        const cached = JSON.parse(
          localStorage.getItem(setupKey(session.user.id)) ?? "null",
        ) as DeviceSetup | null;
        if (cached) {
          const next = {
            ...cached,
            canWrite: Boolean(
              nextMembership?.canWrite && nextMembership.businessId === cached.businessId,
            ),
          };
          localStorage.setItem(setupKey(session.user.id), JSON.stringify(next));
          setSetup(next);
        }
      })
      .catch(() =>
        setError(
          "No se pudo verificar el permiso con el servidor. Se conserva la preparación local; sincroniza para confirmar su vigencia.",
        ),
      );
  }, [session]);

  async function authenticate(createAccount: boolean, event?: FormEvent) {
    event?.preventDefault();
    if (!client) return;
    setBusy(true);
    setError("");
    setMessage("");
    const result = createAccount
      ? await client.auth.signUp({ email, password })
      : await client.auth.signInWithPassword({ email, password });
    if (result.error) setError(result.error.message);
    else
      setMessage(
        createAccount
          ? "Cuenta de prueba creada. Inicia sesión para preparar el negocio."
          : "Sesión iniciada.",
      );
    setBusy(false);
  }

  async function createBusiness(event: FormEvent) {
    event.preventDefault();
    if (!client || !session) return;
    setBusy(true);
    setError("");
    const { data, error: createError } = await client.rpc("create_test_business", {
      p_name: businessName.trim(),
    });
    if (createError) setError(createError.message);
    else {
      const next = {
        businessId: data,
        canWrite: true,
        expiresAt: Date.now() + testAuthorizationMs,
      };
      localStorage.setItem(setupKey(session.user.id), JSON.stringify(next));
      setSetup(next);
      setMessage("Dispositivo preparado para este negocio de prueba.");
    }
    setBusy(false);
  }

  async function prepareDevice() {
    if (!client || !session || !membership) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const canWrite = await readBusinessWritePermission(membership.businessId, session.user.id);
      if (!canWrite) {
        setMembership({ ...membership, canWrite: false });
        setError("Este dispositivo quedó en consulta. No se modificaron los datos pendientes.");
      } else {
        const next = {
          businessId: membership.businessId,
          canWrite: true,
          expiresAt: Date.now() + testAuthorizationMs,
        };
        localStorage.setItem(setupKey(session.user.id), JSON.stringify(next));
        setSetup(next);
        setMessage("Dispositivo preparado para este negocio de prueba.");
      }
    } catch (cause) {
      setError(errorMessage(cause, "No se pudo comprobar el permiso."));
    }
    setBusy(false);
  }

  async function saveOffline(event: FormEvent) {
    event.preventDefault();
    if (!activeBusinessId || !canWrite || !hasDeviceQuotaRemaining(used, allowance)) return;
    setBusy(true);
    setError("");
    setMessage("");
    const preparedDevice =
      deviceAuthorization?.businessId === activeBusinessId ? deviceId : undefined;
    const preparedActor = preparedDevice ? (localActor?.id ?? session?.user.id) : undefined;
    const record: LocalRecord = {
      id: crypto.randomUUID(),
      operationId: crypto.randomUUID(),
      businessId: activeBusinessId,
      ...(preparedDevice && preparedActor
        ? {
            originDeviceId: preparedDevice,
            authorUserId: preparedActor,
            createdAt: new Date().toISOString(),
          }
        : {}),
      label: label.trim(),
      status: "pending",
    };
    try {
      if (file) record.attachment = { data: await file.arrayBuffer(), type: file.type };
      await store.save(record);
      setRecords((current) => [...current, record]);
      setLabel("");
      setFile(null);
      const picker = document.getElementById("sync-file") as HTMLInputElement | null;
      if (picker) picker.value = "";
      setMessage(
        "Operación guardada en este dispositivo. Sigue pendiente hasta que elijas sincronizar.",
      );
    } catch {
      setError(
        "No se guardó la operación ni su archivo. Conserva el formulario e inténtalo de nuevo.",
      );
    }
    setBusy(false);
  }

  async function synchronize() {
    const businessId = activeBusinessId;
    if (!client || !session || !businessId) return;
    setBusy(true);
    setError("");
    setMessage("");
    let currentDeviceAuthorization = deviceAuthorization;
    if (deviceAuthorization?.businessId === businessId) {
      try {
        currentDeviceAuthorization =
          (await refreshDeviceAuthorization()) ?? currentDeviceAuthorization;
      } catch (cause) {
        setError(errorMessage(cause, "No se pudo actualizar la autorización del celular."));
      }
    }
    let writeConfirmed = false;
    try {
      writeConfirmed = await readBusinessWritePermission(businessId, session.user.id);
      setMembership({ businessId, canWrite: writeConfirmed });
      if (setup?.businessId === businessId) {
        const refreshed = {
          ...setup,
          canWrite: writeConfirmed,
          expiresAt: writeConfirmed ? Date.now() + testAuthorizationMs : setup.expiresAt,
        };
        setSetup(refreshed);
        localStorage.setItem(setupKey(session.user.id), JSON.stringify(refreshed));
      }
    } catch (cause) {
      const reason = errorMessage(cause, "No se pudo comprobar el permiso.");
      setError(reason);
      setBusy(false);
      return;
    }
    const pending = (await store.read()).pending.filter(
      (record) => record.businessId === businessId && record.status !== "sent",
    );
    const canSendPending =
      deviceAuthorization?.businessId === businessId ||
      (writeConfirmed && setup?.businessId === businessId);
    for (const operation of canSendPending ? pending : []) {
      try {
        let attachmentPath: string | undefined;
        if (operation.attachment) {
          attachmentPath = `${operation.businessId}/${operation.operationId}`;
          const attachment =
            operation.attachment instanceof Blob
              ? operation.attachment
              : new Blob([operation.attachment.data], { type: operation.attachment.type });
          const { error: uploadError } = await client.storage
            .from("business-files")
            .upload(attachmentPath, attachment, { upsert: true });
          if (uploadError) throw uploadError;
        }
        await saveTestOperation(client, {
          operationId: operation.operationId,
          businessId: operation.businessId,
          body: {
            label: operation.label,
            ...(attachmentPath ? { attachmentPath } : {}),
            ...(operation.authorUserId && operation.originDeviceId && operation.createdAt
              ? {
                  originUserId: operation.authorUserId,
                  originDeviceId: operation.originDeviceId,
                  reportedCreatedAt: operation.createdAt,
                }
              : {}),
          },
        });
        await store.updatePending(operation.operationId, {
          status: "sent",
          error: undefined,
          attachmentPath,
        });
      } catch (cause) {
        const reason = errorMessage(cause, "No se pudo enviar.");
        await store.updatePending(operation.operationId, { status: "failed", error: reason });
      }
    }
    try {
      const remote = await readTestOperations(client, businessId);
      await store.mergeRemote(
        remote.map((operation) => ({
          id: operation.operationId,
          operationId: operation.operationId,
          businessId: operation.businessId,
          label: operation.body.label,
          attachmentPath: operation.body.attachmentPath,
          status: "sent",
        })),
      );
      const snapshot = await store.read();
      setRecords(snapshot.records);
      const failed = snapshot.pending.filter(
        (record) => record.businessId === businessId && record.status === "failed",
      ).length;
      if (
        currentDeviceAuthorization?.businessId === businessId &&
        failed === 0 &&
        currentDeviceAuthorization.configurationRevision !== undefined
      ) {
        const { error: acknowledgmentError } = await client.rpc(
          "acknowledge_business_device_sync",
          {
            p_business_id: businessId,
            p_device_id: deviceId,
            p_revision: currentDeviceAuthorization.configurationRevision,
            p_snapshot:
              currentDeviceAuthorization.snapshot as Database["public"]["Functions"]["acknowledge_business_device_sync"]["Args"]["p_snapshot"],
          },
        );
        if (acknowledgmentError) throw acknowledgmentError;
      }
      setMessage(
        failed
          ? `Sincronización terminada con ${failed} operación(es) pendientes de reintento.`
          : "Sincronización completada. Los datos recibidos se combinaron con los guardados en este dispositivo.",
      );
    } catch (cause) {
      const reason = errorMessage(cause, "No se pudo sincronizar.");
      setError(`No se pudo completar la sincronización: ${reason}`);
    }
    setBusy(false);
  }

  async function signOut() {
    await client?.auth.signOut();
    setSession(null);
    setSetup(null);
    setMembership(null);
  }

  const deviceRecords = records.filter((record) => record.businessId === activeBusinessId);
  const pendingCount = deviceRecords.filter((record) => record.status !== "sent").length;

  return (
    <div className="nomos-shell">
      <main className="sync-viability">
        <a className="local-home" href="/">
          <ArrowLeft aria-hidden="true" /> Nomos / Inicio
        </a>
        <header className="workspace-heading">
          <div>
            <p className="eyebrow">05 / VIABILIDAD</p>
            <h1>Sincronización manual</h1>
            <p>Prueba sintética de operaciones y archivos entre dispositivos.</p>
          </div>
          <Badge variant="outline">
            {online ? <Cloud aria-hidden="true" /> : <CloudOff aria-hidden="true" />}
            {online ? "Con conexión" : "Sin conexión"}
          </Badge>
        </header>
        {!client && (
          <Alert data-tone="error">
            <AlertTitle>Falta configuración local</AlertTitle>
            <AlertDescription>
              Inicia Supabase local y ejecuta <code>pnpm backend:env</code> para preparar esta
              prueba.
            </AlertDescription>
          </Alert>
        )}
        {client && !session && (
          <section className="controls-panel">
            <h2>Preparar una persona de prueba</h2>
            <form onSubmit={(event) => void authenticate(false, event)}>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="sync-email">Correo</FieldLabel>
                  <Input
                    id="sync-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="sync-password">Contraseña</FieldLabel>
                  <Input
                    id="sync-password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    minLength={8}
                  />
                </Field>
                <div className="sync-actions">
                  <Button type="submit" disabled={busy}>
                    Iniciar sesión
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void authenticate(true)}
                  >
                    Crear cuenta de prueba
                  </Button>
                </div>
              </FieldGroup>
            </form>
            <p className="small-note">
              Cada dispositivo inicia sesión con una cuenta autorizada. Las credenciales no se
              guardan en esta pantalla.
            </p>
          </section>
        )}
        {session && !setup && !membership && (
          <section className="controls-panel">
            <h2>Preparar el negocio sintético</h2>
            <form onSubmit={(event) => void createBusiness(event)}>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="sync-business">Nombre de prueba</FieldLabel>
                  <Input
                    id="sync-business"
                    value={businessName}
                    onChange={(event) => setBusinessName(event.target.value)}
                    required
                    maxLength={120}
                  />
                </Field>
                <Button type="submit" disabled={busy}>
                  Crear y autorizar este dispositivo
                </Button>
              </FieldGroup>
            </form>
          </section>
        )}
        {session && (setup || membership) && (
          <>
            <section className="sync-status controls-panel">
              <div>
                <div className="section-heading">
                  <div>
                    <p className="eyebrow">
                      {setup ? "DISPOSITIVO PREPARADO" : "DISPOSITIVO SIN PREPARAR"}
                    </p>
                    <h2>Operaciones sintéticas</h2>
                  </div>
                  <Badge variant={canWrite ? "secondary" : "outline"}>
                    {canWrite
                      ? "Puede registrar"
                      : setup
                        ? setup.canWrite
                          ? "Autorización vencida · solo consulta"
                          : "Solo consulta"
                        : "Solo consulta · prepara este dispositivo para registrar"}
                  </Badge>
                </div>
                {setup ? (
                  <p className="small-note">
                    Cupo local de prueba: {used} de {allowance}. Autorización sintética hasta{" "}
                    {new Date(setup.expiresAt).toLocaleTimeString()}.
                  </p>
                ) : (
                  <p className="small-note">
                    Este dispositivo puede consultar y recibir datos. El inicio de sesión no lo
                    prepara para registrar operaciones.
                  </p>
                )}
              </div>
              <div className="sync-actions">
                {!setup && (
                  <Button variant="outline" disabled={busy} onClick={() => void prepareDevice()}>
                    Preparar este dispositivo
                  </Button>
                )}
                <Button
                  variant="outline"
                  disabled={busy || !online}
                  onClick={() => void synchronize()}
                >
                  <RefreshCw data-icon="inline-start" aria-hidden="true" />
                  Sincronizar ahora · {pendingCount} pendientes
                </Button>
              </div>
            </section>
            {canWrite && (
              <section className="controls-panel">
                <h2>Guardar sin conexión</h2>
                <form onSubmit={(event) => void saveOffline(event)}>
                  <FieldGroup>
                    <Field>
                      <FieldLabel htmlFor="sync-label">Etiqueta de operación</FieldLabel>
                      <Input
                        id="sync-label"
                        value={label}
                        onChange={(event) => setLabel(event.target.value)}
                        required
                        maxLength={200}
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="sync-file">Archivo privado opcional</FieldLabel>
                      <Input
                        id="sync-file"
                        type="file"
                        onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                      />
                      <p className="small-note">
                        <FileUp aria-hidden="true" /> Se conserva localmente y se carga antes de
                        publicar la operación.
                      </p>
                    </Field>
                    <Button
                      type="submit"
                      disabled={busy || !label.trim() || !hasDeviceQuotaRemaining(used, allowance)}
                    >
                      Guardar en este dispositivo
                    </Button>
                    {!hasDeviceQuotaRemaining(used, allowance) && (
                      <p role="status" className="small-note">
                        Cupo de prueba alcanzado. Sincroniza antes de registrar más.
                      </p>
                    )}
                  </FieldGroup>
                </form>
              </section>
            )}
            <section className="controls-panel">
              <div className="section-heading">
                <h2>Estado en este dispositivo</h2>
                <Badge variant="outline">{pendingCount} pendientes</Badge>
              </div>
              <Separator />
              <ul className="sync-records">
                {deviceRecords.map((record) => (
                  <li key={record.operationId}>
                    <div>
                      <strong>{record.label}</strong>
                      <span>
                        {record.attachment || record.attachmentPath
                          ? "Archivo privado adjunto"
                          : "Sin archivo"}
                      </span>
                    </div>
                    <Badge variant={record.status === "sent" ? "secondary" : "outline"}>
                      {record.status === "sent"
                        ? "Enviado"
                        : record.status === "failed"
                          ? "Falló"
                          : "Pendiente"}
                    </Badge>
                    {record.error && <p role="status">{record.error}</p>}
                  </li>
                ))}
              </ul>
            </section>
            <div className="sync-actions">
              <span className="small-note">Sesión: {session.user.email}</span>
              <Button variant="ghost" onClick={() => void signOut()}>
                Cerrar sesión
              </Button>
            </div>
          </>
        )}
        {message && (
          <Alert role="status" data-tone="success">
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}
        {error && (
          <Alert role="alert" data-tone="error">
            <AlertTitle>Revisa la operación</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </main>
    </div>
  );
}
