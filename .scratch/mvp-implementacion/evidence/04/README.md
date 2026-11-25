# 04 — Backend, identidad y aislamiento

Seams confirmados por el usuario: API real autenticada de Supabase (Auth + PostgREST/RPC) y Storage privado real. Se incluyen ataques directos por identificador, escritura directa que omite Zod y denegaciones sin sesión. SQL es la autoridad; el cliente solo aporta tipado y validación temprana.

Entorno aislado: proyecto local `nomos-mvp`, API 55321, Postgres 55322, shadow 55320 e inspector Edge 18084. Los contenedores del proyecto preexistente `supabase` no se utilizan ni se modifican.

## Preparación y regresión inicial

- Node24.16.0, pnpm12.16.1, Docker29.4.3; Supabase CLI3.4.0, JS2.119.2, Zod4.6.7.
- `pnpm lint && pnpm typecheck && pnpm test && pnpm build`: exit0, una prueba de inicio pasa; build Vite8.3.8.
- `pnpm exec playwright test --config playwright.backend.local.ts`: exit0, dos pruebas de inicio pasan (Chromium escritorio y Pixel7 emulado), servidor temporal4184. La configuración temporal solo sustituyó4173 por4184 y se retiró.
- Primer `pnpm test:backend`: exit1 porque el proyecto aún descargaba imágenes. Este fallo de infraestructura NO se cuenta como rojo de comportamiento.
- El registro ECR dejó tres descargas pendientes tras varios minutos. El mismo PostgREST16.6 se descargó desde el espejo oficialGHCR; se cambió `backend:start` a `SUPABASE_INTERNAL_IMAGE_REGISTRY=ghcr.io`, conservando las versiones de CLI. Solo se terminaron los procesos propios de descarga/inicio; los contenedores previos no se tocaron.

Registro funcional pendiente de completar.
