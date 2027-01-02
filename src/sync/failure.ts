/** What a person reads when a request never reached the server: the browser's own words say nothing to them. */
export const unreachable = "Sin conexión con el servidor.";

/** The reason to show for a failed request; `status` 0 means it never got an answer. */
export function reasonOf(error: { message: string }, status: number | undefined) {
  return status === 0 ? unreachable : error.message;
}
