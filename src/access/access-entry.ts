import {
  localDeviceId,
  localPinExists,
  readLocalAuthorizations,
  saveLocalAuthorization,
  setLocalActiveUser,
} from "@/devices/local-authorization";
import type { BusinessCopy } from "@/sync/read-business";

/** A member who already entered on this device. */
export type KnownMember = {
  id: string;
  email: string;
  name: string | null;
  businessId: string;
  hasPin: boolean;
};

export const MAX_PIN_MISSES = 5;
export const missesKey = (userId: string) => `nomos-pin-misses:${userId}`;
export const readMisses = (userId: string) =>
  JSON.parse(localStorage.getItem(missesKey(userId)) ?? '{"count":0,"until":0}') as {
    count: number;
    until: number;
  };

export async function readKnown() {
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
export const needsPin = (known: KnownMember[], userId: string) =>
  known.some((member) => member.id !== userId || member.hasPin);

export const memberOf = (entry: BusinessCopy, userId: string) =>
  entry.members.find((member) => member.user_id === userId);

/** Keeps what this device needs to let the member back in, with or without connection. */
export async function rememberEntry(entry: BusinessCopy, userId: string) {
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
