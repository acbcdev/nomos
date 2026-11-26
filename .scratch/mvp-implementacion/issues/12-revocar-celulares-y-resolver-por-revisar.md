# 12: Revocar celulares y resolver «Por revisar»

**What to build:** Resolver desde la interfaz operaciones no demostrablemente válidas y la pérdida de un celular, conservando trazabilidad financiera y datos pendientes.

**Blocked by:** [10: Corregir cobros y registrar reembolsos](10-corregir-cobros-y-registrar-reembolsos.md); [11: Registrar movimientos y cerrar caja](11-registrar-movimientos-y-cerrar-caja.md).

**Status:** claimed

**Etapa:** 2. Venta completa por controles.

## Criterios de aceptación

- [ ] Revocar con permiso y mostrar que surte efecto al conectar; conservar las operaciones válidas dentro de vigencia y enviar a revisión las ubicadas después de la revocación.
- [ ] Declarar un celular perdido con motivo; no reasignar cupos por caducidad. Una reasignación futura exige la declaración manual acordada.
- [ ] Reunir en «Por revisar» operaciones posteriores a revocación, de equipos excluidos o perdidos y horas dudosas, con motivo y permisos específicos.
- [x] Detectar reembolsos del mismo cobro originados en más de un celular y permitir que una persona autorizada decida si se duplicó el registro o hubo dos devoluciones físicas, conservando ambos movimientos y su historial.
- [ ] Aceptar, corregir con historial o rechazar mediante efecto revertido visible; nunca borrar las operaciones revisadas ni conceder implícitamente permisos de reembolso o inventario.
- [ ] Permitir cierre con operaciones no verificadas ante celular perdido, justificando diferencia y mostrando pendientes. No presentarlo como completo hasta recuperación o declaración motivada de irrecuperable.
- [ ] Si reaparece, enviar sus operaciones a revisión y reabrir la revisión incluso tras declararlo irrecuperable.
- [ ] Declarar perdido permite tramitar desactivación de módulos conservando lo no verificado; no reconstruir operaciones ausentes ni borrar archivos pendientes.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Colaboración y cupos offline](../../mvp/issues/05-autoridad-y-cupos-offline.md).
- [Vigencia, permisos y recuperación](../../mvp/issues/06-vigencia-permisos-y-recuperacion.md).

## Progreso

La conciliación de reembolsos duplicados y dos devoluciones físicas ya tiene UI, permiso compuesto, historial auditable, efecto visible en el saldo y prueba automatizada en Chromium. Las cajas incompletas conservan dispositivo y motivo; una nueva autorización del mismo identificador reabre la revisión incluso tras declararla irrecuperable. El ingreso y la resolución general de operaciones posteriores a revocación o recuperación siguen pendientes; el ticket permanece reclamado.
