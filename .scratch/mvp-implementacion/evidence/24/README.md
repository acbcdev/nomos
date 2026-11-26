# Evidencia — Ticket 24

**Entorno:** Supabase local, Chromium/Playwright como simulador, negocio USD con Pedidos, Inventario, Gastos y Notas.

**Recorridos de interfaz:** La suite completa `pnpm check` ejecutó los recorridos de producto controlado, receta, pérdida y devolución en Chromium, Pixel 7 y WebKit móvil. La matriz confirma permiso específico, compra con cantidad y costo conocidos, vínculo con gasto, distribución de cupos, sobrante contado, merma y reposición solo del producto que volvió físicamente. La prueba de receta guarda la vinculación, desactiva Notas y verifica que el pedido aún consume los ingredientes. Captura: [merma y devolución en el simulador](merma-y-devolucion-simulador.png).

**Reglas backend:** `pnpm test:backend` incluye `inventory loss, physical returns and reactivation counts preserve stock without refunds`. Comprueba idempotencia de merma, devolución limitada a unidades entregadas, cancelación de una venta parcialmente entregada liberando solo su reserva, consumo ya hecho que permanece consumido y reactivación bloqueada hasta registrar conteos físicos por artículo.

**Reconexión y flujo integrado:** `pnpm exec playwright test e2e/inventory-reconnection-orders.spec.ts --project=chromium --project=chromium-mobile --project=webkit-mobile --workers=1` — 6 de 6 pasaron. Cada perfil ejecuta dos escenarios completos: uno inicia la reconexión A→B y otro B→A; cada escenario conserva IDs distintos para los celulares, sincroniza entradas offline en ambos órdenes y confirma la convergencia en 250 g. El recorrido integrado registra la compra y su gasto, crea y vincula una receta, reserva y consume tres porciones (100 g exactos), vende producto controlado y registra una merma más una devolución física; verifica que queda una unidad disponible sin reembolso. Captura: [reconexión y flujo integrado en el simulador](reconexion-inventario-ambos-ordenes.png). No se simula una respuesta de red perdida durante estas operaciones.

**Configuración pendiente:** `e2e/inventory.spec.ts` también verifica que un celular no puede desactivar Inventario mientras conserve una entrada local pendiente. La protección cubre las operaciones de este celular; un equipo perdido u operaciones pendientes en otro dispositivo siguen dependiendo de la revisión y recuperación autorizadas del servidor.

**Límite de evidencia:** Chromium escritorio, Pixel 7 emulado y iPhone 17/WebKit son emulaciones de navegador. No equivalen a equipos físicos, aceptación del responsable del negocio ni validación técnica física; esos resultados permanecen pendientes.
