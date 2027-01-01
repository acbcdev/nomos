import { fileURLToPath } from "node:url";
import { defineConfig, mergeConfig } from "vite";
import base from "../vite.config.ts";
import { demoBackend } from "./demo-backend.ts";

const port = Number(process.env.DEMO_PORT ?? 5199);

// Set here, over any .env file: the demo must never reach the hosted project.
process.env.VITE_SUPABASE_URL = `http://localhost:${port}`;
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = "demo";

export default mergeConfig(
  base,
  defineConfig({
    root: fileURLToPath(new URL("..", import.meta.url)),
    server: { port, strictPort: true },
    preview: { port, strictPort: true },
    plugins: [demoBackend()],
  }),
);
