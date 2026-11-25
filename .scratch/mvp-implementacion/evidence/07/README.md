# Ticket 07 — negocio, equipo y catálogo

Captura de la interfaz configurada por el recorrido E2E en Chromium:

- [Configuración del negocio, equipo y catálogo](configuracion-catalogo.png)
- Recorrido reproducible: `pnpm exec playwright test e2e/business-setup.spec.ts --project=chromium`
- Suite completa: `PLAYWRIGHT_PORT=4184 pnpm check` — 27 E2E aprobadas, 3 omitidas por matriz; 11 pruebas unitarias.
- Backend: `pnpm backend:reset && pnpm test:backend` — 9 aprobadas.
- Versiones: Node 24.16.0, pnpm 12.16.1, Vite 8.3.8, Supabase CLI 3.4.0, Playwright 1.65.1.

La desactivación de módulos está bloqueada hasta que el ticket 08 permita revisar pendientes de dispositivos preparados. La moneda queda protegida tras `first_amount_at`; el ticket 09 conectará ese bloqueo con la primera operación monetaria real.
