# 17: Registrar gastos con comprobantes manuales

**What to build:** Registrar y consultar gastos desde su propia interfaz, con comprobantes privados y cargas recuperables, sin exigir Pedidos ni Inventario.

**Blocked by:** [16: Conciliar cuentas compartidas entre celulares](16-conciliar-cuentas-compartidas-entre-celulares.md).

**Status:** resolved

**Etapa:** 4. Existencias y costos.

## Criterios de aceptación

- [ ] Gastos funciona independientemente y respeta permisos de registro y consulta; disponer de captura manual sin IA.
- [ ] Guardar el gasto con su importe y comprobante cuando se adjunte, manteniendo el archivo pendiente local si no puede subirse.
- [ ] No mostrar carga terminada ni archivo disponible en nube antes de completarse; reintentar archivo o sincronización no registra otro gasto.
- [ ] Cuando se paga desde caja, vincular una sola salida efectiva al gasto existente, exigiendo caja abierta y permiso; el vínculo no duplica gasto ni salida.
- [ ] Conservar autoría, historial, moneda y jornada del negocio, incluso offline y tras reiniciar.
- [ ] Comprobar permisos de registros y archivos y funcionamiento con Pedidos o Inventario deshabilitados.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Módulos y dependencias](../../mvp/issues/01-modulos-y-dependencias.md).
- [Cobros, recibos y cierre](../../mvp/issues/04-cobros-recibos-y-cierre.md).
- [Validación y piloto](../../mvp/issues/09-validacion-y-salida-del-piloto.md).

## Answer

Gastos tiene alta manual, historial por jornada del negocio, adjuntos privados, borradores offline persistentes y sincronización manual idempotente. Cuando se elige pago con caja, el backend vincula gasto y salida en una sola transacción y exige los permisos y la caja abierta. La interfaz funciona con Gastos habilitado aunque Pedidos e Inventario estén apagados. Pruebas backend y recorrido simulado documentados en [evidencia del ticket 17](../evidence/17/README.md).
