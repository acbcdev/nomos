# Productos terminados, recetas y alcance de producción

Labels: wayfinder:grilling
Type: grilling
Status: resolved
Parent: ../map.md
Assignee: acbc
Blocked by: 01, 02

## Question

¿Qué se contabiliza como producto terminado, qué se prepara contra un pedido y cómo entran al inventario los productos elaborados antes de venderse?

Resolver el caso concreto de una hornada de panes frente a una bebida preparada al pedir. Definir si el primer MVP incluye transformación por lotes o entradas manuales de productos terminados, evitando descontar harina de nuevo al vender un pan ya producido. Fijar reserva, consumo, merma y devolución para los casos elegidos. Distinguir la receta estructurada de inventario de una receta escrita en Notas, sin conversiones automáticas del texto.

A partir de [Módulos iniciales, dependencias y desactivación](01-modulos-y-dependencias.md), precisar cómo establecer existencias fiables al reactivar Inventario después de vender sin ese módulo. Distinguir precio de venta, precio de compra y costo de elaboración; decidir qué datos de costos se registran y cómo se obtienen para los casos elegidos, sin exigir Inventario para vender ni inventar márgenes cuando falten datos.

Contrastar las reglas con el registro de productos ya entregados, las entregas parciales por cantidad y la separación de productos aún no cobrados entre cuentas acordados en [Turno de referencia y flujos manuales completos](02-turno-y-flujos-manuales.md). Separar cuentas no representa una venta nueva: precisar cómo conservar reservas y consumos sin duplicarlos.

Depende de [Módulos iniciales, dependencias y desactivación](01-modulos-y-dependencias.md) y [Turno de referencia y flujos manuales completos](02-turno-y-flujos-manuales.md).

## Comments

### Producción configurable y reactivación — 18 de noviembre de 2026

- El usuario pidió que el manejo de producción sea configurable y priorizó registrar cuánto se hizo de cada producto, con el ejemplo «8 lb de pan X». Falta precisar si esa cantidad representa producto terminado o un ingrediente usado, así como la relación entre la unidad de producción y la de venta. No se da por aceptada la propuesta de excluir transformación por lotes.
- Confirmó exigir un conteo físico para restablecer existencias al reactivar Inventario después de operar sin él. Se conserva el historial y no se descuentan retrospectivamente las ventas de ese período para reconstruir existencias.
- La facilidad de uso y una buena UX son prioridades explícitas. La configuración y el registro de producción deben discutirse con ese criterio.

### Harina utilizada y venta por importe — 18 de noviembre de 2026

- El usuario aclaró que «8 lb» significa harina utilizada para elaborar un tipo de pan, no peso de pan terminado. Contar cada pan resulta difícil en su operación.
- Describió ventas por importe, por ejemplo «2000 de pan» o «4000 de pan», cuya cantidad física puede variar porque se entrega pan adicional. No corresponde deducir una cantidad exacta de panes ni un consumo exacto de harina por venta a partir de esos importes.
- Queda por acordar la propuesta de configurar por producto el control de ingredientes consumidos en producción sin exigir contar el producto terminado, y registrar estas ventas por importe. Todavía no se decidió cómo registrar otros ingredientes, disponibilidad del pan o costos; el ticket sigue reclamado.

### Objeción de facilidad de uso — 18 de noviembre de 2026

- El usuario no aceptó la propuesta anterior: considera que puede generar resistencia porque no resulta fácil de usar. La configuración por producto y el flujo propuesto no son decisiones cerradas.
- Antes de reformular la solución, falta conocer en qué momento y cómo se conoce o anota actualmente la harina utilizada para cada tipo de pan. La siguiente conversación debe partir de esa rutina, evitando añadir configuración o registros obligatorios sin validarlos con el usuario.

### Rutina actual de producción — 18 de noviembre de 2026

- El usuario aclaró que actualmente no se registra la producción ni la harina utilizada: se prepara cierta cantidad de cada tipo de pan. Por tanto, pedir ese registro en Nomos añadiría una tarea nueva; no sustituiría un registro existente.
- Queda por decidir si ese registro adicional es opcional para este caso y qué información de inventario espera obtener el negocio sin él. No se ha aprobado estimar consumos a partir del importe vendido ni exigir conteos de panes.

### Ventas y costo a partir de comprobantes y recetas — 18 de noviembre de 2026

- El usuario indicó que le interesa cuánto se vendió de pan y propuso obtener el costo usando recibos de compra y las recetas que deberían estar en Notas.
- Esta propuesta debe concretarse frente al acuerdo previo de Notas como texto simple: todavía no se ha autorizado extraer automáticamente una receta para calcular costos o modificar inventario.
- Distinguir el precio de ingredientes obtenido de compras, el costo de ingredientes de una receta según sus cantidades y el costo efectivamente atribuible al pan vendido. Sin producción o rendimiento conocidos, compras y recetas no demuestran por sí solas el costo real de las ventas ni la utilidad del día.
- La siguiente decisión es si se admite calcular el costo estimado de ingredientes de una receta de Notas, con ingredientes y cantidades revisados, sin descontar existencias por el mero hecho de escribirla o calcularla. No se ha decidido aún cómo elegir precios entre compras ni tratar datos faltantes.

### Receta como tipo de nota — 18 de noviembre de 2026

- El usuario aceptó la propuesta de calcular el costo de ingredientes de una receta usando comprobantes de compra y precisó que Receta debe ser un tipo de nota.
- Se escribe la receta normalmente y se presentan los ingredientes y cantidades interpretados para revisión al crearla; no se exige configurar la misma receta en otro lugar. Las modificaciones de ingredientes o cantidades también requieren revisar el contenido cambiado, según la confirmación exacta de escrituras acordada para el chat.
- Esta decisión amplía el alcance previo de Notas como texto simple: se mantienen los apuntes generales y se incorpora el tipo Receta con datos de ingredientes y cantidades revisados para calcular costos. No autoriza un sistema genérico de tipos de nota.
- Crear, consultar o calcular una receta no registra producción ni descuenta existencias. El cálculo corresponde al costo estimado de sus ingredientes, no a una medición del costo real de lo vendido ni a la ganancia del día.
- Sigue pendiente elegir qué precio de compra usar cuando haya varios comprobantes y cómo completar ingredientes sin precio conocido. El ticket continúa reclamado por las demás reglas de inventario y producción aún abiertas.

### Formato fijo de Receta — 18 de noviembre de 2026

- El usuario precisó que Receta debe tener un formato más fijo para que la aplicación pueda establecer las relaciones fácilmente. Esto reemplaza la propuesta de depender de la interpretación de una receta escrita libremente como vía principal de registro.
- Se mantiene Receta como tipo de nota; los ingredientes, cantidades y unidades se registran en campos definidos. Falta validar el formato concreto y la relación entre cada ingrediente de la receta y el ingrediente identificado en las compras.
- El usuario respondió «sí, pero» a la propuesta de usar el precio de compra más reciente y luego explicó su objeción sobre el formato de la receta. La propuesta de precios y datos faltantes se incorporará al resumen para confirmar el conjunto; no se da por cerrado el ticket.

### Gas y otros costos de elaboración — 18 de noviembre de 2026

- El usuario señaló los costos adicionales como gas y otros gastos que no aparecen en el cálculo de ingredientes propuesto. Falta decidir cómo incluirlos o presentarlos; no se da por aceptado que el costo de ingredientes represente el costo total de elaboración.
- Propuesta por validar: permitir conceptos e importes adicionales estimados para las cantidades de cada receta y mostrar su suma junto al costo de ingredientes como costo estimado de elaboración. Un comprobante de gas compartido no determina por sí solo qué parte corresponde a una receta; no se ha aprobado ningún reparto automático ni un cálculo de ganancia real de las ventas.
- El formato concreto de la receta, la política de precios y los costos adicionales siguen pendientes de confirmación conjunta.

### Costos adicionales aceptados — 18 de noviembre de 2026

- El usuario aceptó una sección opcional de costos adicionales estimados en la nota de tipo Receta, con concepto e importe para preparar las cantidades indicadas en esa receta, por ejemplo gas o energía.
- Se muestran por separado el costo de ingredientes calculado con precios de compra, los costos adicionales estimados por el negocio y su suma como costo estimado de elaboración.
- Un comprobante de un gasto compartido no se reparte automáticamente entre recetas. Estos importes no registran un nuevo gasto ni prueban que se haya realizado una preparación; no deben duplicar gastos registrados ni movimientos de inventario.
- Esta aceptación cierra la pregunta sobre incluir costos adicionales; las reglas de producción, existencias y ventas por importe aún requieren terminar la conversación.

### Venta diaria de pan sin conteo — 18 de noviembre de 2026

- El usuario aceptó que para vender este pan baste registrar un importe, como «2000 de pan X», sin exigir registrar producción ni contar panes.
- La receta queda como referencia de costo estimado para sus cantidades. Con esos registros se conocen las ventas por importe, pero no se determinan existencias de pan ni consumo real de harina.
- Esta regla corresponde al pan del ejemplo; no elimina el control de existencias de otros productos ni resuelve cómo consumir ingredientes de preparaciones contra pedido cuando Inventario está habilitado.

### Precios y control configurables — 19 de noviembre de 2026

- El usuario respondió «sí configurable» a las tres propuestas: usar el precio de compra más reciente como referencia de costos y señalar datos incompletos, controlar cantidades de productos vendidos por unidad y consumir ingredientes mediante receta para preparaciones contra pedido con Inventario habilitado.
- La aceptación está condicionada a que ese comportamiento sea configurable. No se interpreta como imponer control de unidades o consumo de ingredientes a todos los productos. Falta concretar el alcance de configuración y los momentos de reserva y consumo.
- Se propone elegir el control por producto una vez (sin control, existencias del producto o ingredientes de receta), manteniendo la venta diaria sin preguntas adicionales de configuración. Para costos, se propone el último precio de compra como referencia sugerida y permitir un precio manual identificado como tal; falta confirmarlo.

### Configuración, reservas y alcance de producción aceptados — 19 de noviembre de 2026

El usuario aceptó las tres recomendaciones completas:

- El control se elige por producto una vez: sin control, existencias del producto o consumo de ingredientes mediante receta. No se vuelve a preguntar en cada venta. El control requiere Inventario habilitado; el modo sin control permite el caso de venta de pan por importe.
- El costo toma como referencia sugerida el último precio de compra conocido y permite un precio manual identificado como tal. Si falta un precio, el costo se indica como incompleto, con posibilidad de completarlo manualmente.
- Al registrar un pedido pendiente con control habilitado, se reserva lo necesario del disponible. Un producto terminado se descuenta al entregarlo. Los ingredientes de una preparación se descuentan al marcarla lista; si no se sigue la preparación, al registrar su entrega. Registrar algo ya entregado descuenta directamente, sin repetir el movimiento si ya existía.
- Cobrar o separar productos y cantidades entre cuentas conserva las reservas y consumos existentes, sin duplicarlos. Las cantidades entregadas parcialmente se tratan de forma independiente de las pendientes.
- El primer MVP permite entradas manuales de productos terminados y deja fuera la transformación automática de ingredientes en una hornada. No se exige ese registro al pan vendido por importe sin control.

Faltan acordar cancelaciones, pérdidas y devoluciones, y precisar el uso de recetas existentes al desactivar Notas para conservar la independencia de los módulos.

### Cancelaciones, pérdidas, devoluciones y Notas aceptados — 19 de noviembre de 2026

El usuario aceptó las tres recomendaciones: liberar reservas si se cancela antes del consumo, conservar los ingredientes ya consumidos, registrar pérdidas y devoluciones con permiso específico y mantener utilizables las recetas guardadas al desactivar Notas. Crear o editar recetas requiere Notas habilitado.

## Answer

Resolución acordada con el usuario el 19 de noviembre de 2026. Esta sección consolida las decisiones; los comentarios anteriores conservan la conversación y las propuestas reemplazadas.

### Control configurable por producto

Cada producto se configura una vez, sin preguntar de nuevo en cada venta:

| Control | Comportamiento |
| --- | --- |
| Sin control | Registra ventas sin exigir existencias o registrar producción. |
| Existencias del producto | Registra entradas manuales del producto terminado y descuenta las cantidades entregadas. No vuelve a descontar ingredientes de su elaboración. |
| Ingredientes de receta | Reserva y consume ingredientes de una receta para las preparaciones contra pedido. |

Los dos controles de existencias requieren Inventario habilitado. Pedidos sigue funcionando sin Inventario, según [Módulos iniciales, dependencias y desactivación](01-modulos-y-dependencias.md).

En el caso del pan, «8 lb» significa harina utilizada, no peso de pan terminado. Hoy no se registra esa producción y contar panes añadiría trabajo. Se acepta vender «2000 de pan X» sin exigir registrar producción, contar panes ni asignar un número fijo de panes al importe. Se conocen las ventas registradas; no se calculan existencias de ese pan ni consumo real de harina con esos datos. La receta sirve como referencia de costo, sin representar una producción realizada.

El primer MVP incluye entradas manuales de productos terminados para quien elija controlarlos. La transformación automática de ingredientes en una hornada queda fuera de este MVP. No se exige esa entrada manual al pan vendido sin control.

### Receta como tipo de nota y costos

Notas conserva apuntes generales e incorpora Receta como tipo de nota de formato fijo, con ingredientes, cantidades y unidades. La preferencia final reemplaza la propuesta inicial de depender de interpretar una receta escrita libremente. La relación entre ingredientes de compras, cantidades base de la receta y cantidades vendidas se concreta en [Cantidades y unidades entre compras, recetas y ventas](12-cantidades-unidades-y-recetas.md).

El costo de ingredientes usa como referencia sugerida el último precio de compra conocido y permite indicar un precio manual identificado como tal. Si falta un precio, se muestra costo incompleto y puede completarse manualmente; no se inventa el dato faltante.

La receta permite añadir costos adicionales estimados opcionales, con concepto e importe para sus cantidades, como gas o energía. Se muestran por separado costo de ingredientes, costos adicionales y su suma como costo estimado de elaboración. Un comprobante de un gasto compartido no determina por sí solo su reparto entre recetas.

El precio de venta, el precio de compra y el costo estimado de elaboración son datos distintos. El costo de la receta no demuestra el costo real del pan vendido ni la ganancia del día. No se presenta como costo completo si faltan conceptos.

Crear, consultar o calcular una receta no registra producción, consumo de inventario ni un gasto nuevo. Los costos adicionales no duplican gastos registrados. Se mantienen los permisos de acceso a costos acordados en la base del producto.

### Reserva y consumo por cantidad

Con control de existencias habilitado:

| Hecho registrado | Efecto |
| --- | --- |
| Añadir un pedido pendiente | Reserva lo necesario del disponible, sin registrar aún su consumo. |
| Entregar un producto terminado | Descuenta las cantidades entregadas del producto. |
| Marcar lista una preparación con seguimiento | Descuenta los ingredientes correspondientes a la cantidad preparada. |
| Entregar una preparación sin seguimiento | Registra el consumo de ingredientes correspondiente a la cantidad entregada. |
| Registrar productos ya entregados | Registra directamente el consumo que corresponda, sin repetir uno ya existente. |
| Cobrar o separar cuentas | Conserva las reservas y consumos existentes, sin repetirlos. |

Las cantidades pendientes, listas y entregadas se distinguen, respetando las entregas parciales acordadas en [Turno de referencia y flujos manuales completos](02-turno-y-flujos-manuales.md). Una separación redistribuye productos y cantidades aún no cobrados; no crea otra venta, preparación o entrega.

### Cancelaciones, pérdidas y devoluciones

- Cancelar antes de consumir libera lo reservado. Los ingredientes de algo ya preparado permanecen consumidos.
- Si se desecha una preparación, se registra la pérdida sin descontar otra vez sus ingredientes ya consumidos.
- Las pérdidas de existencias se registran por cantidad y motivo, con permiso específico.
- Una devolución repone existencias solo si el producto realmente vuelve a estar disponible para vender, con permiso específico. No repone automáticamente ingredientes de una preparación ni equivale a un reembolso.
- Estas reglas no obligan a contar el pan vendido sin control. Las correcciones de cobros y reembolsos se deciden en [Cobros, recibos y cierre de cuentas](04-cobros-recibos-y-cierre.md).

### Reactivación y módulos independientes

Reactivar Inventario después de operar sin él requiere un conteo físico para restablecer existencias fiables. Se conserva el historial; no se reconstruyen existencias descontando retrospectivamente las ventas del período sin control.

Inventario puede seguir usando recetas ya guardadas aunque se desactive Notas. Crear o editar recetas requiere Notas habilitado; consumir ingredientes de una receta guardada es una operación de Inventario. Esto conserva la independencia de los módulos, sin eximir los permisos ni las condiciones generales de desactivación ya acordadas.

### Continuidad del mapa

Se abre [Cantidades y unidades entre compras, recetas y ventas](12-cantidades-unidades-y-recetas.md) para decidir la base de cantidades, equivalencias y correspondencia de ingredientes sin exigir contar el pan. Los cupos, la coordinación entre dispositivos y los cambios de configuración durante el aislamiento siguen en [Autoridad sobre mesas, cobros y cupos sin comunicación](05-autoridad-y-cupos-offline.md); las correcciones monetarias siguen en [Cobros, recibos y cierre de cuentas](04-cobros-recibos-y-cierre.md).
