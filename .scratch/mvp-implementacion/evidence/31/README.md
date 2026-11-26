# Evidencia parcial — Ticket 31

## Matriz ejecutada

| Flujo | Chromium escritorio | Pixel 7 emulado (Chromium) | iPhone 17 emulado (WebKit) |
| --- | --- | --- | --- |
| Producto terminado controlado, cupo agotado y venta bloqueada offline | Pasó | Pasó | Pasó |
| Receta versionada, reserva y consumo | Pasó | Pasó | Pasó |
| Receta guardada consumida con Notas desactivado | Pasó | Pasó | Pasó |
| Permiso, compra vinculada, sobrante contado, merma y devolución física | Pasó | Pasó | Pasó |
| Flujo integrado iniciado tras reconectar A→B | Pasó | Pasó | Pasó |
| Flujo integrado iniciado tras reconectar B→A | Pasó | Pasó | Pasó |
| Dos cobros offline contra cuenta compartida y conciliación como dos movimientos físicos | Pasó | Pasó | Pasó |
| Reembolsos offline duplicados, revisión y cierre incompleto por celular perdido | Pasó | Pasó | Pasó |
| Operación offline posterior a revocación, revisada y aceptada para sincronizar | Pasó | Pasó | Pasó |
| Venta integral, recibo, reembolso, corrección, revisión de reloj y cierre | Pasó | Pasó | Pasó |
| Reinicio del navegador y actualización de PWA con operaciones pendientes | Pasó | Pasó | Pasó |
| Cambio entre dos personas con pendientes atribuidos a cada PIN | Pasó | Pasó | Pasó |
| Vencimiento sintético conserva pendientes y oculta el formulario de escritura | Pasó | Pasó | Pasó |
| Vencimiento real del turno por margen de 12 h y tope de 72 h | Pasó | Pasó | Pasó |

La corrida final de `pnpm check` pasó lint (con advertencias), typecheck, 25 pruebas unitarias, build y E2E: 90 pasaron y 0 se omitieron. El reinicio/actualización de la PWA con operaciones pendientes ahora corre en Chromium escritorio, Pixel 7 emulado (Chromium móvil) y iPhone 17 emulado (WebKit móvil). Se ampliaron seis recorridos de negocio —Gastos y adjuntos, Inventario, Notas, costos de receta, cuentas de mesa y vínculo gasto/compra— a los tres perfiles. El cambio entre dos personas, la sonda sintética de vencimiento y la expiración real del turno también pasaron en los tres perfiles. Ambos órdenes de reconexión pasaron en los tres perfiles, incluido el cierre de ambos contextos WebKit. `pnpm test:backend` pasó 19/19.

Evidencia de recorridos: [ticket 22](../22/README.md), [ticket 23](../23/README.md) y [ticket 24](../24/README.md).

Cobertura complementaria de modalidades: cobro antes/después y preparación activada/desactivada pasaron en los tres perfiles ([resultado](cobro-configurado.txt)). Capturas de cobro antes de entregar: [Chromium](cobro-antes-entrega-chromium.png), [Pixel 7 emulado](cobro-antes-entrega-chromium-mobile.png), [iPhone 17/WebKit emulado](cobro-antes-entrega-webkit-mobile.png). Capturas sin cola de preparación: [Chromium](venta-sin-seguimiento-chromium.png), [Pixel 7 emulado](venta-sin-seguimiento-chromium-mobile.png), [iPhone 17/WebKit emulado](venta-sin-seguimiento-webkit-mobile.png).

La integración con Pedidos, Mesas, Inventario, Gastos y Notas activos pasó en ambos órdenes de reconexión y los tres perfiles en la matriz focalizada registrada ([resultado](reconexion-mesas-inventario.txt)) y en la corrida final completa. Se repitió cinco veces el orden A→B de WebKit móvil después de sincronizar el llenado de Gastos con su carga inicial. Las seis capturas separan cada orden y perfil.

La conciliación de dos cobros físicos, los reembolsos duplicados, la operación posterior a revocación y el cierre incompleto por celular perdido pasaron en los tres perfiles ([comandos y resultados](conflictos-pago-reembolso.txt)). Las capturas separan cada perfil para cobros, revocación, cierre pendiente y resolución del reembolso duplicado.

El cambio entre dos personas conserva las operaciones locales atribuidas a cada PIN. La sonda sintética de 30 minutos conserva pendientes y oculta los controles de escritura al vencer; por separado, la autorización real del turno vence según el margen configurado de 12 horas y respeta el tope de 72 horas. Una entrada de Inventario offline intentada después del vencimiento se rechaza y no queda pendiente ([comandos y resultados](persona-y-vencimiento.txt)).

El flujo integral de venta por controles también pasó en los tres perfiles: configuración, efectivo exacto, recibo, corrección, reembolso, venta offline, movimiento de caja con hora dudosa y revisión, cierre, cuenta que continúa al siguiente turno y cobro posterior ([comando y resultados](flujo-integral-venta-cierre.txt)). Las capturas finales separan los perfiles.

El recorrido de Gastos con comprobante pendiente pasó en los tres perfiles. La ampliación encontró que WebKit fallaba al persistir este `Blob` en IndexedDB; los adjuntos ahora se guardan como metadatos y bytes `ArrayBuffer`, y se reconstruyen al sincronizar. La prueba verifica que sobreviven una recarga offline y la posterior carga privada. Los borradores `Blob` ya existentes conservan compatibilidad de sincronización.

La cobertura de módulos incluye ejecución independiente de Inventario sin Pedidos (`e2e/inventory.spec.ts`) y de Notas sin Pedidos, Gastos o Inventario (`e2e/notes.spec.ts`); Pedidos sin Mesas ni Inventario (`sells takeout without a preparation queue`, en `e2e/service-movements.spec.ts`); Pedidos + Mesas sin Inventario (`e2e/table-accounts.spec.ts`); Pedidos + Inventario sin Mesas (`e2e/controlled-inventory.spec.ts`); y los cinco módulos juntos en la reconexión anterior. Ventas por importe, cobros, recibos, reembolsos y cierres están en `e2e/business-setup.spec.ts`, cuentas compartidas en `e2e/table-accounts.spec.ts` y entregas parciales en `e2e/service-movements.spec.ts`. La prueba integral de venta pasó en los tres perfiles. Esto completa el criterio de cobertura de módulos y modalidades; no completa la matriz de conflictos, rendimiento ni aceptación.

## Límites y pendientes

- El usuario autorizó explícitamente usar estos perfiles como sustituto del hardware físico para esta validación. Son emulaciones de navegador; no se probaron equipos físicos Android/iPhone ni sistemas operativos nativos.
- Hay cobertura automatizada complementaria de tickets anteriores, pero no equivale a la matriz integrada completa de este ticket:
  - [Sincronización](../../issues/05-construir-el-recorrido-minimo-de-sincronizacion.md) cubre fallos de envío y recepción, pérdida simulada de respuesta tras guardar, reintento manual, archivos pendientes y autorización vencida. Véase `e2e/sync.spec.ts`.
  - [Persistencia local](../../evidence/03/README.md) cubre reapertura, reinicio de Chromium, actualización de la PWA, un error de escritura de IndexedDB y recuperación posterior. Véanse `e2e/local.spec.ts`, `e2e/local-update.spec.ts` y `src/local/storage.test.ts`.
  - `e2e/account-payment-conflicts.spec.ts`, `e2e/refund-review.spec.ts` y `e2e/unverified-operations.spec.ts` cubren en Chromium escritorio, Pixel 7 emulado y iPhone 17/WebKit emulado dos cobros físicos en aislamiento, reembolsos duplicados, operaciones posteriores a revocación, revisión de dos movimientos físicos y cierre incompleto por celular perdido ([resultado](conflictos-pago-reembolso.txt)). `backend/isolation.test.ts` agrega cobertura de aislamiento del backend. No prueban todas las combinaciones ni todos los puntos del criterio de conflictos.
  - Los tickets [09](../../evidence/09/README.md), [22](../22/README.md), [23](../23/README.md) y [24](../24/README.md) aportan recorridos de venta, cuentas, entregas parciales, inventario y recetas, algunos con módulos desactivados. No cubren la matriz completa de combinaciones independientes y combinadas.
  - `e2e/service-movements.spec.ts` prueba ambas modalidades de cobro y la preparación con seguimiento activado y desactivado en los tres perfiles ([resultado](cobro-configurado.txt)).
  - `e2e/inventory-reconnection-orders.spec.ts` combina los cinco módulos y ejercita ambos órdenes de reconexión en los tres perfiles ([resultado](reconexion-mesas-inventario.txt)).
- `e2e/local.spec.ts` inyecta `DOMException` con nombre `QuotaExceededError` en una escritura de IndexedDB; comprueba que no se confirme el guardado, que el texto siga disponible y que una escritura posterior funcione. Esto simula el rechazo por cuota, pero no llena el almacenamiento ni mide el límite real del dispositivo. También faltan la carga equivalente a dos turnos y las mediciones p95.
- IA no se implementó ni evaluó; sus tickets precedentes siguen sujetos a decisión y configuración de credenciales.
- No hay aceptación técnica reproducible ni aceptación del responsable del negocio.

La regresión total entre módulos, los conflictos concurrentes completos, la medición del límite físico de almacenamiento, la carga, los límites de rendimiento y las aceptaciones siguen pendientes. El ticket 31 permanece `in-progress`; el piloto supervisado del ticket 32 no se inicia ni se declara completado con estas pruebas.
