---
name: verify
description: Comprobar src/sync y supabase/migrations contra Postgres y PostgREST reales, en local y sin tocar el proyecto hospedado.
---

`.env.local` apunta al Supabase hospedado: no escribir ahí. No hace falta Docker.

1. **Postgres temporal:** `initdb` + `pg_ctl` en un directorio temporal y un puerto libre. Antes de `00_initial.sql`, crear los roles `anon`, `authenticated` y `authenticator`, y simular `auth.users`, `auth.sessions`, `auth.uid()`, `auth.jwt()`, `storage.buckets`, `storage.objects` y `storage.foldername()`.
2. **PostgREST:** binario de las versiones de GitHub, con `db-max-rows = 1000`. En macOS: `DYLD_LIBRARY_PATH=/opt/homebrew/lib/postgresql@17`.
3. **Pasarela con Bun:** sirve `/rest/v1/*` hacia PostgREST y `/auth/v1/token` con un JWT HS256 propio. Ahí se simulan los fallos: respuesta perdida, 502, 429.
4. **Navegador:** Vite con configuración propia (`configFile: false`, `cacheDir` y `envDir` temporales) y una página que importa `@/sync/*`. Playwright Chromium da IndexedDB real y `setOffline`.

Casos que los mocks de Vitest no ven: el estado HTTP que PostgREST da a cada `errcode`, la paginación de `recipes` y `recipe_ingredients` con más de 1000 filas, y una sesión vencida sin conexión.
