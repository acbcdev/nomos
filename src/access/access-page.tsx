import { createBackendClient } from "@/backend/client";
import type { ReadClient } from "@/sync/read-business";
import { useOnline } from "@/lib/use-online";
import { getLocalActiveUser, readLocalAuthorizations } from "@/devices/local-authorization";
import { Access } from "./access";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
const client = url && key ? (createBackendClient(url, key) as unknown as ReadClient) : null;

/** Whether someone is already working on this device. */
export async function hasEntered() {
  return (await readLocalAuthorizations()).some((saved) => getLocalActiveUser(saved.businessId));
}

/** Without `onEntered` it goes to Inicio. */
export function AccessPage({
  onEntered = () => window.location.assign("/"),
}: {
  onEntered?: () => void;
}) {
  const online = useOnline();
  if (!client) return <p className="p-6">Falta la configuración de conexión.</p>;
  return <Access client={client} online={online} onEntered={onEntered} />;
}
