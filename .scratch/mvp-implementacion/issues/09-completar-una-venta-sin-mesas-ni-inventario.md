# 09: Completar una venta sin Mesas ni Inventario

**What to build:** Completar por controles directos una venta de mostrador o para llevar, desde abrir caja hasta entregar, cobrar en efectivo y consultar su recibo, también sin conexión.

**Blocked by:** [08: Preparar celulares y sesiones para operar offline](08-preparar-celulares-y-sesiones-para-operar-offline.md).

**Status:** resolved

**Etapa:** 2. Venta completa por controles.

## Criterios de aceptación

- [x] Abrir caja con conexión, registrar fondo inicial y celulares participantes autorizados; los cobros posteriores requieren caja abierta y permiso.
- [x] Crear una cuenta sin mesa, consultar catálogo y precios y registrar productos por cantidad o importe; vender «2000 de pan» no exige unidades físicas.
- [x] Respetar cobro antes o después y registro por preparar o ya entregado; este corte no exige cola de preparación y distingue pago, servicio y sincronización.
- [x] Cobrar el total completo en efectivo, mediante efectivo exacto o recibido con cambio; recibido insuficiente no confirma. Para 8000 recibido 10000, caja recibe neto 8000.
- [x] Guardar localmente un cobro mantiene la cuenta pagada aunque falte sincronizar; repetir confirmación o envío no repite cobro ni movimiento.
- [x] Obtener y reemitir recibo interno con negocio, cobro, fecha, responsable, productos, total, recibido y cambio, conservando importes originales.
- [x] Una cuenta pagada conserva sus productos; nuevos consumos crean otra cuenta vinculada. Una cuenta totalmente cancelada sin cobro termina con motivo sin cobro de cero.
- [x] El flujo cumple exactitud monetaria, permisos, persistencia y sincronización manual y conserva la identidad visual aprobada.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Turno y flujos manuales](../../mvp/issues/02-turno-y-flujos-manuales.md).
- [Cobros, recibos y cierre](../../mvp/issues/04-cobros-recibos-y-cierre.md).
- [Colaboración y cupos offline](../../mvp/issues/05-autoridad-y-cupos-offline.md).
- [Configuración internacional](../../mvp/issues/07-configuracion-internacional.md).
- [Navegación, chat y controles](../../mvp/issues/11-navegacion-chat-y-controles.md).

## Comments

### Recorrido conectado y offline — 25 de noviembre de 2026

El flujo conectado y offline cubre caja, cuentas de mostrador y para llevar, productos por importe o cantidad, efectivo exacto o recibido, cambio, entregas, recibos y cancelación sin cobro. Cada cuenta conserva el modo de efectivo y el momento de cobro configurado para su tipo de atención. El backend rechaza cobro insuficiente, entrega antes del pago cuando la regla es «antes de entregar», cobro antes de completar la entrega cuando la regla es «después de entregar», personas o celulares sin permiso y operaciones incompatibles; IDs idempotentes protegen los reintentos. El importe total guardado por pago es el efectivo neto que corresponde a su caja; el recibo conserva efectivo recibido y cambio.

La cola local persiste cuenta, productos, entrega y pago en IndexedDB. La sincronización se inicia manualmente, procesa operaciones en orden, conserva el mismo ID al reintentar y se detiene ante el primer fallo para no saltar dependencias. En Chromium, la prueba preparó la PWA, guardó una venta sin conexión, recargó y recuperó el recibo y las tres operaciones pendientes; luego sincronizó y comprobó un recibo confirmado sin duplicar el cobro.

Verificación: `pnpm backend:reset && pnpm test:backend` (9 pruebas backend); `pnpm check` (lint, typecheck, 13 pruebas Vitest, compilación y E2E: 27 aprobados, 3 omitidos); `pnpm test:e2e e2e/business-setup.spec.ts --project=chromium` (incluida recarga offline y sincronización manual). Entorno: Node 24.16.0, pnpm 12.16.1, Vite 8.3.8, Supabase CLI 3.4.0, Playwright 1.65.1 y Chromium.

## Answer

La pantalla `/ventas` registra apertura de caja, cuentas sin mesa y productos del catálogo por cantidad o importe. La configuración del negocio define cobro exacto o con cambio y, por separado, si mostrador y para llevar cobran antes o después de entregar. El backend conserva esos valores en cada cuenta y comprueba los permisos, el celular participante, efectivo suficiente, pago y servicio.

Ventas sin conexión guardan la cuenta, líneas, entregas, cobro y recibo interno localmente. El recibo indica que el pago está pendiente de sincronizar; la persona elige «Sincronizar ahora» para enviar la cola en orden. Los IDs de operación son idempotentes y un error detiene el envío antes de operaciones dependientes. El pago guarda el total neto atribuible a caja junto al efectivo recibido y el cambio.

Capturas: [recibo offline pendiente](../evidence/09/venta-offline-pendiente.png) y [recibo sincronizado](../evidence/09/venta-sincronizada.png). Esta verificación usa Chromium y la simulación de desconexión de Playwright; no afirma pruebas con dispositivos físicos.
