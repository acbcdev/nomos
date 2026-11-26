# Evidencia — Ticket 24

**Entorno:** Supabase local, Chromium/Playwright como simulador, negocio USD con Pedidos, Inventario y Gastos.

**Recorridos de interfaz:** `pnpm exec playwright test e2e/controlled-inventory.spec.ts e2e/recipe-consumption.spec.ts e2e/inventory-exceptions.spec.ts --project=chromium --project=chromium-mobile --project=webkit-mobile` — 9 de 9 pasaron. El flujo de excepciones concedió el permiso específico, registró una compra con cantidad y costo conocidos, la vinculó con un gasto, distribuyó cupos, concilió un sobrante contado, registró una merma y repuso una unidad de producto entregada que volvió físicamente. Captura: [merma y devolución en el simulador](merma-y-devolucion-simulador.png).

**Reglas backend:** `pnpm test:backend` incluye `inventory loss, physical returns and reactivation counts preserve stock without refunds`. Comprueba idempotencia de merma, devolución limitada a unidades entregadas, cancelación de una venta parcialmente entregada liberando solo su reserva, consumo ya hecho que permanece consumido y reactivación bloqueada hasta registrar conteos físicos por artículo.

**Reconexión:** `pnpm exec playwright test e2e/inventory-reconnection-orders.spec.ts --project=chromium --workers=1` — 1 de 1 pasó. Dos contextos con la misma cuenta agregaron entradas offline y sincronizaron primero A→B y luego B→A; ambos terminaron en 250 g, sin perder ni duplicar movimientos. Captura: [reconexión de inventario en ambos órdenes](reconexion-inventario-ambos-ordenes.png). Esto demuestra el orden de sincronización de entradas de inventario, no el flujo integrado completo de compra, gasto, receta, venta y excepción.

**Configuración pendiente:** `e2e/inventory.spec.ts` también verifica que un celular no puede desactivar Inventario mientras conserve una entrada local pendiente. La protección cubre las operaciones de este celular; un equipo perdido u operaciones pendientes en otro dispositivo siguen dependiendo de la revisión y recuperación autorizadas del servidor.

**Límite de evidencia:** Chromium escritorio, Pixel 7 emulado y iPhone 17/WebKit son emulaciones de navegador. No equivalen a equipos físicos, aceptación del responsable del negocio ni validación técnica física; esos resultados permanecen pendientes.
