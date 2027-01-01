import type { NewOperation } from "./outbox";

export type ActionResult = { ok: boolean; message: string };

/** Saves on this device what will be sent later, and says how it went. */
export async function keep(
  recordAll: (operations: NewOperation[]) => Promise<string[]>,
  operations: NewOperation[],
  message: string,
): Promise<ActionResult> {
  try {
    const saved = await recordAll(operations);
    if (!saved.length) return { ok: false, message: "Entra a tu negocio para continuar." };
  } catch {
    return { ok: false, message: "No se pudo guardar en este celular." };
  }
  // What is still unsent shows in the connection status.
  return { ok: true, message };
}
