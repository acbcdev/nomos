import { spawnSync } from "node:child_process";

// Read only this project's status in memory. Never forward server keys to tests/browser.
const status = spawnSync("pnpm", ["exec", "supabase", "status", "--output", "json"], {
  encoding: "utf8",
});
if (status.status !== 0) {
  console.error("Start nomos-mvp first with pnpm backend:start.");
  process.exit(1);
}
const local = JSON.parse(status.stdout);
if (local.API_URL !== "http://127.0.0.1:55321")
  throw new Error("Unexpected backend; refusing to run fixtures");
const result = spawnSync("node", ["--test", "backend/isolation.test.ts"], {
  stdio: "inherit",
  env: { ...process.env, NOMOS_TEST_URL: local.API_URL, NOMOS_TEST_PUBLIC_KEY: local.ANON_KEY },
});
process.exit(result.status ?? 1);
