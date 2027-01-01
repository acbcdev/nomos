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

// Pass only the public key. Authentication + server RLS determine business access.
export function createBackendClient(url: string, publicKey: string) {
  return createClient<Database>(url, publicKey);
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
