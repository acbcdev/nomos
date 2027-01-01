import Dexie, { type Table } from "dexie";
import { forgetFrame } from "@/business/remembered-frame";

export type LocalDeviceAuthorization = {
  businessId: string;
  deviceId: string;
  authorizationId?: string;
  name: string;
  expiresAt: number;
  configurationRevision?: number;
  status?: "authorized" | "revoked" | "lost";
  authorizedUsers: {
    id: string;
    email: string;
    name?: string;
    permissions: Record<string, boolean>;
  }[];
  snapshot: Record<string, unknown>;
};
type StoredPin = { userId: string; salt: string; digest: string };

const database = new Dexie("nomos-device-access");
database.version(1).stores({ authorizations: "&businessId", pins: "&userId" });
const authorizations: Table<LocalDeviceAuthorization, string> = database.table("authorizations");
const pins: Table<StoredPin, string> = database.table("pins");

function toHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
function fromHex(hex: string) {
  return new Uint8Array(hex.match(/.{2}/g)?.map((byte) => Number.parseInt(byte, 16)) ?? []);
}

async function digestPin(pin: string, salt: Uint8Array) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, [
    "deriveBits",
  ]);
  const digest = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: salt.buffer as ArrayBuffer, iterations: 210_000, hash: "SHA-256" },
    key,
    256,
  );
  return toHex(new Uint8Array(digest));
}

export function localDeviceId() {
  const storageKey = "nomos-sync-device-id";
  let id = localStorage.getItem(storageKey);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(storageKey, id);
  }
  return id;
}

export async function saveLocalAuthorization(authorization: LocalDeviceAuthorization) {
  await authorizations.put(authorization);
}

export async function readLocalAuthorizations() {
  return authorizations.toArray();
}

export async function saveLocalPin(userId: string, pin: string) {
  if (!/^\d{6}$/.test(pin)) throw new Error("El PIN debe tener seis dígitos.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  await pins.put({ userId, salt: toHex(salt), digest: await digestPin(pin, salt) });
}

export async function verifyLocalPin(pin: string, userIds: string[]) {
  if (!/^\d{6}$/.test(pin)) return null;
  for (const userId of userIds) {
    const stored = await pins.get(userId);
    if (stored && (await digestPin(pin, fromHex(stored.salt))) === stored.digest) return userId;
  }
  return null;
}

export async function localPinExists(userId: string) {
  return Boolean(await pins.get(userId));
}

export function setLocalActiveUser(businessId: string, userId: string | null) {
  const key = `nomos-local-session:${businessId}`;
  if (localStorage.getItem(key) !== userId) forgetFrame();
  if (userId) localStorage.setItem(key, userId);
  else localStorage.removeItem(key);
}

export function getLocalActiveUser(businessId: string) {
  return localStorage.getItem(`nomos-local-session:${businessId}`);
}
