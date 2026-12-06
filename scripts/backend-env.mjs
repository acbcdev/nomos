import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
const result = spawnSync("pnpm", ["exec", "supabase", "status", "--output", "json"], {
  encoding: "utf8",
});
if (result.status !== 0) throw new Error("Start nomos-mvp first with pnpm backend:start");
const local = JSON.parse(result.stdout);
if (local.API_URL !== "http://127.0.0.1:55321") throw new Error("Unexpected local project");
writeFileSync(
  ".env.local",
  `VITE_SUPABASE_URL=${local.API_URL}\nVITE_SUPABASE_PUBLISHABLE_KEY=${local.ANON_KEY}\nVITE_ANONYMOUS_TEST_MODE=true\n`,
  { mode: 0o600 },
);
console.log("Wrote only browser-safe URL and public key to ignored .env.local.");
