# 10: Corregir cobros y registrar reembolsos

**What to build:** Corregir registros erróneos y registrar devoluciones físicas de efectivo con motivo y trazabilidad, respetando las opciones del negocio.

**Blocked by:** [09: Completar una venta sin Mesas ni Inventario](09-completar-una-venta-sin-mesas-ni-inventario.md).

**Status:** ready-for-agent

**Etapa:** 2. Venta completa por controles.

## Criterios de aceptación

- [ ] Conservar el cobro original y vincular toda corrección o reembolso con responsable, permiso y motivo; no borrar ni sobrescribir hechos financieros.
- [ ] Distinguir corrección de registro de devolución física: solo el reembolso real representa salida efectiva de caja.
- [ ] Respetar reembolsos deshabilitados, totales o por productos y cantidades; no admitir importes libres ni devolver más del cobrado menos devoluciones conocidas.
- [ ] Cancelar productos pagados exige el reembolso permitido; si la configuración no lo permite, bloquear y explicar la condición.
- [ ] Offline exigir el cobro original en la copia local y avisar que un reembolso en otro celular puede no estar verificado.
- [ ] Reembolsar una línea por importe íntegra sin inventar unidades; no consumir ni reponer existencias por corregir o devolver dinero.
- [ ] Un reembolso de una venta de un turno anterior sale de la caja actual abierta y conserva su vínculo e historial sin reescribir el cierre anterior.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Cobros, recibos y cierre](../../mvp/issues/04-cobros-recibos-y-cierre.md).
- [Colaboración y cupos offline](../../mvp/issues/05-autoridad-y-cupos-offline.md).
