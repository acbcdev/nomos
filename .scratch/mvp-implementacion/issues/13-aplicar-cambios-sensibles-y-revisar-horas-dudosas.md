# 13: Aplicar cambios sensibles y revisar horas dudosas

**What to build:** Cambiar reglas del negocio con información visible sobre celulares pendientes y revisar referencias temporales dudosas sin alterar silenciosamente las operaciones anteriores.

**Blocked by:** [09: Completar una venta sin Mesas ni Inventario](09-completar-una-venta-sin-mesas-ni-inventario.md).

**Status:** claimed

**Etapa:** 2. Venta completa por controles.

## Criterios de aceptación

- [ ] Los cambios sensibles de módulos, recetas, equivalencias, control por producto, conteos, caja y día operativo esperan a todos los celulares autorizados; la interfaz muestra cuáles faltan.
- [ ] Cada celular aislado usa su última configuración; operaciones anteriores conservan la configuración y jornada con que se registraron.
- [ ] Una persona con permiso puede forzar activación excluyendo un celular; conservar sus operaciones posteriores para revisión. La desactivación respeta operaciones activas y pendientes dependientes.
- [ ] Desactivar conserva datos e historial consultable con permisos y bloquea operaciones nuevas; reactivar conserva datos y los controles de Inventario se completan en el ticket 24.
- [ ] Guardar instante de operación y recepción sin usarlos como orden global; agrupar por jornada del negocio, independientemente de la zona del celular.
- [ ] Marcar hora dudosa por desviación o jornada ya cerrada y permitir confirmar o corregir con historial y permiso; documentar el umbral de implementación elegido.
- [ ] No confirmar resolución de cuenta con sincronización incompleta ni cerrar como completa una jornada con horas dudosas pendientes.
- [ ] Preparar el comportamiento de cambios sensibles para que Inventario y recetas lo utilicen al incorporarse, sin crear sus flujos por adelantado.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Módulos y dependencias](../../mvp/issues/01-modulos-y-dependencias.md).
- [Colaboración y cupos offline](../../mvp/issues/05-autoridad-y-cupos-offline.md).
- [Vigencia, permisos y recuperación](../../mvp/issues/06-vigencia-permisos-y-recuperacion.md).
- [Configuración internacional](../../mvp/issues/07-configuracion-internacional.md).

## Progreso

Los cambios actuales de módulos, ventas, caja, moneda, formato regional, zona y jornada esperan confirmación de celulares preparados y muestran sus nombres. Los eventos monetarios conservan zona y jornada de origen; la revisión de hora usa cinco minutos y bloquea el cierre. La revisión detecta tanto desviaciones mayores de cinco minutos como operaciones recibidas después del cierre real de su jornada, aun si la diferencia es menor; ambos casos bloquean el cierre hasta resolverlos. La prueba de backend cubre este límite. La capacidad de excluir por fuerza un celular y poner sus operaciones posteriores en la cola sigue pendiente del ticket 12. Los escritores de configuración usan una barrera común reutilizable para reglas futuras de recetas, equivalencias, controles, conteos y caja; el alta de celulares bloquea la misma fila del negocio para serializar la captura del snapshot con esos cambios. Inventario y recetas aún no tienen sus flujos.

Evidencia automatizada: [cambios sensibles y revisión de horas](../evidence/13/README.md).
