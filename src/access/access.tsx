import { Button } from "@/components/ui/button";
import type { ReadClient } from "@/sync/read-business";
import { memberOf } from "./access-entry";
import { Digits, ErrorText, TextField } from "./access-fields";
import { useAccess } from "./use-access";

const firstName = (name: string | null) => (name ? `Hola, ${name.split(" ")[0]}` : "Hola");

// The front door: enter with an email and a code. Only a device shared by several members asks for a PIN.
export function Access(input: { client: ReadClient; online: boolean; onEntered: () => void }) {
  const { online } = input;
  const {
    step,
    email,
    setEmail,
    code,
    setCode,
    pin,
    setPin,
    ownName,
    setOwnName,
    businessName,
    setBusinessName,
    error,
    setError,
    busy,
    wait,
    locked,
    send,
    check,
    unlock,
    submitContact,
    finish,
    create,
    changeContact,
  } = useAccess(input);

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
              disabled={busy || locked}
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
