# Evidencia parcial — Ticket 31

## Matriz ejecutada

| Flujo | Chromium escritorio | Pixel 7 emulado (Chromium) | iPhone 17 emulado (WebKit) |
| --- | --- | --- | --- |
| Producto terminado controlado, cupo agotado y venta bloqueada offline | Pasó | Pasó | Pasó |
| Receta versionada, reserva y consumo | Pasó | Pasó | Pasó |
| Permiso, compra vinculada, sobrante contado, merma y devolución física | Pasó | Pasó | Pasó |
| Dos dispositivos, reconexión en ambos órdenes y flujo integrado posterior | Pasó | Pasó | Pasó |

Ejecución más reciente de la matriz anterior: `pnpm exec playwright test e2e/controlled-inventory.spec.ts e2e/recipe-consumption.spec.ts e2e/inventory-exceptions.spec.ts --project=chromium --project=chromium-mobile --project=webkit-mobile` — 9 de 9 pasaron. También pasó `pnpm exec playwright test e2e/inventory-reconnection-orders.spec.ts --project=chromium --project=chromium-mobile --project=webkit-mobile --workers=1` — 3 de 3: dos IDs de dispositivo, ambos órdenes de reconexión y un flujo integrado de compra, gasto, receta, venta y excepción después de sincronizar.

La ejecución completa de `pnpm check` pasó lint (con advertencias), typecheck, 23 pruebas unitarias y build. En sus 69 casos E2E hubo 45 aprobados, 23 omitidos por matriz de proyectos y una prueba de conflicto de cobros agotó el tiempo al avanzar antes de guardar el verificador del PIN. Después se corrigió esa espera y el caso aislado pasó (`pnpm exec playwright test e2e/account-payment-conflicts.spec.ts --project=chromium --workers=1`, 1/1). La suite completa no se volvió a ejecutar; por tanto, no se acredita un `pnpm check` totalmente verde.

Evidencia de recorridos: [ticket 22](../22/README.md), [ticket 23](../23/README.md) y [ticket 24](../24/README.md).

## Límites y pendientes

- El usuario autorizó explícitamente usar estos perfiles como sustituto del hardware físico para esta validación. Son emulaciones de navegador; no se probaron equipos físicos Android/iPhone ni sistemas operativos nativos.
- Esta matriz sigue sin cubrir la regresión completa de módulos, conflictos concurrentes, reintentos tras respuesta perdida, almacenamiento lleno, carga equivalente a dos turnos ni mediciones p95. Los recorridos siguen siendo emulaciones de navegador, no sistemas operativos nativos.
- IA no se implementó ni evaluó; sus tickets precedentes siguen sujetos a decisión y configuración de credenciales.
- No hay aceptación técnica reproducible ni aceptación del responsable del negocio.

Por esos límites, el ticket 31 sigue `in-progress` y el piloto supervisado del ticket 32 no se inicia ni se declara completado con estas pruebas.
