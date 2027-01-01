import { useCallback, useEffect, useRef, useState } from "react";
import { createBackendClient, getSession } from "@/backend/client";
import type { Permission } from "@/business/permissions";
import { getLocalActiveUser, readLocalAuthorizations } from "@/devices/local-authorization";
import { useOnline } from "@/lib/use-online";
import {
  applyNow as applyOperationNow,
  outbox,
  type NewOperation,
  type Operations,
  type PendingOperation,
} from "./outbox";
import { receipts } from "./receipts";
import { readBusiness, savedBusiness, type BusinessCopy, type ReadClient } from "./read-business";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const client = url && key ? (createBackendClient(url, key) as unknown as ReadClient) : null;

export type Member = { userId: string; businessId: string };
/** What this device knows: the last copy read and what this member has recorded since. */
export type BusinessState = { copy: BusinessCopy; pending: PendingOperation[] };

const messageOf = (cause: unknown) =>
  cause instanceof Error ? cause.message : "No se pudo completar la operación.";

/** Who works on this device: the open session, or whoever entered with their PIN. */
async function findMember(backend: ReadClient): Promise<Member | null> {
  const local = (await readLocalAuthorizations()).flatMap((entry) => {
    const userId = getLocalActiveUser(entry.businessId);
    return userId ? [{ userId, businessId: entry.businessId }] : [];
  });
  const session = await getSession(backend).catch(() => null);
  return local.find((entry) => entry.userId === session?.user.id) ?? local[0] ?? null;
}

/**
 * The business as this device holds it, and the only way the screens write to it.
 * Recording finishes as soon as the operation is saved here; sending and reading again go on behind,
 * once for everything recorded meanwhile, and when the connection returns. What the server rejects stays in `pending` with its error.
 */
export function useBusiness() {
  const [member, setMember] = useState<Member | null>(null);
  const [state, setState] = useState<BusinessState | null>(null);
  const [loading, setLoading] = useState(Boolean(client));
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const isOnline = useOnline();
  const latest = useRef<BusinessState | null>(null);
  const who = useRef<Member | null>(null);
  const turn = useRef<Promise<unknown>>(Promise.resolve());
  const running = useRef<Promise<boolean> | null>(null);

  /** Changes what the device holds and shows it. One at a time: a late one never shows an older copy. */
  const change = useCallback((task: () => Promise<BusinessCopy | void>) => {
    const next = turn.current.then(async () => {
      const copy = (await task()) ?? latest.current?.copy;
      if (!who.current || !copy) return;
      const pending = await outbox.pending(who.current.businessId, who.current.userId);
      latest.current = { copy, pending };
      setState(latest.current);
    });
    turn.current = next.catch(() => {});
    return next;
  }, []);

  /** Sends what is pending, reads the business again and only then forgets what was sent. */
  const sync = useCallback((): Promise<boolean> => {
    async function run(backend: ReadClient, { businessId, userId }: Member) {
      for (;;) {
        await outbox.send(backend, businessId, userId);
        const recorded = await outbox.pending(businessId, userId);
        const sent = recorded.filter((item) => item.sent);
        const held = recorded.filter((item) => !item.sent).map((item) => item.id);
        await receipts.send(backend, businessId, userId, held);
        const copy = await readBusiness(backend, businessId);
        await change(async () => {
          await outbox.settle(sent.map((item) => item.id));
          return copy;
        });
        // Recorded while this was on its way: it goes in the next round.
        if (!latest.current?.pending.some((item) => !item.sent && !item.error)) return;
      }
    }
    if (running.current) return running.current;
    if (!client || !who.current) return Promise.resolve(false);
    setSyncing(true);
    running.current = run(client, who.current)
      .then(
        () => (setError(""), true),
        async (cause: unknown) => {
          // Some may have been sent or rejected before the failure.
          await change(async () => {}).catch(() => {});
          const waiting = latest.current?.pending.some((item) => !item.sent && !item.error);
          setError(
            `${waiting ? "Guardado en este celular, sin enviar" : "No se pudo actualizar"}: ${messageOf(cause)}`,
          );
          return false;
        },
      )
      .finally(() => {
        running.current = null;
        setSyncing(false);
      });
    return running.current;
  }, [change]);

  useEffect(() => {
    if (!client) return;
    const backend = client;
    let alive = true;
    void (async () => {
      const found = await findMember(backend);
      if (!found || !alive) return;
      who.current = found;
      setMember(found);
      await change(async () => savedBusiness(found.userId));
      if (!alive) return;
      // The saved copy is enough to work with; the fresh one replaces it when it arrives.
      if (latest.current) setLoading(false);
      if (navigator.onLine) await sync();
    })()
      .catch((cause: unknown) => {
        if (alive) setError(messageOf(cause));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [change, sync]);

  // What was recorded without connection leaves as soon as it is back.
  useEffect(() => {
    const send = () => void sync();
    window.addEventListener("online", send);
    return () => window.removeEventListener("online", send);
  }, [sync]);

  /** Saves several operations together, in order, and sends them in one go. Returns their ids. */
  const recordAll = useCallback(
    async (operations: NewOperation[]): Promise<string[]> => {
      const current = who.current;
      if (!current || !latest.current) return [];
      let ids: string[] = [];
      await change(async () => {
        ids = await outbox.recordAll(current.businessId, current.userId, operations);
      });
      // A round that is already sending may have passed these by; it looks again before finishing.
      if (navigator.onLine) void sync();
      return ids;
    },
    [change, sync],
  );

  /** Saves one operation here and returns its id, which is also the id of the row it creates. */
  const record = useCallback(
    async <Type extends keyof Operations>(
      type: Type,
      data: Operations[Type],
    ): Promise<string | null> =>
      (await recordAll([{ type, data } as unknown as NewOperation]))[0] ?? null,
    [recordAll],
  );

  /** For what only makes sense with connection. Returns why it was rejected, or null. */
  const applyNow = useCallback(
    async <Type extends keyof Operations>(type: Type, data: Operations[Type]) => {
      if (!client || !who.current) return "Entra a tu negocio para continuar.";
      const failure = await applyOperationNow(client, who.current.businessId, type, data);
      if (failure) return failure;
      // One that was already reading may have missed the change.
      await running.current;
      await sync();
      return null;
    },
    [sync],
  );

  const discard = useCallback(
    (id: string) =>
      change(async () => {
        await outbox.discard(id);
        await receipts.forget(id);
      }),
    [change],
  );

  const me = state?.copy.members.find((entry) => entry.user_id === member?.userId) ?? null;
  return {
    member,
    me,
    can: (permission: Permission) => Boolean(me?.permissions.includes(permission)),
    copy: state?.copy ?? null,
    pending: state?.pending ?? [],
    /** The same as `copy` and `pending`, without waiting for the next render. */
    latest: useCallback(() => latest.current, []),
    loading,
    syncing,
    isOnline,
    error,
    record,
    recordAll,
    applyNow,
    sync,
    discard,
  };
}
