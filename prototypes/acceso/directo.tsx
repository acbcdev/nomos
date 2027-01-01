import { useState } from "react";
import { first, useNoInvite, type Acceso } from "./data";
import { Digits, Notice, Resend, TextField, usePin } from "./parts";

// Directo: one bare screen. Once the contact is settled it stops being a field: it reads as text in
// the header, and the only field on screen is the one still missing (code or PIN).
function Code({ a }: { a: Acceso }) {
  const [code, setCode] = useState(a.typed);
  return (
    <Digits
      id="d-code"
      label="Código"
      hideLabel
      code
      value={code}
      onChange={(v) => {
        setCode(v);
        if (a.error) a.clearError();
      }}
      onDone={a.check}
      error={a.error}
      disabled={a.busy}
      focus={a.moved}
      action={a.busy ? <span className="a-help">Comprobando…</span> : <Resend a={a} />}
    />
  );
}

function NewPin({ a, name }: { a: Acceso; name: string }) {
  const [pin, setPin] = useState("");
  const [tried, setTried] = useState(false);
  return (
    <form
      className="d-group"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (pin.length === 6) a.finish(name, pin);
        else setTried(true);
      }}
    >
      <Digits
        id="d-newpin"
        label="Crea tu PIN"
        value={pin}
        onChange={setPin}
        error={tried && pin.length < 6 ? "El PIN lleva seis números." : ""}
        focus={a.moved}
      />
      <button className="n-primary a-wide">Entrar</button>
    </form>
  );
}

function Pin({ a }: { a: Acceso }) {
  const pin = usePin(a);
  return (
    <Digits
      id="d-pin"
      label="Tu PIN"
      secret
      {...pin}
      error={a.error}
      disabled={a.blocked}
      focus={a.moved}
      action={
        a.online && (
          <button
            type="button"
            className="a-link"
            disabled={a.busy}
            onClick={() => a.send(a.person!.contact)}
          >
            {a.busy ? "Enviando…" : "Olvidé mi PIN"}
          </button>
        )
      }
    />
  );
}

function Create({ a }: { a: Acceso }) {
  const n = useNoInvite(a);
  return (
    <form
      className="d-group"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        n.submit();
      }}
    >
      <TextField
        id="d-biz"
        label="Nombre del negocio"
        maxLength={120}
        value={n.biz}
        onChange={n.setBiz}
        error={n.bizError}
        focus
      />
      <TextField
        id="d-own"
        label="Tu nombre"
        autoComplete="name"
        maxLength={80}
        value={n.name}
        onChange={n.setName}
        error={n.nameError || a.error}
      />
      <Digits
        id="d-ownpin"
        label="Crea tu PIN"
        value={n.pin}
        onChange={n.setPin}
        error={n.pinError}
      />
      <button className="n-primary a-wide" disabled={a.busy}>
        {a.busy ? "Creando…" : "Crear negocio"}
      </button>
    </form>
  );
}

export function Directo({ a }: { a: Acceso }) {
  const [value, setValue] = useState(a.contact);
  const [creating, setCreating] = useState(false);
  const { step, person } = a;
  const name = person?.name ?? person?.invited ?? "";
  const hello = `Hola, ${person?.name ? first(person) : name.split(" ")[0]}`;
  const asking = step === "contact";
  const shown = person?.contact ?? a.contact;

  let title = "Entra a tu negocio";
  if (step === "code") title = "Escribe el código";
  if (step === "door" || step === "welcome") title = hello;
  if (step === "noinvite") title = creating ? "Crea tu negocio" : "No encontramos tu invitación";
  const lost = step === "noinvite" && !creating; // here changing the contact is the main action
  function change(next: string) {
    setValue(next);
    setCreating(false);
    a.other();
  }

  return (
    <div className="d-page">
      <p className="s-wordmark">Nomos</p>
      <main className="d-group">
        <header>
          <h1 className="a-title">{title}</h1>
          {step === "welcome" && <p className="a-lede">{a.business}</p>}
          {!asking && (
            <p className="d-who">
              {step === "code" && "Lo enviamos a "}
              <b>{shown}</b>
              {!lost && (
                <button
                  type="button"
                  className="a-link"
                  aria-label="Cambiar correo"
                  // a typo is fixed; another person starts clean
                  onClick={() => change(step === "door" ? "" : shown)}
                >
                  Cambiar
                </button>
              )}
            </p>
          )}
        </header>
        {!(asking && a.error) && <Notice a={a} />}
        {asking ? (
          <form
            className="d-group"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              a.next(value);
            }}
          >
            <TextField
              id="d-contact"
              label="Correo"
              inputMode="email"
              autoComplete="username"
              value={value}
              onChange={(v) => {
                setValue(v);
                a.clearError();
              }}
              error={a.error}
              focus={a.moved}
            />
            <button className="n-primary a-wide" disabled={a.busy}>
              {a.busy ? "Enviando…" : "Continuar"}
            </button>
          </form>
        ) : (
          <div key={step} className="d-reveal">
            {step === "code" && <Code a={a} />}
            {step === "welcome" && <NewPin a={a} name={name} />}
            {step === "door" && <Pin a={a} />}
            {lost && (
              <div className="d-choices">
                <button type="button" className="n-primary a-wide" onClick={() => change("")}>
                  Usar otro correo
                </button>
                <button type="button" className="n-button a-wide" onClick={() => setCreating(true)}>
                  Crear un negocio
                </button>
              </div>
            )}
            {step === "noinvite" && creating && <Create a={a} />}
          </div>
        )}
      </main>
    </div>
  );
}
