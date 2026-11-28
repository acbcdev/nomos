import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/backend/database.types";
import { saveLocalAuthorization } from "./local-auth";
import type { LocalDeviceAuthorization } from "./local-auth";

export async function refreshDeviceAuthorization(
  client: SupabaseClient<Database>,
  authorization: LocalDeviceAuthorization,
) {
  const { data, error } = await client.rpc("get_business_device_authorization", {
    p_business_id: authorization.businessId,
    p_device_id: authorization.deviceId,
  });
  const { data: authorizationId, error: authorizationIdError } = await client.rpc(
    "get_business_device_authorization_id",
    {
      p_business_id: authorization.businessId,
      p_device_id: authorization.deviceId,
    },
  );
  if (authorizationIdError) throw authorizationIdError;
  if (error) throw error;
  const current = data[0];
  if (!current) return null;

  const { data: currentSnapshot, error: snapshotError } = await client.rpc(
    "get_business_device_snapshot",
    {
      p_business_id: authorization.businessId,
      p_device_id: authorization.deviceId,
    },
  );
  if (snapshotError) throw snapshotError;
  const snapshot = currentSnapshot as { revision: number; snapshot: Record<string, unknown> };

  const updated = {
    ...authorization,
    authorizationId,
    status: current.status as LocalDeviceAuthorization["status"],
    configurationRevision: snapshot.revision,
    snapshot: snapshot.snapshot,
    authorizedUsers: authorization.authorizedUsers.map((person) => ({
      ...person,
      permissions:
        (snapshot.snapshot.members as Record<string, Record<string, boolean>>)[person.id] ?? {},
    })),
  };
  await saveLocalAuthorization(updated);
  if (current.status === "revoked" && !current.acknowledged_at) {
    const { error: acknowledgeError } = await client.rpc("acknowledge_business_device_revocation", {
      p_business_id: authorization.businessId,
      p_device_id: authorization.deviceId,
    });
    if (acknowledgeError) throw acknowledgeError;
  }
  return updated;
}
