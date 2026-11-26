# 24: Completar pérdidas, devoluciones y reactivación de Inventario

**What to build:** Completar las excepciones de existencias y sus combinaciones modulares sin duplicar consumos ni reconstruir datos físicos desconocidos.

**Blocked by:** [19: Vincular gasto y entrada de inventario](19-vincular-gasto-y-entrada-de-inventario.md); [22: Vender productos terminados con control](22-vender-productos-terminados-con-control.md); [23: Vender preparaciones con ingredientes de receta](23-vender-preparaciones-con-ingredientes-de-receta.md).

**Status:** in-progress

**Etapa:** 4. Existencias y costos.

## Criterios de aceptación

- [ ] Cancelar antes de consumir libera reserva; ingredientes ya preparados permanecen consumidos y desechar la preparación no los descuenta otra vez.
- [ ] Registrar merma con cantidad, motivo y permiso específico; distinguirla de cancelar una cuenta.
- [ ] Registrar devolución física con permiso y reponer solo lo que vuelve disponible para vender; no reponer automáticamente ingredientes ni generar reembolso.
- [ ] Reactivar Inventario tras vender sin él requiere conteo físico y activación segura de configuración, conservando historial sin descontar retrospectivamente ventas del período.
- [ ] Respetar desactivación con operaciones dependientes y celulares pendientes, incluyendo el tratamiento autorizado de equipo perdido y datos no verificados.
- [ ] Verificar combinaciones de módulos y control por producto, recetas con Notas desactivado y funcionamiento independiente de Inventario, Gastos y Notas.
- [ ] Demostrar el flujo integrado de compra, gasto vinculado, receta, reserva, consumo, pérdida o devolución sin duplicaciones, también tras reconectar en ambos órdenes.
- [ ] Conservar evidencia del cierre de la etapa de existencias y costos y regresión de atención, dinero y permisos.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Módulos y dependencias](../../mvp/issues/01-modulos-y-dependencias.md).
- [Productos, recetas y producción](../../mvp/issues/03-productos-recetas-y-produccion.md).
- [Cobros, recibos y cierre](../../mvp/issues/04-cobros-recibos-y-cierre.md).
- [Colaboración y cupos offline](../../mvp/issues/05-autoridad-y-cupos-offline.md).
- [Vigencia, permisos y recuperación](../../mvp/issues/06-vigencia-permisos-y-recuperacion.md).
- [Cantidades, unidades y recetas](../../mvp/issues/12-cantidades-unidades-y-recetas.md).
- [Secuencia de implementación](../../mvp/issues/13-secuencia-de-implementacion.md).

## Evidencia parcial

Reglas backend y recorrido de compra, gasto vinculado, cupo, merma y devolución en simulador: [evidencia del ticket 24](../evidence/24/README.md). La validación integral de combinaciones y reconexiones sigue abierta.
