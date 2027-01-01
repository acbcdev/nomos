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

type Charge = {
  p_operation_id: string;
  p_business_id: string;
  p_device_id: string;
  p_actor_id: string;
  p_account_id: string;
  p_recorded_at: string;
};

/** Charges the whole account: with the cash received, or by another method for the exact total. */
export function chargeAccount(
  client: BackendClient,
  charge: Charge,
  receivedMinor: string,
  via?: PaymentVia,
) {
  return via
    ? client.rpc("pay_business_account_by_method", {
        ...charge,
        p_method: via.method,
        p_reference: via.reference,
      })
    : client.rpc("pay_business_account", { ...charge, p_received: receivedMinor });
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
