# 12: Revocar celulares y resolver «Por revisar»

**What to build:** Resolver desde la interfaz operaciones no demostrablemente válidas y la pérdida de un celular, conservando trazabilidad financiera y datos pendientes.

**Blocked by:** [10: Corregir cobros y registrar reembolsos](10-corregir-cobros-y-registrar-reembolsos.md); [11: Registrar movimientos y cerrar caja](11-registrar-movimientos-y-cerrar-caja.md).

**Status:** resolved

**Etapa:** 2. Venta completa por controles.

## Criterios de aceptación

- [x] Revocar con permiso y mostrar que surte efecto al conectar; conservar las operaciones válidas dentro de vigencia y enviar a revisión las ubicadas después de la revocación.
- [x] Declarar un celular perdido con motivo; no reasignar cupos por caducidad. Una reasignación futura exige la declaración manual acordada.
- [x] Reunir en «Por revisar» operaciones posteriores a revocación, de equipos excluidos o perdidos y horas dudosas, con motivo y permisos específicos.
- [x] Detectar reembolsos del mismo cobro originados en más de un celular y permitir que una persona autorizada decida si se duplicó el registro o hubo dos devoluciones físicas, conservando ambos movimientos y su historial.
- [x] Aceptar, corregir con historial o rechazar mediante efecto revertido visible; nunca borrar las operaciones revisadas ni conceder implícitamente permisos de reembolso o inventario.
- [x] Permitir cierre con operaciones no verificadas ante celular perdido, justificando diferencia y mostrando pendientes. No presentarlo como completo hasta recuperación o declaración motivada de irrecuperable.
- [x] Si reaparece, enviar sus operaciones a revisión y reabrir la revisión incluso tras declararlo irrecuperable.
- [x] Declarar perdido permite tramitar desactivación de módulos conservando lo no verificado; no reconstruir operaciones ausentes ni borrar archivos pendientes.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Colaboración y cupos offline](../../mvp/issues/05-autoridad-y-cupos-offline.md).
- [Vigencia, permisos y recuperación](../../mvp/issues/06-vigencia-permisos-y-recuperacion.md).

## Progreso

La conciliación de reembolsos duplicados y dos devoluciones físicas tiene UI, permiso compuesto, historial auditable, efecto en el saldo y prueba automatizada. «Por revisar» conserva las operaciones posteriores a revocar, vencer, declarar perdido o excluir un celular. Aceptar, corregir y rechazar exige motivo e historial; las escrituras revisadas también exigen el permiso de la operación y la aplicación se acredita solo después de verificar el efecto tipado. Las operaciones registradas dentro de vigencia quedan aceptadas para retransmisión desde el celular original tras prepararlo de nuevo. La copia local no desaparece al actualizar los datos del servidor.

Las cajas incompletas conservan celular y motivo; si el mismo identificador regresa, la revisión se reabre incluso tras declarar sus pendientes irrecuperables. Desactivar Pedidos no elimina datos y las escrituras quedan bloqueadas. No se inventan operaciones ausentes.

**Answer:** Resuelto con revisión manual en la interfaz y persistencia auditable en Supabase. La prueba de navegador cubre operación posterior a la revocación, revisión y aceptación; backend cubre la corrección del contenido, la aplicación idempotente y la reaparición tras irrecuperable. Validado en simuladores Chromium, sin teléfonos físicos.
