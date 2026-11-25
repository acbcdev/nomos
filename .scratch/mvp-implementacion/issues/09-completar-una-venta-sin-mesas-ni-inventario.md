# 09: Completar una venta sin Mesas ni Inventario

**What to build:** Completar por controles directos una venta de mostrador o para llevar, desde abrir caja hasta entregar, cobrar en efectivo y consultar su recibo, también sin conexión.

**Blocked by:** [08: Preparar celulares y sesiones para operar offline](08-preparar-celulares-y-sesiones-para-operar-offline.md).

**Status:** ready-for-agent

**Etapa:** 2. Venta completa por controles.

## Criterios de aceptación

- [ ] Abrir caja con conexión, registrar fondo inicial y celulares participantes autorizados; los cobros posteriores requieren caja abierta y permiso.
- [ ] Crear una cuenta sin mesa, consultar catálogo y precios y registrar productos por cantidad o importe; vender «2000 de pan» no exige unidades físicas.
- [ ] Respetar cobro antes o después y registro por preparar o ya entregado; este corte no exige cola de preparación y distingue pago, servicio y sincronización.
- [ ] Cobrar el total completo en efectivo, mediante efectivo exacto o recibido con cambio; recibido insuficiente no confirma. Para 8000 recibido 10000, caja recibe neto 8000.
- [ ] Guardar localmente un cobro mantiene la cuenta pagada aunque falte sincronizar; repetir confirmación o envío no repite cobro ni movimiento.
- [ ] Obtener y reemitir recibo interno con negocio, cobro, fecha, responsable, productos, total, recibido y cambio, conservando importes originales.
- [ ] Una cuenta pagada conserva sus productos; nuevos consumos crean otra cuenta vinculada. Una cuenta totalmente cancelada sin cobro termina con motivo sin cobro de cero.
- [ ] El flujo cumple exactitud monetaria, permisos, persistencia y sincronización manual y conserva la identidad visual aprobada.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Turno y flujos manuales](../../mvp/issues/02-turno-y-flujos-manuales.md).
- [Cobros, recibos y cierre](../../mvp/issues/04-cobros-recibos-y-cierre.md).
- [Colaboración y cupos offline](../../mvp/issues/05-autoridad-y-cupos-offline.md).
- [Configuración internacional](../../mvp/issues/07-configuracion-internacional.md).
- [Navegación, chat y controles](../../mvp/issues/11-navegacion-chat-y-controles.md).
