export type DeviceAuthorization = { canWrite: boolean; expiresAt: number };

export function canDeviceWrite(authorization: DeviceAuthorization | null, now: number): boolean {
  return Boolean(authorization?.canWrite && authorization.expiresAt > now);
}

export function hasDeviceQuotaRemaining(used: number, allowance: number): boolean {
  return used < allowance;
}
