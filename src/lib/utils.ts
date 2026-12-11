export { cn } from "cn";

// React Compiler bails on components whose functions contain `throw`, `finally`,
// or `?.`/`??`/ternaries inside try/catch. Keep the try out here instead.
export async function attempt(run: () => Promise<unknown>): Promise<{ cause: unknown } | null> {
  try {
    await run();
    return null;
  } catch (cause) {
    return { cause };
  }
}

// Handler-only clock. Calling Date.now() inside a component body trips React Compiler's
// purity check even when it only runs in event handlers. Never call this during render.
export const now = () => Date.now();
