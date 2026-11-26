# Evidencia — Ticket 24

**Entorno:** Supabase local, Chromium/Playwright como simulador, negocio USD con Pedidos, Inventario y Gastos.

**Recorridos de interfaz:** `pnpm exec playwright test e2e/controlled-inventory.spec.ts e2e/recipe-consumption.spec.ts e2e/inventory-exceptions.spec.ts --project=chromium --project=chromium-mobile --project=webkit-mobile` — 9 de 9 pasaron. El flujo de excepciones concedió el permiso específico, registró una compra con cantidad y costo conocidos, la vinculó con un gasto, distribuyó cupos, concilió un sobrante contado, registró una merma y repuso una unidad de producto entregada que volvió físicamente. Captura: [merma y devolución en el simulador](merma-y-devolucion-simulador.png).

**Reglas backend:** `pnpm test:backend` incluye `inventory loss, physical returns and reactivation counts preserve stock without refunds`. Comprueba idempotencia de merma, devolución limitada a unidades entregadas, cancelación de una venta parcialmente entregada liberando solo su reserva, consumo ya hecho que permanece consumido y reactivación bloqueada hasta registrar conteos físicos por artículo.

**Límite de evidencia:** los tres perfiles (Chromium escritorio, Pixel 7 emulado y iPhone 17/WebKit) son emulaciones de navegador. No equivalen a reconexiones de equipos aislados en ambos órdenes, aceptación del responsable del negocio ni validación técnica física; esos resultados permanecen pendientes.
