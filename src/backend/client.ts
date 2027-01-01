import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "./database-types.ts";

// Match Postgres char_length, which counts Unicode code points rather than UTF-16 units.
export const testOperationSchema = z
  .strictObject({
    operationId: z.uuid(),
    businessId: z.uuid(),
    body: z.strictObject({
      label: z.string().refine((label) => {
        const length = Array.from(label).length;
        return length >= 1 && length <= 200;
      }, "La etiqueta requiere entre 1 y 200 caracteres."),
      attachmentPath: z.string().optional(),
      originUserId: z.uuid().optional(),
      originDeviceId: z.string().min(8).max(120).optional(),
      reportedCreatedAt: z.iso.datetime().optional(),
    }),
  })
  .superRefine((operation, context) => {
    const originFields = [
      operation.body.originUserId,
      operation.body.originDeviceId,
      operation.body.reportedCreatedAt,
    ];
    if (originFields.some(Boolean) && !originFields.every(Boolean)) {
      context.addIssue({
        code: "custom",
        path: ["body"],
        message: "La persona, el celular y la hora de origen deben ir juntos.",
      });
    }
    if (
      operation.body.attachmentPath &&
      operation.body.attachmentPath !== `${operation.businessId}/${operation.operationId}`
    ) {
      context.addIssue({
        code: "custom",
        path: ["body", "attachmentPath"],
        message: "El archivo debe pertenecer a esta operación.",
      });
    }
  });
export type TestOperation = z.infer<typeof testOperationSchema>;

/** A member who entered offline and whose session still has to be activated. */
const pendingKey = "nomos-pending-member";
const sessionKey = (userId: string) => `nomos-session:${userId}`;

// Pass only the public key. Authentication + server RLS determine business access.
export function createBackendClient(url: string, publicKey: string) {
  const client = createClient<Database>(url, publicKey);
  // Refresh tokens rotate, so the latest pair of every member is kept.
  client.auth.onAuthStateChange((_event, session) => {
    if (!session) return;
    const { access_token, refresh_token } = session;
    localStorage.setItem(
      sessionKey(session.user.id),
      JSON.stringify({ access_token, refresh_token }),
    );
  });
  window.addEventListener("online", () => void applyPendingSession(client));
  void applyPendingSession(client);
  return client;
}

/**
 * Makes the session that of the member who entered, so the server applies their permissions.
 * False when this device holds no usable session for them and a code is needed.
 */
export async function switchSession(client: SupabaseClient<Database>, userId: string) {
  localStorage.removeItem(pendingKey);
  const { data } = await client.auth.getSession();
  if (data.session?.user.id === userId) return true;
  const saved = localStorage.getItem(sessionKey(userId));
  if (saved) {
    const { error } = await client.auth.setSession(
      JSON.parse(saved) as { access_token: string; refresh_token: string },
    );
    if (!error) return true;
  }
  // Without connection it is checked again later.
  if (!navigator.onLine) localStorage.setItem(pendingKey, userId);
  return false;
}

/** Activates a pending session, or closes the other member's one and asks for a code. */
export async function applyPendingSession(
  client: SupabaseClient<Database>,
  askForCode = () => window.location.assign("/entrar"),
) {
  const userId = localStorage.getItem(pendingKey);
  if (!userId || !navigator.onLine) return;
  if (await switchSession(client, userId)) return;
  await client.auth.signOut({ scope: "local" });
  askForCode();
}

export async function getSession(client: SupabaseClient<Database>) {
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  return data.session;
}

export async function saveTestOperation(
  client: SupabaseClient<Database>,
  input: unknown,
): Promise<TestOperation> {
  const operation = testOperationSchema.parse(input);
  const { data, error } = await client.rpc("create_test_operation", {
    p_operation_id: operation.operationId,
    p_business_id: operation.businessId,
    p_body: operation.body,
  });
  if (error) throw error;
  return testOperationSchema.parse({
    operationId: data.operation_id,
    businessId: data.business_id,
    body: data.body,
  });
}

export async function readTestOperations(
  client: SupabaseClient<Database>,
  businessId: string,
): Promise<TestOperation[]> {
  const { data, error } = await client
    .from("test_operations")
    .select("operation_id,business_id,body")
    .eq("business_id", businessId);
  if (error) throw error;
  return data.map((row) =>
    testOperationSchema.parse({
      operationId: row.operation_id,
      businessId: row.business_id,
      body: row.body,
    }),
  );
}
