# Cobros, recibos y cierre de cuentas

Labels: wayfinder:grilling
Type: grilling
Status: resolved
Parent: ../map.md
Assignee: acbc
Blocked by: 02, 07

## Question

¿Qué condiciones cierran una cuenta o una venta de mostrador y cómo se registran su pago, recibo y correcciones con una única autoridad de cobro?

Concretar la base de cobro completo de v0.5, efectivo recibido y cambio, medios manuales y pagos pendientes de verificación. Precisar relación con entrega, liberación de mesa y turnos de caja; decidir solo los controles de caja imprescindibles. No ampliar a pagos parciales, pasarela o facturación fiscal sin decisión explícita. Usar la política monetaria acordada y conservar historial e idempotencia.

Aplicar los flujos configurables de cobro antes o después y las cuentas con nombre en una misma mesa acordados en [Turno de referencia y flujos manuales completos](02-turno-y-flujos-manuales.md). Resolver qué ocurre al cobrar una cuenta mientras otras de la mesa siguen abiertas, y al cobrar antes de completar la entrega. Distinguir cuenta pagada, servicio terminado y mesa disponible. La separación de productos y cantidades aún no cobrados entre cuentas ya está aceptada; dividir solo el importe o corregir productos cobrados no se deduce de ella.

Depende de [Turno de referencia y flujos manuales completos](02-turno-y-flujos-manuales.md) y [Configuración internacional y política monetaria](07-configuracion-internacional.md).

Contrastar cobros y correcciones con las ventas de pan por importe y la separación entre devolución física y reembolso acordadas en [Productos terminados, recetas y alcance de producción](03-productos-recetas-y-produccion.md). Cobrar o corregir un cobro no debe duplicar consumos ni reponer existencias automáticamente.

Aplicar los importes por línea y totales enteros acordados en [Configuración internacional y política monetaria](07-configuracion-internacional.md). Precisar cómo conservar el importe registrado al separar productos y cantidades entre cuentas, sin crear o perder unidades menores al repartir una línea ya redondeada.

## Comments

### Solo efectivo, cierre, correcciones y caja — 19 de noviembre de 2026

- El usuario indicó «por ahora only cash». El alcance actual de cobro se limita al efectivo; las propuestas de tarjeta, transferencia y pagos pendientes de verificación bancaria dejan de aplicar. Esto reemplaza los medios manuales más amplios planteados en la pregunta original. Falta confirmar el manejo concreto del cobro completo, efectivo recibido y cambio; no se deducen abonos de esta respuesta.
- Confirmó distinguir pago, servicio y disponibilidad de mesa. Cobrar antes conserva pendientes las entregas; entregar no demuestra pago. La cuenta termina pagada y sin productos pendientes de entregar o cancelar. Terminar una cuenta no termina las otras de la misma mesa; atención libera explícitamente la mesa cuando todas sus cuentas hayan terminado.
- Confirmó conservar los cobros originales y registrar correcciones o reembolsos con permiso y motivo. No se borra el historial y un reembolso no devuelve automáticamente productos al inventario. La corrección de medio de pago propuesta inicialmente no aplica mientras solo se admita efectivo. Falta concretar el alcance de correcciones y reembolsos.
- Confirmó apertura y cierre de caja básicos: fondo inicial, efectivo esperado, efectivo contado y diferencia al cerrar, sin desglose de denominaciones ni conciliación bancaria. Cerrar caja no cierra cuentas de clientes pendientes. Falta concretar movimientos de efectivo y continuidad entre turnos.
- El ticket permanece reclamado: aún no hay resolución final sobre efectivo, recibos, correcciones, separación monetaria y operación de caja.

### Configuración solicitada y segunda ronda — 19 de noviembre de 2026

- Sobre cobro completo, efectivo recibido y cambio, el usuario respondió «configurable». Falta precisar qué se configura: captura de efectivo recibido y cálculo de cambio, o también aceptación de abonos. No dar ninguna de esas opciones por confirmada todavía.
- Confirmó crear otra cuenta vinculada al nombre y mesa si el cliente pide más productos después de pagar, conservando intacta la cuenta ya pagada.
- Aceptó reembolsos con configuración por concretar. La propuesta incluía devolución total o por productos y cantidades, permiso y motivo, límite del importe cobrado menos reembolsos previos y distinción entre corrección de registro y devolución física de efectivo. Falta definir las opciones configurables.
- Solicitó recibos configurables. La propuesta incluía identificación del negocio y cobro, fecha, responsable, productos, total, recibido y cambio; reemisión sin nueva venta y correcciones vinculadas. Falta concretar si se configura la emisión, su presentación u otro aspecto.
- Confirmó registrar entradas y salidas de caja ajenas a ventas, con concepto, responsable y permiso. Los gastos pagados desde caja se vinculan al registro del gasto para no duplicarlo.
- Confirmó conservar el importe original al separar cuentas: repartir proporcionalmente el importe de la línea con el redondeo acordado y dejar el resto en la cuenta de origen. Separar uno de tres productos con total registrado de 10,00 mueve 3,33 y deja 6,67; no se aplica el precio actual del catálogo ni se modifica el total conjunto.

### Opciones de configuración y continuidad de caja confirmadas — 19 de noviembre de 2026

El usuario respondió «sí» a las cuatro propuestas de la siguiente ronda:

- El negocio elige entre cobro rápido con efectivo exacto y captura de efectivo recibido con cálculo de cambio. En ambos casos se cobra el total completo; no se incorporan abonos ni saldo pendiente por pagos parciales. El modo rápido implica recibido igual al total y cambio cero. En el otro modo, recibido debe cubrir el total y cambio es recibido menos total; la entrada neta a caja es el total, no el efectivo recibido antes de devolver cambio.
- Los reembolsos se configuran por negocio: deshabilitados, solo devolución total, o devolución total y por productos/cantidades. Al habilitarlos se mantienen permiso, motivo, historial y límite del cobro menos reembolsos anteriores. No se autorizan importes libres de reembolso desligados de productos o cantidades.
- La configuración del recibo controla mostrarlo automáticamente tras cobrar o consultarlo cuando se necesite. El registro del cobro siempre se conserva y permite obtener el recibo después. No se exige mostrarlo en cada venta. Su contenido identifica negocio y cobro, fecha, responsable, productos, total, recibido y cambio; las reemisiones conservan el original y vinculan las correcciones.
- Se requiere caja abierta para registrar cobros y movimientos de efectivo. El cierre conserva conteo y diferencia; los movimientos posteriores pertenecen al nuevo turno. Reembolsar hoy una venta de ayer registra la salida en la caja abierta hoy y la vincula al cobro original. Las correcciones dejan trazabilidad y conservan el cierre anterior.

Quedan por precisar los casos de cancelación completa sin cobro y de cancelación de productos ya pagados cuando la configuración no permite el reembolso correspondiente. La coordinación entre dispositivos y el cierre con operaciones aún aisladas pertenecen a [Autoridad sobre mesas, cobros y cupos sin comunicación](05-autoridad-y-cupos-offline.md).

### Cancelaciones y cierre de la decisión — 19 de noviembre de 2026

El usuario confirmó ambas propuestas finales: una cuenta completamente cancelada sin cobro termina como cancelada sin cobrar cero; cancelar productos ya pagados incluye el reembolso correspondiente y se bloquea si la configuración no lo permite, hasta que una persona autorizada habilite la opción necesaria. Se conservan historial, motivo y reglas de inventario. Esto completa las decisiones de este ticket.

## Answer

Resolución acordada con el usuario el 19 de noviembre de 2026. Esta sección consolida las decisiones; los comentarios anteriores conservan la conversación y las propuestas reemplazadas.

### Alcance y configuración por negocio

El primer MVP cobra solo en efectivo y por el total completo de cada cuenta. No incluye tarjeta, transferencia, verificación bancaria, abonos, combinación de medios ni división de un importe entre pagos. Separar productos y cantidades antes de cobrar sigue permitido y es una operación distinta.

| Configuración | Opciones acordadas |
| --- | --- |
| Captura del efectivo | Cobro rápido con efectivo exacto; o captura de recibido con cálculo de cambio. |
| Reembolsos | Deshabilitados; solo devolución total; o devolución total y por productos/cantidades. |
| Presentación del recibo | Mostrar automáticamente después del cobro; o consultar cuando se necesite. |

Estas opciones complementan el cobro antes o después por tipo de atención ya acordado en [Turno de referencia y flujos manuales completos](02-turno-y-flujos-manuales.md). La configuración no elimina permisos ni historial. Las escrituras por chat aplican los [modos Manual y Auto](11-navegacion-chat-y-controles.md#modos-de-aprobación-de-escrituras), según la actualización del 23 de noviembre de 2026. El registro de cobros y recibos pertenece a Pedidos; no se añade otro módulo. Registrar movimientos de caja no exige habilitar Gastos; el vínculo con un gasto se utiliza cuando existe dicho registro, sin crear un gasto duplicado.

### Cobro, efectivo recibido y cambio

- Cobrar exige permiso y caja abierta, tanto en mesas como en mostrador o para llevar. Las peticiones por chat conservan revisión y aprobación del contenido exacto en Manual; Auto registra lo solicitado sin aprobación individual adicional, manteniendo las demás condiciones.
- En cobro rápido se registra recibido igual al total y cambio cero. En captura de recibido, el importe debe cubrir todo el total; si es menor no se confirma el cobro. El cambio es recibido menos total.
- Una cuenta de 8.000 pagada con 10.000 registra cambio de 2.000 y entrada neta a caja de 8.000. No se contabilizan los 10.000 como ingreso neto.
- Se aplican los enteros en unidades menores, precisión y redondeo de [Configuración internacional y política monetaria](07-configuracion-internacional.md), sin cálculos monetarios en coma flotante binaria.
- Registrar localmente un cobro físico no lo vuelve pendiente de cobrar por faltar sincronización. Reintentar una confirmación o sincronizarla no genera otro cobro ni otro movimiento de caja.

### Cuenta pagada, servicio terminado y mesa disponible

Son hechos distintos. Una cuenta pagada puede tener entregas pendientes; terminar las entregas tampoco demuestra el pago. La cuenta termina cuando queda pagada y sin productos pendientes de entregar o cancelar.

Si Luis paga y después pide otro café, se crea otra cuenta vinculada a su nombre y mesa. La cuenta ya pagada conserva sus productos e importes; no se reabre para añadir consumos nuevos.

Una cuenta completamente cancelada sin haber cobrado termina como cancelada, conservando historial y motivo, sin generar un cobro de cero. Se aplican las reglas de reservas, consumos y pérdidas ya acordadas.

En una mesa compartida, terminar la cuenta de Luis no termina la de Ana. Atención libera explícitamente la mesa cuando todas sus cuentas hayan terminado, incluidas las que terminaron canceladas. Cerrar caja o cambiar de día operativo no cierra cuentas ni libera mesas.

### Correcciones, cancelaciones pagadas y reembolsos

- Un cobro confirmado no se borra ni se sobrescribe. Toda corrección o reembolso conserva el original, queda vinculado a él y exige permiso y motivo.
- Corregir un registro erróneo y devolver dinero físicamente son acciones distintas. Solo el reembolso real representa una salida efectiva de dinero; una corrección conserva la trazabilidad del registro corregido sin inventar una devolución física.
- Según la configuración, puede devolverse el cobro completo o lo correspondiente a productos y cantidades concretos. No se admite un importe libre desligado de ellos ni se devuelve más de lo cobrado menos reembolsos anteriores.
- Cancelar productos ya pagados incluye su reembolso. Si la configuración impide la devolución correspondiente, se bloquea la operación hasta que una persona autorizada habilite la opción necesaria. No se eliminan los productos cobrados dejando el dinero sin explicar.
- Cobrar, corregir o reembolsar no repite consumos ni repone existencias automáticamente. La devolución física y su posible reposición se registran conforme a [Productos terminados, recetas y alcance de producción](03-productos-recetas-y-produccion.md).
- Una venta por importe, como «2000 de pan», conserva ese importe sin deducir cantidades físicas ni consumo de harina. Su línea puede reembolsarse íntegra cuando la configuración lo permita; no se inventan cantidades de pan para justificar la operación.

### Separación de cuentas e importes

Se redistribuyen productos y cantidades aún no cobrados, conservando sus precios e importes registrados. El importe de la parte trasladada se obtiene proporcionalmente de la línea registrada y se redondea según la política acordada; la cuenta de origen conserva la diferencia exacta. Trasladar toda la cantidad restante mueve todo su importe restante.

Separar uno de tres productos con total registrado de 10,00 mueve 3,33 y deja 6,67. La suma sigue siendo 10,00, incluso después de separaciones sucesivas. No se recalcula con el catálogo actual ni se duplican ventas, reservas o consumos. Una venta por importe sin cantidad física no se convierte en una división arbitraria de dinero: puede trasladarse su línea completa.

### Recibos internos

El registro del cobro siempre se conserva y permite obtener su recibo, aunque el negocio no lo muestre automáticamente. El recibo identifica negocio y cobro, fecha, responsable, productos, total, efectivo recibido y cambio.

Consultar o reemitir conserva los importes originales y no crea otra venta, cobro ni consumo. Las correcciones y reembolsos quedan vinculados al registro original, sin reescribirlo. El recibo es interno y no constituye factura fiscal. La decisión no exige instalar una impresora ni contratar un servicio de emisión.

### Apertura, movimientos y cierre de caja

- La apertura registra el fondo inicial. Se requiere caja abierta para registrar cobros y movimientos efectivos de dinero.
- Se registran entradas y salidas ajenas a ventas, como añadir cambio o retirar efectivo, con concepto, responsable y permiso. Un gasto pagado desde caja se vincula al gasto existente sin duplicarlo.
- El efectivo esperado parte del fondo inicial, suma entradas netas y resta salidas efectivas, incluidos reembolsos y gastos pagados desde caja. Un movimiento vinculado se cuenta una sola vez. Las correcciones de registros quedan trazadas.
- El cierre registra efectivo esperado, efectivo contado y diferencia. No incluye desglose por denominaciones ni conciliación bancaria. Una diferencia queda registrada; no se inventa una venta para cuadrarla.
- El cierre conserva su conteo y diferencia. Los movimientos posteriores pertenecen al nuevo turno. Un reembolso de una venta de ayer sale de la caja abierta hoy y sigue vinculado al cobro original; las correcciones conservan el cierre anterior y dejan trazabilidad.
- Cerrar caja no exige cerrar cuentas de clientes pendientes ni confunde el turno de caja con el día operativo.

### Criterios de aceptación para implementación posterior

- Ambos modos cobran el total; recibido insuficiente no confirma un cobro. El modo rápido registra cambio cero y el otro calcula el cambio exacto.
- Repetir confirmación, recepción o reemisión no duplica cobros, movimientos, ventas ni consumos.
- Cobrar antes de entregar mantiene visibles las entregas pendientes. Terminar una cuenta de una mesa compartida conserva las demás activas.
- Una cuenta totalmente cancelada sin cobro termina sin un cobro ficticio. Cancelar productos pagados exige el reembolso permitido correspondiente.
- Separar cuentas conserva exactamente el total registrado; cambiar el catálogo no lo altera.
- Reembolsos sucesivos no superan el cobro original y respetan la configuración y permisos.
- Un recibo no mostrado automáticamente sigue disponible y conserva el original al reemitirse.
- Un gasto vinculado a una salida de caja no duplica el gasto ni la salida. Un reembolso posterior al cierre pertenece a la caja actual y conserva el cierre anterior.

### Continuidad del mapa

[Autoridad sobre mesas, cobros y cupos sin comunicación](05-autoridad-y-cupos-offline.md) debe decidir el alcance de la autoridad de cobro, reparto y traspaso de caja, disponibilidad de cuentas para cobrar y reembolsar sin comunicación, aplicación de configuración durante el aislamiento y cierre con operaciones pendientes de otros dispositivos. Estas reglas funcionales no demuestran que varios celulares aislados conozcan todos los cobros ni autorizan dos autoridades simultáneas.

[Navegación y operación por chat y controles](11-navegacion-chat-y-controles.md) aplicará los modos de cobro, recibo y reembolso, la separación de estados y los controles de caja sin volver a decidir su comportamiento. [Validación técnica y condiciones de salida del piloto](09-validacion-y-salida-del-piloto.md) incorporará los criterios anteriores a la validación futura.
