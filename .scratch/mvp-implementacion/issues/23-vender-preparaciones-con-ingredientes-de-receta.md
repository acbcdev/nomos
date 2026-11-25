# 23: Vender preparaciones con ingredientes de receta

**What to build:** Reservar y consumir ingredientes proporcionalmente a las cantidades pedidas, preparadas o entregadas, conservando las relaciones históricas de cada cantidad.

**Blocked by:** [21: Calcular costos estimados de recetas](21-calcular-costos-estimados-de-recetas.md).

**Status:** ready-for-agent

**Etapa:** 4. Existencias y costos.

## Criterios de aceptación

- [ ] Vincular producto y receta con Inventario habilitado, cantidad resultante y equivalencias suficientes; un precio ausente no bloquea cantidades conocidas por sí solo.
- [ ] Una receta de 100 g para cinco cafés reserva 40 g al pedir dos y consume 20 g al preparar o entregar uno según el seguimiento configurado.
- [ ] Con seguimiento consumir al marcar lista la cantidad; sin seguimiento al entregarla. Registrar ya entregado no duplica consumo.
- [ ] Conservar fracciones y proporciones: una receta de 100 g para tres cafés consume 100 g en total aunque se preparen por separado.
- [ ] Aplicar cupos propios por celular y conciliar movimientos identificados sin usar cupos ajenos offline ni repetir reservas o consumos.
- [ ] Conservar ingredientes, equivalencias y cantidades aceptados en pedidos anteriores; cantidades añadidas tras cambiar la receta usan la versión vigente aunque estén en la misma cuenta.
- [ ] Cancelar libera lo efectivamente reservado y no recalcula con la receta actual; cobrar, separar o sincronizar no recalcula ni duplica movimientos.
- [ ] Una receta guardada puede usarse para consumo con Notas desactivado, sin permitir crear o editar recetas en ese estado.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Productos, recetas y producción](../../mvp/issues/03-productos-recetas-y-produccion.md).
- [Colaboración y cupos offline](../../mvp/issues/05-autoridad-y-cupos-offline.md).
- [Cantidades, unidades y recetas](../../mvp/issues/12-cantidades-unidades-y-recetas.md).
