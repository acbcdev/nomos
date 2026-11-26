# Evidencia 14: mesas, cuentas separadas y traslados

## Configuración y pasos

- Crear un negocio con Pedidos y Mesas habilitados, preparar un dispositivo de prueba y abrir la caja.
- Crear Mesa 1 con dos cuentas nombradas; registrar tres unidades por 3,33.
- Trasladar una unidad en línea y comprobar ambos saldos; desconectar Chromium, trasladar las dos unidades restantes y sincronizar manualmente.
- Cancelar la cuenta vacía, cobrar la cuenta receptora y liberar la mesa explícitamente.

## Esperado y observado

- Una unidad de la línea de 999 unidades menores se traslada por 333; quedan 666 en origen. El segundo traslado mueve los 666 restantes y deja el origen en cero.
- Una prueba unitaria fija además el ejemplo monetario de 1.000 unidades menores entre tres: 333 al primer traslado y 667 al mover el resto.
- El traslado conserva el estado de entrega, cambia la cuenta asociada y no registra otro cobro. El backend conserva cada traslado y rechaza dividir una línea por importe o mover productos pagados.
- No se libera una mesa con cuentas abiertas o entregas pendientes. La liberación explícita funciona cuando todas las cuentas se cancelaron o pagaron y completaron su servicio.
- Los dispositivos reciben la lista de mesas; Chromium simula el trabajo sin conexión y la transmisión manual.

Captura: [separación de cuentas en Chromium](separacion-de-cuentas-simulador.png). No se usaron dispositivos físicos.

## Verificación

- `pnpm backend:reset && pnpm test:backend`: 11/11 pruebas backend aprobadas, incluida separación, cuenta pagada con entrega pendiente, bloqueo de liberación y conservación de mesas al desactivar el módulo.
- `pnpm typecheck`: aprobado.
- `pnpm exec vitest run src/sales/allocation.test.ts src/sales/storage.test.ts`: 3/3 pruebas aprobadas.
- `pnpm exec playwright test e2e/table-accounts.spec.ts --project=chromium`: 1/1 recorrido aprobado.

La regresión completa del MVP se ejecutará al cerrar la tanda restante.
