import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { switchSession } from "@/backend/client";
import { readBusiness, type BusinessCopy, type ReadClient } from "@/sync/read-business";
import {
  localDeviceId,
  localPinExists,
  readLocalAuthorizations,
  saveLocalAuthorization,
  saveLocalPin,
  setLocalActiveUser,
  verifyLocalPin,
} from "@/devices/local-authorization";

// The front door: enter with an email and a code. Only a device shared by several members asks for a PIN.

type Entry = BusinessCopy;
/** A member who already entered on this device. */
type KnownMember = {
  id: string;
  email: string;
  name: string | null;
  businessId: string;
  hasPin: boolean;
};
type Step =
  | { at: "loading" }
  | { at: "contact" }
  /** `keepPin`: the PIN was right and only the session had ended. */
  | { at: "code"; email: string; keepPin: boolean }
  | { at: "pin"; email: string; userId: string; entry: Entry }
  | { at: "create"; email: string; userId: string; needsPin: boolean }
  | { at: "door"; member: KnownMember };

const MAX_PIN_MISSES = 5;
const missesKey = (userId: string) => `nomos-pin-misses:${userId}`;
const readMisses = (userId: string) =>
  JSON.parse(localStorage.getItem(missesKey(userId)) ?? '{"count":0,"until":0}') as {
    count: number;
    until: number;
  };
const badPinLength = "El PIN lleva seis números.";
const parseEmail = (raw: string) => z.email().safeParse(raw.trim().toLowerCase()).data;
const firstName = (name: string | null) => (name ? `Hola, ${name.split(" ")[0]}` : "Hola");

async function readKnown() {
  const known: KnownMember[] = [];
  for (const saved of await readLocalAuthorizations())
    for (const member of saved.authorizedUsers)
      known.push({
        id: member.id,
        email: member.email.toLowerCase(),
        name: member.name ?? null,
        businessId: saved.businessId,
        hasPin: await localPinExists(member.id),
      });
  return known;
}

/** Alone on a device there is nobody to switch with, so there is no PIN to create. */
const needsPin = (known: KnownMember[], userId: string) =>
  known.some((member) => member.id !== userId || member.hasPin);

const memberOf = (entry: Entry, userId: string) =>
  entry.members.find((member) => member.user_id === userId);

/** Keeps what this device needs to let the member back in, with or without connection. */
async function rememberEntry(entry: Entry, userId: string) {
  const member = memberOf(entry, userId);
  if (!member) throw new Error("No se pudo leer tu acceso al negocio.");
  const saved = (await readLocalAuthorizations()).find((item) => item.businessId === entry.id);
  await saveLocalAuthorization({
    businessId: entry.id,
    deviceId: localDeviceId(),
    name: "Este dispositivo",
    // Nothing expires any more; the modules that still read this field are migrated later.
    expiresAt: Number.MAX_SAFE_INTEGER,
    authorizedUsers: [
      ...(saved?.authorizedUsers.filter((user) => user.id !== userId) ?? []),
      {
        id: userId,
        email: member.email,
        name: member.name ?? undefined,
        permissions: Object.fromEntries(member.permissions!.map((id) => [id, true])),
      },
    ],
    snapshot: { business: entry.business },
  });
  setLocalActiveUser(entry.id, userId);
}

export function Access({
  client,
  online,
  onEntered,
}: {
  client: ReadClient;
  online: boolean;
  onEntered: () => void;
}) {
  const [step, setStep] = useState<Step>({ at: "loading" });
  const [known, setKnown] = useState<KnownMember[]>([]);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [ownName, setOwnName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);

  useEffect(() => {
    void readKnown().then((members) => {
      setKnown(members);
      // One person here is recognized. With several, whoever comes says who they are.
      const only = members.length === 1 ? members[0] : undefined;
      if (only) setEmail(only.email);
      setStep(only?.hasPin ? { at: "door", member: only } : { at: "contact" });
    });
  }, []);

  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  // Re-enable the PIN once the wait is over.
  useEffect(() => {
    if (!lockedUntil) return;
    const timer = setTimeout(() => setLockedUntil(0), lockedUntil - Date.now());
    return () => clearTimeout(timer);
  }, [lockedUntil]);

  function go(next: Step) {
    setError("");
    setCode("");
    setPin("");
    setStep(next);
  }

  /** Runs one request at a time and shows why it failed. */
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo completar la operación.");
    }
    setBusy(false);
  }

  function send(to: string, keepPin = false) {
    if (!online) return setError("Sin conexión no podemos enviarte el código.");
    void run(async () => {
      const { error: failure } = await client.auth.signInWithOtp({
        email: to,
        options: { shouldCreateUser: true },
      });
      if (failure) throw new Error(failure.message);
      setWait(30);
      go({ at: "code", email: to, keepPin });
    });
  }

  async function enter(name = "") {
    const { data, error: failure } = await client.rpc("enter_business", { p_name: name });
    if (failure) throw new Error(failure.message);
    return data ? readBusiness(client, data) : null;
  }

  function check(token: string, to: string, keepPin: boolean) {
    if (!online) return setError("Sin conexión no podemos comprobar el código.");
    void run(async () => {
      const { data, error: failure } = await client.auth.verifyOtp({
        email: to,
        token,
        type: "email",
      });
      if (failure || !data.user) {
        setCode("");
        throw new Error("Ese código no coincide.");
      }
      const userId = data.user.id;
      await switchSession(client, userId);
      localStorage.removeItem(missesKey(userId));
      const entry = await enter();
      const pinNeeded = !keepPin && needsPin(known, userId);
      if (!entry) return go({ at: "create", email: to, userId, needsPin: pinNeeded });
      if (pinNeeded) return go({ at: "pin", email: to, userId, entry });
      await rememberEntry(entry, userId);
      onEntered();
    });
  }

  function unlock(value: string, member: KnownMember) {
    const misses = readMisses(member.id);
    // Too many guesses: prove the email again, or wait when that is not possible.
    if (misses.count >= MAX_PIN_MISSES && online) return send(member.email);
    if (misses.until > Date.now()) {
      setPin("");
      setLockedUntil(misses.until);
      return setError("Demasiados intentos. Espera un minuto.");
    }
    void run(async () => {
      if (!(await verifyLocalPin(value, [member.id]))) {
        setPin("");
        const count = misses.count + 1;
        const until = count >= MAX_PIN_MISSES && !online ? Date.now() + 60_000 : 0;
        localStorage.setItem(missesKey(member.id), JSON.stringify({ count, until }));
        if (count >= MAX_PIN_MISSES) {
          if (online) {
            setBusy(false);
            send(member.email);
            return;
          }
          setLockedUntil(until);
          throw new Error("Demasiados intentos. Espera un minuto.");
        }
        throw new Error("Ese PIN no coincide.");
      }
      localStorage.removeItem(missesKey(member.id));
      if (!online) {
        setLocalActiveUser(member.businessId, member.id);
        await switchSession(client, member.id);
        onEntered();
        return;
      }
      // The saved session ended: only a new code opens it again.
      if (!(await switchSession(client, member.id))) {
        setBusy(false);
        send(member.email, true);
        return;
      }
      const entry = await enter();
      if (!entry) {
        go({ at: "create", email: member.email, userId: member.id, needsPin: false });
        return;
      }
      await rememberEntry(entry, member.id);
      onEntered();
    });
  }

  function submitContact(event: FormEvent) {
    event.preventDefault();
    const parsed = parseEmail(email);
    if (!parsed) return setError("Escribe un correo completo.");
    const member = known.find((item) => item.email === parsed);
    if (member?.hasPin) go({ at: "door", member });
    else send(parsed);
  }

  function finish(value: string, userId: string, entry: Entry) {
    void run(async () => {
      setPin("");
      await saveLocalPin(userId, value);
      await rememberEntry(entry, userId);
      onEntered();
    });
  }

  function create(event: FormEvent, userId: string, withPin: boolean) {
    event.preventDefault();
    if (!businessName.trim()) return setError("Falta el nombre del negocio.");
    if (!ownName.trim()) return setError("Falta tu nombre.");
    if (withPin && pin.length !== 6) return setError(badPinLength);
    void run(async () => {
      const { data, error: failure } = await client.rpc("create_business", {
        p_name: businessName.trim(),
        p_member_name: ownName.trim(),
      });
      if (failure) throw new Error(failure.message);
      const entry = await readBusiness(client, data);
      if (withPin) await saveLocalPin(userId, pin);
      await rememberEntry(entry, userId);
      onEntered();
    });
  }

  function changeContact(next: string) {
    setEmail(next);
    go({ at: "contact" });
  }

  if (step.at === "loading") return null;

  const digits = (id: string, label: string, value: string, set: (next: string) => void) => ({
    id,
    label,
    value,
    onChange: (next: string) => {
      setError("");
      set(next);
    },
  });

  let title = "Entra a tu negocio";
  let shown = "";
  if (step.at === "code") {
    title = "Escribe el código";
    shown = step.email;
  } else if (step.at === "door") {
    title = firstName(step.member.name);
    shown = step.member.email;
  } else if (step.at === "pin") {
    title = firstName(memberOf(step.entry, step.userId)?.name ?? null);
    shown = step.email;
  } else if (step.at === "create") {
    title = "Crea tu negocio";
    shown = step.email;
  }

  return (
    <div className="grid min-h-svh place-items-center bg-background px-5 py-10">
      <main className="grid w-full max-w-sm gap-6">
        <p className="font-serif text-[1.25rem]">Nomos</p>
        <header>
          <h1 className="font-serif text-[2rem] leading-[1.1] font-normal tracking-[-0.02em] text-balance">
            {title}
          </h1>
          {step.at === "pin" && (
            <p className="mt-2 text-muted-foreground">{step.entry.business.name}</p>
          )}
          {shown && (
            <p className="mt-3 text-[0.875rem] wrap-anywhere text-muted-foreground">
              {step.at === "code" && "Lo enviamos a "}
              {step.at === "create" && "No encontramos una invitación para "}
              <b className="font-semibold text-foreground">{shown}</b>{" "}
              <button
                type="button"
                className="underline underline-offset-2"
                aria-label="Cambiar correo"
                // A typo is fixed; another person starts clean.
                onClick={() => changeContact(step.at === "door" ? "" : shown)}
              >
                Cambiar
              </button>
            </p>
          )}
        </header>
        {!online && (
          <p role="status" className="text-[0.8125rem] text-warn">
            Sin conexión
          </p>
        )}

        {step.at === "contact" && (
          <form className="grid gap-3" noValidate onSubmit={submitContact}>
            <TextField
              id="access-email"
              label="Correo"
              inputMode="email"
              autoComplete="username"
              autoFocus
              value={email}
              onChange={(next) => {
                setError("");
                setEmail(next);
              }}
            />
            <ErrorText>{error}</ErrorText>
            <Button type="submit" disabled={busy}>
              {busy ? "Enviando…" : "Continuar"}
            </Button>
          </form>
        )}

        {step.at === "code" && (
          <div className="grid gap-3">
            <Digits
              {...digits("access-code", "Código", code, setCode)}
              hideLabel
              autoComplete="one-time-code"
              disabled={busy}
              onDone={(token) => check(token, step.email, step.keepPin)}
            />
            <ErrorText>{error}</ErrorText>
            {busy ? (
              <p className="text-[0.8125rem] text-muted-foreground">Comprobando…</p>
            ) : wait > 0 ? (
              <p className="text-[0.8125rem] text-muted-foreground tabular-nums">
                Pedir otro en {wait} s
              </p>
            ) : (
              <Button
                type="button"
                variant="link"
                className="justify-self-start px-0"
                disabled={!online}
                onClick={() => send(step.email, step.keepPin)}
              >
                Pedir otro
              </Button>
            )}
          </div>
        )}

        {step.at === "pin" && (
          <div className="grid gap-3">
            <Digits
              {...digits("access-new-pin", "Crea tu PIN", pin, setPin)}
              secret
              disabled={busy}
              onDone={(value) => finish(value, step.userId, step.entry)}
            />
            <ErrorText>{error}</ErrorText>
          </div>
        )}

        {step.at === "door" && (
          <div className="grid gap-3">
            <Digits
              {...digits("access-pin", "Tu PIN", pin, setPin)}
              secret
              disabled={busy || lockedUntil > 0}
              onDone={(value) => unlock(value, step.member)}
            />
            <ErrorText>{error}</ErrorText>
            {online && (
              <Button
                type="button"
                variant="link"
                className="justify-self-start px-0"
                disabled={busy}
                onClick={() => send(step.member.email)}
              >
                {busy ? "Enviando…" : "Olvidé mi PIN"}
              </Button>
            )}
          </div>
        )}

        {step.at === "create" && (
          <form
            className="grid gap-3"
            noValidate
            onSubmit={(event) => create(event, step.userId, step.needsPin)}
          >
            <TextField
              id="access-business"
              label="Nombre del negocio"
              autoFocus
              maxLength={120}
              value={businessName}
              onChange={setBusinessName}
            />
            <TextField
              id="access-name"
              label="Tu nombre"
              autoComplete="name"
              maxLength={80}
              value={ownName}
              onChange={setOwnName}
            />
            {step.needsPin && (
              <Digits
                {...digits("access-own-pin", "Crea tu PIN", pin, setPin)}
                secret
                autoFocus={false}
              />
            )}
            <ErrorText>{error}</ErrorText>
            <Button type="submit" disabled={busy}>
              {busy ? "Creando…" : "Crear negocio"}
            </Button>
          </form>
        )}
      </main>
    </div>
  );
}

function ErrorText({ children }: { children: ReactNode }) {
  return children ? (
    <p role="alert" className="text-[0.8125rem] text-destructive">
      {children}
    </p>
  ) : null;
}

function TextField({
  id,
  label,
  value,
  onChange,
  ...input
}: {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  inputMode?: "email";
  autoComplete?: string;
  autoFocus?: boolean;
  maxLength?: number;
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} value={value} onChange={(event) => onChange(event.target.value)} {...input} />
    </Field>
  );
}

/** Six digits; `onDone` fires with the sixth. */
function Digits({
  id,
  label,
  value,
  onChange,
  onDone,
  hideLabel,
  secret,
  disabled,
  autoFocus = true,
  autoComplete = "off",
}: {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  onDone?: (value: string) => void;
  hideLabel?: boolean;
  secret?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  autoComplete?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  // Disabling drops the focus: after a wrong code, type again without tapping the field.
  useEffect(() => {
    if (autoFocus && !disabled) input.current?.focus();
  }, [autoFocus, disabled]);
  return (
    <Field>
      <FieldLabel htmlFor={id} className={hideLabel ? "sr-only" : undefined}>
        {label}
      </FieldLabel>
      <Input
        ref={input}
        id={id}
        type={secret ? "password" : "text"}
        inputMode="numeric"
        autoComplete={autoComplete}
        disabled={disabled}
        className="h-14 text-center text-[1.75rem] tracking-[0.5em] tabular-nums"
        value={value}
        onChange={(event) => {
          // No maxLength: it would cut a code pasted as «123 456».
          const next = event.target.value.replace(/\D/g, "").slice(0, 6);
          onChange(next);
          if (next.length === 6) onDone?.(next);
        }}
      />
    </Field>
  );
}
