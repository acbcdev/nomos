import type { BackendClient } from "@/business/business-types";

/** Methods a business accepts besides cash. They are confirmed by hand and never enter the drawer. */
export const otherMethods = [
  ["nequi", "Nequi"],
  ["breb", "Bre-B"],
  ["tarjeta", "Tarjeta"],
] as const;
export type OtherMethod = (typeof otherMethods)[number][0];
export type PaymentSettings = { methods: OtherMethod[]; nequi: string; breb: string };
export type PaymentVia = { method: OtherMethod; reference: string };
export const cashOnly: PaymentSettings = { methods: [], nequi: "", breb: "" };

export const methodLabel = (method: string) =>
  otherMethods.find(([id]) => id === method)?.[1] ?? "Efectivo";

export function howToCheck(method: OtherMethod, settings: PaymentSettings) {
  if (method === "nequi")
    return `Comprueba en la app de Nequi que llegó${settings.nequi ? ` a ${settings.nequi}` : ""}.`;
  if (method === "breb")
    return `Comprueba en el banco que llegó${settings.breb ? ` a la llave ${settings.breb}` : ""}.`;
  return "Comprueba el comprobante del datáfono.";
}

/** Cash only when the settings cannot be read, so charging never depends on them. */
export async function readPaymentSettings(
  client: BackendClient,
  businessId: string,
): Promise<PaymentSettings> {
  try {
    const { data, error } = await client.rpc("get_business_payment_settings", {
      p_business_id: businessId,
    });
    const settings = data as PaymentSettings | null;
    return error || !Array.isArray(settings?.methods) ? cashOnly : settings;
  } catch {
    return cashOnly;
  }
}
