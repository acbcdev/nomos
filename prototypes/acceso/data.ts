import { useEffect, useState } from "react";
import { parseEmail } from "../equipo/data";

// Acceso: the front door. Direction of UI-REDESIGN.md §8 (people first, NOT final):
// - Enter with an invited email plus a code; no password. Phones come later: they need a paid channel.
// - Whether someone was invited is said only AFTER the code proves the contact is theirs.
// - The email IS the identity: nobody picks a name from a list or declares who else enters here.
//   If that contact already entered here it asks for the PIN; if not, it sends a code.
// - Everyone creates a PIN on the first entry, so a shared device and a personal one work the same way.
// - PIN = 6 digits, local (src/devices/local-auth.ts). It works offline until the saved access expires.
export const DEMO_CODE = "123456";
export const DEMO_PIN = "111111";

export type Person = {
  id: string;
  name: string | null; // null: invited, has not said their name yet
  invited?: string; // the name written in the invitation
  contact: string;
  areas: string[];
  pin?: string;
};
const everything = ["Mesas", "Encargos", "Inventario", "Gastos", "Notas", "Configuración"];
const p = (id: string, name: string | null, contact: string, areas: string[]) => ({
  id,
  name,
  contact,
  areas,
});
const directory: Person[] = [
  p("camila", "Camila Gómez", "camila@cafelaurel.co", everything),
  p("laura", "Laura Peña", "laura.pena@gmail.com", ["Mesas", "Encargos"]),
  p("mateo", "Mateo Silva", "mateo.silva@outlook.com", ["Mesas", "Encargos"]),
  {
    ...p("nueva", null, "sofia.leon@gmail.com", ["Mesas", "Encargos"]),
    invited: "Sofía León",
  },
];
const here = (...ids: string[]) =>
  directory.filter(({ id }) => ids.includes(id)).map((x) => ({ ...x, pin: DEMO_PIN }));

export type Step = "contact" | "code" | "welcome" | "noinvite" | "door" | "in";
type Start = {
  step: Step;
  people?: Person[];
  who?: string;
  contact?: string;
  error?: string;
  typed?: string; // what was typed before the miss
  offline?: boolean;
  expired?: boolean;
};
const three = here("camila", "laura", "mateo");
const long = {
  ...here("mateo")[0],
  name: "María Fernanda de los Ángeles Castañeda Rodríguez",
  contact: "mariafernanda.castaneda.rodriguez@distribucioneslaurel.com",
};
const NEW = "sofia.leon@gmail.com";
const badContact = "Escribe un correo completo.";
const badCode = "Ese código no coincide.";
const badPin = "Ese PIN no coincide.";
const newOffline = "Sin conexión no podemos enviarte el código.";
export const scenes: readonly (readonly [string, Start])[] = [
  ["primera vez", { step: "contact" }],
  ["código", { step: "code", contact: NEW }],
  ["cód. errado", { step: "code", contact: NEW, error: badCode, typed: "123465" }],
  ["dato errado", { step: "contact", contact: "sofia.leon@", error: badContact }],
  ["bienvenida", { step: "welcome", contact: NEW, who: "nueva" }],
  ["sin invitar", { step: "noinvite", contact: "sofialeon.arte@outlook.com" }],
  ["regreso", { step: "door", people: here("camila"), who: "camila" }],
  ["compartido", { step: "contact", people: three }],
  ["PIN errado", { step: "door", people: three, who: "laura", error: badPin, typed: "111112" }],
  ["texto largo", { step: "door", people: [long], who: long.id }],
  ["sin red", { step: "door", people: three, who: "mateo", offline: true }],
  [
    "nuevo s/red",
    { step: "contact", people: three, contact: NEW, offline: true, error: newOffline },
  ],
  ["vencido", { step: "door", people: three, who: "laura", offline: true, expired: true }],
];

export type Acceso = ReturnType<typeof useAcceso>;
export function useAcceso(start: Start, online: boolean) {
  const [step, setStep] = useState<Step>(start.step);
  const [people, setPeople] = useState<Person[]>(start.people ?? []); // who has entered here
  const [who, setWho] = useState<string | null>(start.who ?? null);
  const [contact, setContact] = useState(start.contact ?? "");
  const [error, setError] = useState(start.error ?? "");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(start.step === "code" ? 30 : 0);
  const [business, setBusiness] = useState("Café Laurel");
  const [me, setMe] = useState<Person | null>(null);
  // Focus moves only after the person acts, so the picker's keys keep working on a fresh mount.
  const [moved, setMoved] = useState(false);

  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const known = directory.find((x) => x.contact === contact) ?? null;
  const person = people.find((x) => x.id === who) ?? (step === "welcome" ? known : null);
  const blocked = !!start.expired && !online;

  function go(next: Step, id: string | null = who) {
    setMoved(true);
    setError("");
    setStep(next);
    setWho(id);
  }
  function later(then: () => void) {
    setBusy(true);
    setError("");
    setTimeout(() => {
      setBusy(false);
      then();
    }, 600);
  }
  function send(to: string) {
    if (busy) return;
    if (!online) return setError(newOffline);
    later(() => {
      setContact(to);
      setWait(30);
      go("code");
    });
  }
  function enter(x: Person) {
    setMe(x);
    go("in", x.id);
  }

  return {
    step,
    people,
    person,
    contact,
    error,
    typed: start.typed && step === start.step ? start.typed : "",
    busy,
    wait,
    business,
    me,
    moved,
    online,
    blocked,
    clearError: () => setError(""),
    other: () => {
      setContact("");
      go("contact", null);
    },
    // Known here: PIN, with or without connection. New here: a code.
    next(raw: string) {
      if (busy) return;
      setMoved(true);
      const email = parseEmail(raw);
      if (!email) return setError(badContact);
      const match = people.find((x) => x.contact === email);
      if (match) return go("door", match.id);
      if (!online) return setError(newOffline);
      send(email);
    },
    send,
    check(code: string) {
      if (busy) return;
      setMoved(true);
      if (!online) return setError("Sin conexión no podemos comprobar el código.");
      later(() => {
        if (code !== DEMO_CODE) return setError(badCode);
        const match = people.find((x) => x.contact === contact) ?? known;
        go(match ? "welcome" : "noinvite", match?.id ?? null);
      });
    },
    unlock(pin: string) {
      setMoved(true);
      if (!person || blocked) return;
      if (person.pin !== pin) return setError(badPin);
      enter(person);
    },
    // End of a first entry (or of recovering a PIN).
    finish(name: string, pin: string) {
      if (!person) return;
      const next = { ...person, name: name.trim(), pin };
      setPeople((all) => [...all.filter((x) => x.id !== next.id), next]);
      enter(next);
    },
    create(name: string, bizName: string, pin: string) {
      if (!online) return setError("Sin conexión no puedes crear un negocio.");
      const next = {
        ...p("owner", name.trim(), contact, everything),
        pin,
      };
      later(() => {
        setBusiness(bizName.trim());
        setPeople([next]);
        enter(next);
      });
    },
    // One person here: straight to their PIN. Several: whoever comes says who they are.
    leave() {
      setMe(null);
      setContact("");
      if (people.length === 1) go("door", people[0].id);
      else go("contact", null);
    },
  };
}

export const first = (x: Person | null) => x?.name?.split(" ")[0] ?? "";
export const initials = (name: string) =>
  name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0])
    .join("");

// Verified contact, no business behind it: wait for the invitation or start one.
export function useNoInvite(a: Acceso) {
  const [name, setName] = useState("");
  const [biz, setBiz] = useState("");
  const [pin, setPin] = useState("");
  const [tried, setTried] = useState(false);
  return {
    name,
    setName,
    biz,
    setBiz,
    pin,
    setPin,
    nameError: tried && !name.trim() ? "Falta tu nombre." : "",
    bizError: tried && !biz.trim() ? "Falta el nombre del negocio." : "",
    pinError: tried && pin.length < 6 ? "El PIN lleva seis números." : "",
    submit: () =>
      name.trim() && biz.trim() && pin.length === 6 ? a.create(name, biz, pin) : setTried(true),
  };
}
