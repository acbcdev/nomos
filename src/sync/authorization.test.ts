import { expect, test } from "vitest";
import { canDeviceWrite, hasDeviceQuotaRemaining } from "./authorization";

test("una autorización vencida conserva consulta pero ya no permite nuevas operaciones", () => {
  const authorization = { canWrite: true, expiresAt: 60_000 };
  expect(canDeviceWrite(authorization, 59_999)).toBe(true);
  expect(canDeviceWrite(authorization, 60_000)).toBe(false);
  expect(canDeviceWrite({ ...authorization, canWrite: false }, 59_999)).toBe(false);
  expect(canDeviceWrite(null, 1)).toBe(false);
});

test("el cupo de prueba limita las operaciones nuevas del mismo dispositivo", () => {
  expect(hasDeviceQuotaRemaining(4, 5)).toBe(true);
  expect(hasDeviceQuotaRemaining(5, 5)).toBe(false);
});
