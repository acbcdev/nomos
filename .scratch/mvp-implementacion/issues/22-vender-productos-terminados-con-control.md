# 22: Vender productos terminados con control

**What to build:** Atender pedidos de productos terminados controlados, reservando y consumiendo solo las cantidades correspondientes con cupos separados por celular.

**Blocked by:** [18: Registrar compras y existencias independientes](18-registrar-compras-y-existencias-independientes.md).

**Status:** resolved

**Etapa:** 4. Existencias y costos.

## Criterios de aceptación

- [x] Configurar por producto sin control o control de existencias del producto; el control requiere Inventario habilitado y no se pregunta en cada venta.
- [x] Repartir cupos por celular manualmente o por partes iguales al preparar el turno; ampliar conectado y no reasignar offline.
- [x] Añadir cantidades pendientes reserva disponible; entregar consume producto terminado y nunca vuelve a consumir ingredientes.
- [x] Registrar ya entregado aplica el consumo correspondiente una vez; entregas parciales mantienen pendiente lo restante.
- [x] Agotar el cupo bloquea nuevas ventas controladas que lo requieran; al continuar una cuenta en otro celular se usa solo su cupo y se avisa copia posiblemente incompleta.
- [x] Cobrar, separar cuentas o sincronizar conserva reservas y consumos sin duplicarlos.
- [x] Conciliar excesos reales en la interfaz con permisos sin corregirlos automáticamente; sin Inventario o sin control no exigir cupos ni prometer disponibilidad.
- [x] El pan vendido por importe sin control sigue vendiéndose sin producción, conteo ni consumo supuesto de harina.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Productos, recetas y producción](../../mvp/issues/03-productos-recetas-y-produccion.md).
- [Colaboración y cupos offline](../../mvp/issues/05-autoridad-y-cupos-offline.md).
- [Cantidades, unidades y recetas](../../mvp/issues/12-cantidades-unidades-y-recetas.md).


## Answer

El inventario permite elegir qué productos vendidos por unidad quedan controlados; los productos por importe siguen sin conteo. Los cupos se asignan manualmente o en partes iguales solo con conexión, se muestran por celular y se comprueban en servidor al sincronizar. Una venta pendiente reserva su cantidad y una entrega parcial consume solo lo entregado; ya entregado consume al registrar. La repetición de venta, entrega o traslado no duplica efectos. La conciliación de sobrantes físicos requiere permiso, cantidad y motivo; ventas offline con Inventario activo se bloquean hasta tener una copia de cupos válida cuando aún no se conoce el estado de control.

Pruebas backend y recorridos en Chromium de escritorio, emulación Pixel 7 y perfil iPhone 17/WebKit, incluida venta offline bloqueada por cupo agotado: [evidencia del ticket 22](../evidence/22/README.md).
