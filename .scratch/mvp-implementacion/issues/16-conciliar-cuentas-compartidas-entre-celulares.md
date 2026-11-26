# 16: Conciliar cuentas compartidas entre celulares

**What to build:** Continuar cuentas compartidas y resolver sus diferencias desde la interfaz móvil sin perder productos, dinero ni movimientos de atención.

**Blocked by:** [14: Atender mesas con cuentas separadas](14-atender-mesas-con-cuentas-separadas.md); [15: Preparar y entregar cantidades parcialmente](15-preparar-y-entregar-cantidades-parcialmente.md).

**Status:** resolved

**Etapa:** 3. Atención compartida.

## Criterios de aceptación

- [ ] Cualquier celular autorizado puede continuar la cuenta; mostrar copia posiblemente incompleta separada de conflicto detectado, sin dueños exclusivos de cuenta o mesa.
- [ ] Comparar «Este celular» y «Nube» por cuenta con productos, cantidades, importes y estados; proponer conservar cambios compatibles y pedir confirmación.
- [ ] Confirmar diferencias solo con sincronización completa de la cuenta; no reemplazar todo el negocio ni elegir por fecha más reciente.
- [ ] Si afecta total o pago, bloquear cobro y reembolso de esa cuenta donde se conoce el conflicto; mantener operables las demás y no prometer bloquear un equipo aún aislado.
- [ ] Revisar dos cobros o reembolsos distintos para distinguir error de registro de dos movimientos físicos reales; conservar el dinero recibido o devuelto y no generar reembolsos automáticamente.
- [ ] Mostrar excesos de preparación o entrega, como cuatro entregados de tres pedidos, sin recortar cantidades silenciosamente.
- [ ] Exigir permiso de resolución y también los permisos de las acciones financieras o de inventario afectadas.
- [ ] Tras las mismas resoluciones, reconectar en ambos órdenes produce los mismos hechos e importes; conservar evidencia de regresión de venta y caja.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Colaboración y cupos offline](../../mvp/issues/05-autoridad-y-cupos-offline.md).
- [Vigencia, permisos y recuperación](../../mvp/issues/06-vigencia-permisos-y-recuperacion.md).
- [Validación y piloto](../../mvp/issues/09-validacion-y-salida-del-piloto.md).

## Answer

Implementada la conciliación revisable de un segundo cobro, con bloqueo de reembolso mientras hay diferencia, deduplicación por operación y resolución que conserva una segunda entrada física sin crear reembolsos. Las cantidades y estados de atención continúan vinculados a sus movimientos. Evidencia de backend y simuladores: [ticket 16](../evidence/16/README.md). La prueba física sigue pendiente.
