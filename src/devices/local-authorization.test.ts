import "fake-indexeddb/auto";
import { expect, test } from "vitest";
import {
  readLocalAuthorizations,
  saveLocalAuthorization,
  saveLocalPin,
  verifyLocalPin,
} from "./local-authorization";

test("guarda la autorización en este celular y conserva un PIN local con hash", async () => {
  const userId = crypto.randomUUID();
  const authorization = {
    businessId: crypto.randomUUID(),
    deviceId: crypto.randomUUID(),
    name: "Mostrador",
    expiresAt: Date.now() + 60_000,
    authorizedUsers: [
      { id: userId, email: "persona@example.test", permissions: { "orders.write": true } },
    ],
    snapshot: { currency: "COP" },
  };
  await saveLocalAuthorization(authorization);
  await saveLocalPin(userId, "042681");
  expect(await readLocalAuthorizations()).toContainEqual(authorization);
  expect(await verifyLocalPin("000000", [userId])).toBeNull();
  expect(await verifyLocalPin("042681", [userId])).toBe(userId);
  await expect(saveLocalPin(userId, "123")).rejects.toThrow("seis dígitos");
});
