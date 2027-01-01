# Nomos

Gestión modular de la operación de un negocio y su equipo. La base actual muestra una pantalla mínima; los siguientes tickets incorporan identidad visual, persistencia y backend.

## Requisitos e instalación

Usar Node.js 24 (verificado con 24.16.0) y pnpm 12.16.1. `packageManager` fija la versión de pnpm y `pnpm-lock.yaml` conserva las dependencias resueltas.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
```

En Linux, instalar también las dependencias del sistema que requiera Playwright (`pnpm exec playwright install --with-deps chromium`).

## Comandos

| Comando | Resultado |
| --- | --- |
| `pnpm dev` | Inicia Vite para desarrollo; muestra la URL local. |
| `pnpm dev:demo` | Abre la app con un negocio de ejemplo y una base temporal en memoria; no usa `.env.local` ni sale del equipo. Entrar con `demo@nomos.test` y `123456`. `DEMO_LATENCY=300` simula una red lenta (ms) y `DEMO_PORT` cambia el puerto. |
| `pnpm lint` | Ejecuta Oxlint. |
| `pnpm typecheck` | Comprueba tipos de aplicación, pruebas y configuración con TypeScript estricto. |
| `pnpm test` | Ejecuta Vitest; admite pruebas de reglas e integración. |
| `pnpm test:watch` | Ejecuta Vitest en modo continuo. |
| `pnpm build` | Comprueba tipos y genera `dist/`. |
| `pnpm preview` | Sirve la compilación de `dist/` para revisión local. |
| `pnpm test:e2e` | Compila la app y la recorre con Playwright contra la base temporal de la demo. Sin WebKit instalado, añadir `--project=chromium --project=chromium-mobile`, como en CI. |
| `pnpm check` | Ejecuta lint, tipos, Vitest, compilación y navegador. |

Las pruebas de navegador inician su propio servidor de la compilación en `localhost:4173` (`PLAYWRIGHT_PORT` lo cambia); ese puerto debe estar libre. Cada prueba crea su propio negocio con `e2e/fixtures/business.ts`. Las capturas y trazas de fallo quedan en `test-results/` (no versionado).

## Pruebas y alcance

`src/App.test.tsx` verifica la pantalla de inicio mediante su interfaz accesible con Testing Library y jsdom. `e2e/startup.spec.ts` verifica el arranque desde el HTML público, el idioma, el título y la pantalla visible sin errores de ejecución. La configuración de Vitest permite añadir pruebas de reglas en `src/**/*.test.ts` cuando existan reglas del negocio; este ticket no inventa una para demostrar el framework.

La emulación de tamaño de celular no acredita funcionamiento en dispositivos físicos. Esa evidencia corresponde a la puerta de viabilidad del ticket 06.

Ver [tickets de implementación](.scratch/mvp-implementacion/README.md), [glosario](GLOSSARY.md) y [evidencia del ticket 01](.scratch/mvp-implementacion/evidence/01/README.md).

El backend es Supabase hospedado: copiar `.env.example` a `.env.local` con la URL y la clave pública del proyecto. El esquema vive en `supabase/migrations` y se aplica con `pnpm exec supabase db push --linked`. Las migraciones se numeran a mano (`00_initial.sql`, `01_…`); no se usa `supabase migration new`.
