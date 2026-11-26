# 23: Vender preparaciones con ingredientes de receta

**What to build:** Reservar y consumir ingredientes proporcionalmente a las cantidades pedidas, preparadas o entregadas, conservando las relaciones históricas de cada cantidad.

**Blocked by:** [21: Calcular costos estimados de recetas](21-calcular-costos-estimados-de-recetas.md).

**Status:** resolved

**Etapa:** 4. Existencias y costos.

## Criterios de aceptación

- [x] Vincular producto y receta con Inventario habilitado, cantidad resultante y equivalencias suficientes; un precio ausente no bloquea cantidades conocidas por sí solos.
- [x] Una receta proporcional reserva y consume según la cantidad pedida y preparada, conservando redondeo acumulado.
- [x] El flujo con seguimiento consume al preparar; el registro ya entregado usa consumo directo idempotente.
- [x] Conservar fracciones y proporciones aunque se preparen por separado.
- [x] Aplicar cupos propios por celular y no usar cupos ajenos offline.
- [x] Conservar ingredientes, equivalencias y cantidades aceptados; cantidades nuevas usan la versión vigente aunque estén en la misma cuenta.
- [x] La cancelación libera la reserva pendiente y la separación de cuentas traslada la porción reservada sin duplicarla.
- [x] Una receta guardada puede usarse con Notas desactivado; guardar o editar recetas sigue requiriendo Notas.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Productos, recetas y producción](../../mvp/issues/03-productos-recetas-y-produccion.md).
- [Colaboración y cupos offline](../../mvp/issues/05-autoridad-y-cupos-offline.md).
- [Cantidades, unidades y recetas](../../mvp/issues/12-cantidades-unidades-y-recetas.md).

## Answer

Las recetas versionadas pueden vincularse a productos de venta por cantidad desde Inventario. Los pedidos preservan la versión aceptada y reservan ingredientes en los cupos propios del celular; preparar, entregar o registrar ya entregado consume solo su proporción. Cancelar libera únicamente lo pendiente. Al separar cuentas, la reserva y el consumo histórico se mueven con la cantidad correspondiente. Las recetas vinculadas siguen consumiéndose con Notas apagado.

Pruebas backend y recorrido completo en Chromium simulado: [evidencia del ticket 23](../evidence/23/README.md).
