# Evidencia — Ticket 22

**Entorno:** Supabase local, Chromium/Playwright como simulador, un negocio USD con Pedidos e Inventario activos, un producto de venta por cantidad y existencias unitarias.

**Recorridos de interfaz:** `pnpm exec playwright test e2e/controlled-inventory.spec.ts --project=chromium --project=chromium-mobile --project=webkit-mobile`. En los tres perfiles se creó un producto controlado, se registraron dos unidades, se distribuyó el cupo al celular, se vendieron dos unidades pendientes y se entregaron. Se comprobó que el cupo pasó de 2 reservadas a 0 disponibles y 0 reservadas, y que offline el control deshabilitó otra venta. Captura: [cupo agotado en el simulador](cupo-agotado-simulador.png).

**Reglas backend:** `pnpm test:backend` incluye `controlled finished goods reserve per device and consume only on delivery` y `splitting a controlled sale moves its reservation without duplicating it`. Se validó asignación manual entre dos celulares, rechazo al exceder el cupo propio, consumo directo ya entregado idempotente, reserva de pendientes, entrega parcial y traslado parcial a otra cuenta conservando una sola reserva.

**Resultado:** reservar no descuenta existencias; cada entrega o venta ya entregada consume una unidad una vez. Las cantidades por importe no se controlan. Los cupos se distribuyen solo conectado y cada celular consulta su propio remanente. Los tres perfiles son emulaciones de navegador (Chromium escritorio, Pixel 7 emulado y iPhone 17/WebKit); ninguno es un equipo físico.

**Conciliación física:** una persona con `inventory.adjust` registra un sobrante contado con cantidad y motivo; el servidor suma existencias y solo el cupo del celular que hace el ajuste. Los reintentos con el mismo identificador no duplican el efecto. El recorrido de merma/devolución incluye también este ajuste: [evidencia del ticket 24](../24/README.md).
