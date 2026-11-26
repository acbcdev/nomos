# Evidencia — Ticket 24

**Entorno:** Supabase local, Chromium/Playwright como simulador, negocio USD con Pedidos, Inventario, Gastos y Notas.

**Recorridos de interfaz:** `pnpm exec playwright test e2e/controlled-inventory.spec.ts e2e/recipe-consumption.spec.ts e2e/inventory-exceptions.spec.ts --project=chromium --project=chromium-mobile --project=webkit-mobile` — 9 de 9 pasaron. El flujo de excepciones concedió el permiso específico, registró una compra con cantidad y costo conocidos, la vinculó con un gasto, distribuyó cupos, concilió un sobrante contado, registró una merma y repuso una unidad de producto entregada que volvió físicamente. Captura: [merma y devolución en el simulador](merma-y-devolucion-simulador.png).

**Reglas backend:** `pnpm test:backend` incluye `inventory loss, physical returns and reactivation counts preserve stock without refunds`. Comprueba idempotencia de merma, devolución limitada a unidades entregadas, cancelación de una venta parcialmente entregada liberando solo su reserva, consumo ya hecho que permanece consumido y reactivación bloqueada hasta registrar conteos físicos por artículo.

**Reconexión y flujo integrado:** `pnpm exec playwright test e2e/inventory-reconnection-orders.spec.ts --project=chromium --workers=1` — 1 de 1 pasó. Dos contextos de la misma cuenta usan IDs de dispositivo distintos; añaden entradas offline y sincronizan A→B y luego B→A. El saldo converge en 250 g. Después, el mismo escenario registra una compra y su gasto, crea y vincula una receta, reserva y consume tres porciones (100 g exactos), vende producto controlado y registra una merma más una devolución física; verifica que queda una unidad disponible sin reembolso. Captura: [reconexión y flujo integrado en el simulador](reconexion-inventario-ambos-ordenes.png). La secuencia integrada se ejecuta después de ambos órdenes de sincronización; no duplica el flujo completo para cada orden ni simula una respuesta de red perdida durante esas operaciones.

**Configuración pendiente:** `e2e/inventory.spec.ts` también verifica que un celular no puede desactivar Inventario mientras conserve una entrada local pendiente. La protección cubre las operaciones de este celular; un equipo perdido u operaciones pendientes en otro dispositivo siguen dependiendo de la revisión y recuperación autorizadas del servidor.

**Límite de evidencia:** Chromium escritorio, Pixel 7 emulado y iPhone 17/WebKit son emulaciones de navegador. No equivalen a equipos físicos, aceptación del responsable del negocio ni validación técnica física; esos resultados permanecen pendientes.
