import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database-types.ts";

/** Any client, whatever schema it is typed against. */
type Authenticated = Pick<SupabaseClient, "auth">;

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
export async function switchSession(client: Authenticated, userId: string) {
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
  client: Authenticated,
  askForCode = () => window.location.assign("/entrar"),
) {
  const userId = localStorage.getItem(pendingKey);
  if (!userId || !navigator.onLine) return;
  if (await switchSession(client, userId)) return;
  await client.auth.signOut({ scope: "local" });
  askForCode();
}

export async function getSession(client: Authenticated) {
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  return data.session;
}
