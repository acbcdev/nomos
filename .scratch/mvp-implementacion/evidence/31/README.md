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

Ejecución completa más reciente: `pnpm check` pasó lint (con advertencias), typecheck, 23 pruebas unitarias, build y E2E con un worker — 52 pasaron y 23 se omitieron según la matriz de proyectos. `pnpm test:backend` pasó 19/19. La matriz focalizada de reconexión ejecutó seis escenarios, ambos órdenes en cada perfil: `pnpm exec playwright test e2e/inventory-reconnection-orders.spec.ts --project=chromium --project=chromium-mobile --project=webkit-mobile --workers=1` — 6/6 pasaron.

Evidencia de recorridos: [ticket 22](../22/README.md), [ticket 23](../23/README.md) y [ticket 24](../24/README.md).

## Límites y pendientes

- El usuario autorizó explícitamente usar estos perfiles como sustituto del hardware físico para esta validación. Son emulaciones de navegador; no se probaron equipos físicos Android/iPhone ni sistemas operativos nativos.
- Esta matriz sigue sin cubrir la regresión completa de módulos, conflictos concurrentes, reintentos tras respuesta perdida, almacenamiento lleno, carga equivalente a dos turnos ni mediciones p95. Los recorridos siguen siendo emulaciones de navegador, no sistemas operativos nativos.
- IA no se implementó ni evaluó; sus tickets precedentes siguen sujetos a decisión y configuración de credenciales.
- No hay aceptación técnica reproducible ni aceptación del responsable del negocio.

Por esos límites, el ticket 31 sigue `in-progress` y el piloto supervisado del ticket 32 no se inicia ni se declara completado con estas pruebas.
