# 10: Corregir cobros y registrar reembolsos

**What to build:** Corregir registros erróneos y registrar devoluciones físicas de efectivo con motivo y trazabilidad, respetando las opciones del negocio.

**Blocked by:** [09: Completar una venta sin Mesas ni Inventario](09-completar-una-venta-sin-mesas-ni-inventario.md).

**Status:** resolved

**Etapa:** 2. Venta completa por controles.

## Criterios de aceptación

- [x] Conservar el cobro original y vincular toda corrección o reembolso con responsable, permiso y motivo; no borrar ni sobrescribir hechos financieros.
- [x] Distinguir corrección de registro de devolución física: solo el reembolso real representa salida efectiva de caja.
- [x] Respetar reembolsos deshabilitados, totales o por productos y cantidades; no admitir importes libres ni devolver más del cobrado menos devoluciones conocidas.
- [x] Cancelar productos pagados exige el reembolso permitido; si la configuración no lo permite, bloquear y explicar la condición.
- [x] Offline exigir el cobro original en la copia local y avisar que un reembolso en otro celular puede no estar verificado.
- [x] Reembolsar una línea por importe íntegra sin inventar unidades; no consumir ni reponer existencias por corregir o devolver dinero.
- [x] Un reembolso de una venta de un turno anterior sale de la caja actual abierta y conserva su vínculo e historial sin reescribir el cierre anterior.

## Resultado

Validación con Chromium de escritorio y simuladores móviles: `pnpm check` (27 E2E aprobadas, 3 omitidas por configuración), `pnpm backend:reset`, `pnpm test:backend` (9/9). No se usaron dispositivos físicos. Actor, permiso, celular y ambas horas se conservan en historial. Los reembolsos originados por varios celulares se detectan y se marcan para revisión; la decisión humana queda en el ticket 12.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Cobros, recibos y cierre](../../mvp/issues/04-cobros-recibos-y-cierre.md).
- [Colaboración y cupos offline](../../mvp/issues/05-autoridad-y-cupos-offline.md).
