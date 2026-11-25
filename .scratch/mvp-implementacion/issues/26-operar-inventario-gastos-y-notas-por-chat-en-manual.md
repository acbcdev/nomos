# 26: Operar Inventario, Gastos y Notas por chat en Manual

**What to build:** Solicitar desde el chat las mismas operaciones habilitadas de Inventario, Gastos y Notas, con propuestas revisables y las restricciones de sus interfaces propias.

**Blocked by:** [25: Operar Pedidos, Mesas y Caja por chat en Manual](25-operar-pedidos-mesas-y-caja-por-chat-en-manual.md).

**Status:** ready-for-agent

**Etapa:** 5. Capacidades de IA.

## Criterios de aceptación

- [ ] Cubrir las operaciones acordadas de compras, entradas, cupos, recetas, costos permitidos, reservas, pérdidas, devoluciones y conteos, además de gastos y notas.
- [ ] Aplicar Manual con aprobación exacta de destino, cantidades, unidad, vínculos e importe cuando corresponda; preguntar si falta una equivalencia o identificación necesaria.
- [ ] No deducir ingredientes por parecido de nombres, producción desde recetas ni existencias o consumo de harina desde pan vendido por importe.
- [ ] Las cifras provienen de servicios autorizados; costos restringidos y datos incompletos se mantienen como en los controles directos.
- [ ] Conservar independencia de módulos, permisos, configuración sensible, idempotencia y cupos al ejecutar acciones solicitadas.
- [ ] Ampliar y repetir la suite completa de chat con las nuevas configuraciones y operaciones, manteniendo umbrales e invariantes del ticket 25.
- [ ] Un fallo mantiene la capacidad desactivada y documenta el resultado; no elimina la operación mediante controles.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Evaluación y límites de IA](../../mvp/issues/08-evaluacion-y-limites-ia.md).
- [Navegación, chat y controles](../../mvp/issues/11-navegacion-chat-y-controles.md).
- [Cantidades, unidades y recetas](../../mvp/issues/12-cantidades-unidades-y-recetas.md).
