import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import { switchSession } from "@/backend/client";
import { saveLocalPin, setLocalActiveUser, verifyLocalPin } from "@/devices/local-authorization";
import { readBusiness, type BusinessCopy, type ReadClient } from "@/sync/read-business";
import {
  MAX_PIN_MISSES,
  missesKey,
  needsPin,
  readKnown,
  readMisses,
  rememberEntry,
  type KnownMember,
} from "./access-entry";

type Step =
  | { at: "loading" }
  | { at: "contact" }
  /** `keepPin`: the PIN was right and only the session had ended. */
  | { at: "code"; email: string; keepPin: boolean }
  | { at: "pin"; email: string; userId: string; entry: BusinessCopy }
  | { at: "create"; email: string; userId: string; needsPin: boolean }
  | { at: "door"; member: KnownMember };

const badPinLength = "El PIN lleva seis números.";
const parseEmail = (raw: string) => z.email().safeParse(raw.trim().toLowerCase()).data;

/** The steps to enter the business: where the member is, what they typed and what each step sends. */
export function useAccess({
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

  function finish(value: string, userId: string, entry: BusinessCopy) {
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

  return {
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
    /** Seconds left to ask for another code. */
    wait,
    locked: lockedUntil > 0,
    send,
    check,
    unlock,
    submitContact,
    finish,
    create,
    changeContact,
  };
}
