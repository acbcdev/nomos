# 11: Registrar movimientos y cerrar caja

**What to build:** Registrar entradas y salidas de efectivo y cerrar el turno con efectivo esperado, contado y diferencia sin ocultar información pendiente de otros celulares.

**Blocked by:** [09: Completar una venta sin Mesas ni Inventario](09-completar-una-venta-sin-mesas-ni-inventario.md).

**Status:** ready-for-agent

**Etapa:** 2. Venta completa por controles.

## Criterios de aceptación

- [ ] Registrar ingresos y retiros ajenos a ventas con concepto, responsable y permiso, requiriendo caja abierta.
- [ ] Calcular esperado desde fondo inicial, entradas netas y salidas efectivas; contar cada movimiento una vez y no inventar ventas para cuadrar diferencias.
- [ ] Cada celular participante termina el registro de movimientos del turno y sincroniza antes del cierre completo; haber sincronizado una vez no basta si puede seguir operando en ese turno.
- [ ] Mostrar totales parciales como tales y bloquear cierre completo si falta información o hay revisión temporal pendiente.
- [ ] Una persona autorizada puede cerrar aunque no sea quien abrió; registrar efectivo contado y diferencia, sin desglose por denominaciones.
- [ ] Cerrar caja no termina cuentas, libera mesas ni equivale a cambiar día operativo; los movimientos posteriores corresponden al nuevo turno.
- [ ] Conservar el cierre anterior y la trazabilidad de correcciones; los casos de celular perdido se completan en el ticket 12.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Cobros, recibos y cierre](../../mvp/issues/04-cobros-recibos-y-cierre.md).
- [Colaboración y cupos offline](../../mvp/issues/05-autoridad-y-cupos-offline.md).
- [Vigencia, permisos y recuperación](../../mvp/issues/06-vigencia-permisos-y-recuperacion.md).
