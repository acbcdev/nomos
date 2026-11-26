# 24: Completar pérdidas, devoluciones y reactivación de Inventario

**What to build:** Completar las excepciones de existencias y sus combinaciones modulares sin duplicar consumos ni reconstruir datos físicos desconocidos.

**Blocked by:** [19: Vincular gasto y entrada de inventario](19-vincular-gasto-y-entrada-de-inventario.md); [22: Vender productos terminados con control](22-vender-productos-terminados-con-control.md); [23: Vender preparaciones con ingredientes de receta](23-vender-preparaciones-con-ingredientes-de-receta.md).

**Status:** resolved

**Etapa:** 4. Existencias y costos.

## Criterios de aceptación

- [x] Cancelar antes de consumir libera reserva; ingredientes ya preparados permanecen consumidos y desechar la preparación no los descuenta otra vez.
- [x] Registrar merma con cantidad, motivo y permiso específico; distinguirla de cancelar una cuenta.
- [x] Registrar devolución física con permiso y reponer solo lo que vuelve disponible para vender; no reponer automáticamente ingredientes ni generar reembolso.
- [x] Reactivar Inventario tras vender sin él requiere conteo físico y activación segura de configuración, conservando historial sin descontar retrospectivamente ventas del período.
- [x] Respetar desactivación con operaciones dependientes y celulares pendientes, incluyendo el tratamiento autorizado de equipo perdido y datos no verificados.
- [x] Verificar combinaciones de módulos y control por producto, recetas con Notas desactivado y funcionamiento independiente de Inventario, Gastos y Notas.
- [x] Demostrar el flujo integrado de compra, gasto vinculado, receta, reserva, consumo, pérdida o devolución sin duplicaciones, también tras reconectar en ambos órdenes.
- [x] Conservar evidencia del cierre de la etapa de existencias y costos y regresión de atención, dinero y permisos.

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

## Answer

Inventario registra diferencias físicas y devoluciones con permiso específico; limita la reposición a producto que volvió disponible, sin reembolsar ni reponer ingredientes automáticamente. El backend conserva idempotencia, liberación y consumo de reservas, y exige conteo físico para reactivar. La interfaz bloquea la desactivación con entradas locales pendientes. Recetas guardadas se siguen consumiendo con Notas apagado.

La evidencia cubre módulos independientes, regresión y seis escenarios integrados de reconexión A→B y B→A en Chromium escritorio, Pixel 7 emulado e iPhone 17/WebKit emulado: [evidencia del ticket 24](../evidence/24/README.md). Los dispositivos físicos siguen sin probarse; esa sustitución autorizada está documentada aparte para la validación técnica.
