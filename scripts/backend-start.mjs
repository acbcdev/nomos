import { spawnSync } from "node:child_process";

// CLI startup includes server keys in its final summary: keep all output off the terminal.
console.log("Starting isolated local Supabase project nomos-mvp (ports 553xx)…");
const result = spawnSync("pnpm", ["exec", "supabase", "start"], {
  encoding: "utf8",
  maxBuffer: 20 * 1024 * 1024,
  env: { ...process.env, SUPABASE_INTERNAL_IMAGE_REGISTRY: "ghcr.io" },
});
if (result.status !== 0) {
  const redact = (value) =>
    value
      .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "[redacted JWT]")
      .replace(/sb_(?:secret|publishable)_[A-Za-z0-9_-]+/g, "[redacted key]")
      .replace(/(postgres(?:ql)?:\/\/)[^@\s]+@/g, "$1[redacted]@");
  console.error(redact(result.stderr || "Supabase could not start."));
  process.exit(result.status ?? 1);
}
console.log("Supabase ready: http://127.0.0.1:55321. Keys were not printed.");
