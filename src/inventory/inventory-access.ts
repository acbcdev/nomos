import type { InventoryData } from "./use-inventory";

export function canRecordEntries(data: InventoryData) {
  const { authorization, actor } = data;
  return Boolean(
    data.permissions?.["inventory.write"] &&
    authorization?.status === "authorized" &&
    !data.authorizationExpired &&
    authorization.authorizedUsers.find((person) => person.id === actor)?.permissions[
      "inventory.write"
    ],
  );
}

export function canAdjust(data: InventoryData) {
  return Boolean(
    data.authorization?.authorizedUsers.find((person) => person.id === data.actor)?.permissions[
      "inventory.adjust"
    ],
  );
}

export function isReady(data: InventoryData) {
  return (
    !data.loading &&
    !data.loadError &&
    !data.offlineSnapshotMissing &&
    Boolean(data.business?.enabled_modules.includes("inventario")) &&
    Boolean(data.permissions?.["inventory.write"])
  );
}
