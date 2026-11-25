# Navegación y operación por chat y controles

Labels: wayfinder:grilling
Type: grilling
Status: resolved
Parent: ../map.md
Assignee: acbc
Blocked by: 01, 02, 03, 04

## Question

¿Cómo se organizan la navegación móvil, el contexto visible de mesa y cuenta, los precios de venta y las acciones equivalentes por chat y controles directos para operar sin ambigüedad?

Definir el recorrido de selección de mesa y cuenta —incluidas cuentas con nombre en mesas compartidas y ventas sin mesa—, consulta de productos y precios, separación de productos aún no cobrados, preparación y entrega por cantidad. Precisar dónde se muestra la acción interpretada para confirmarla, cómo se pide una aclaración y cómo se accede a los controles directos cuando el chat no está disponible. Mantener visibles los módulos y acciones aplicables según configuración y permisos; no añadir capacidades nuevas.

La decisión es documental: no construir ni ejecutar un prototipo. shadcn/ui ya está elegido; consultar su skill si se entra en diseño de interfaz. No elegir un preset por anticipación ni convertir la discusión en una implementación.

Depende de [Módulos iniciales, dependencias y desactivación](01-modulos-y-dependencias.md) y [Turno de referencia y flujos manuales completos](02-turno-y-flujos-manuales.md).

Depende también de [Productos terminados, recetas y alcance de producción](03-productos-recetas-y-produccion.md). Incluir el registro de ventas por importe, como «2000 de pan X», sin exigir cantidades físicas, y evitar repetir la configuración del producto en cada venta. La confirmación de una acción debe distinguir claramente el importe vendido de las cantidades físicas controladas cuando correspondan.

Aplicar [Cobros, recibos y cierre de cuentas](04-cobros-recibos-y-cierre.md): modos de captura de efectivo, presentación configurable del recibo, correcciones y reembolsos según configuración y permisos, y apertura, movimientos y cierre de caja. Mostrar por separado cuenta pagada, servicio terminado y mesa disponible. Al pedir nuevos productos tras pagar se crea otra cuenta vinculada al nombre y mesa; no se modifica la cuenta pagada. Esta dependencia fija el comportamiento que la interfaz debe representar, sin añadir medios de pago ni abonos.

## Comments

### Navegación, cuenta, catálogo y propuestas confirmados — 19 de noviembre de 2026

El usuario respondió «sí» a las cuatro recomendaciones de la primera ronda:

- Navegación por módulos, con accesos dentro de Pedidos a Mesas, ventas sin mesa, Preparación y Caja, según configuración y permisos. Ocultar operaciones no autorizadas; mostrar deshabilitadas con explicación las acciones permitidas que temporalmente no pueden realizarse, como cobrar sin caja abierta.
- La cuenta es el espacio compartido por chat y controles directos. Mantener visibles mesa y nombre de cuenta, o la identificación de una venta sin mesa, junto al total, estado del pago y entregas pendientes. En una mesa compartida se elige explícitamente la cuenta; no se adivina el destino.
- Acceso permanente a Productos desde la cuenta, con catálogo buscable, nombres y precios de venta visibles antes de añadir. Un producto vendido por importe permite introducir el monto sin exigir unidades físicas ni repetir su configuración.
- Las acciones interpretadas se presentan dentro del chat como propuestas estructuradas con acción, cuenta de destino, productos, cantidades o importe y efecto económico; permiten confirmar, corregir o descartar. Si la petición apunta a otra cuenta, se destaca el destino. Ante ambigüedad se pregunta antes de presentar una propuesta confirmable.

El ticket continúa reclamado. Falta concretar la interacción para separar cuentas, preparar y entregar cantidades, y el acceso directo y revisión de operaciones de cobro y caja.

### Separación, preparación configurable y equivalencia de vías confirmadas — 19 de noviembre de 2026

- El usuario aceptó separar cuentas desde la cuenta de origen: seleccionar productos y cantidades aún no cobrados, elegir o crear destino y revisar ambos totales antes de confirmar. Una venta por importe se traslada como línea completa.
- Aceptó la vista conjunta de Preparación y la entrega desde cada cuenta, recordando explícitamente que funcionan bajo configuración. No se impone seguimiento de preparación donde esté deshabilitado ni se envían a preparación productos registrados como ya entregados.
- Aceptó los accesos directos a cobro, recibos, correcciones, reembolsos y caja. Precisó que «todo se podrá hacer desde su interfaz propia o del chat»: la equivalencia se aplica a las operaciones habilitadas del MVP, según configuración, permisos y condiciones de operación, no solo al registro de productos.

## Answer

Resolución acordada con el usuario el 19 de noviembre de 2026. Las siete recomendaciones y las precisiones sobre configuración y ambas vías de operación completan esta decisión documental.

### Navegación y acceso

La navegación se organiza por módulos. Pedidos ofrece accesos rápidos a Mesas, ventas sin mesa, Preparación y Caja cuando correspondan a la configuración y permisos. Mesas solo aparece para operar cuando está habilitado; Pedidos conserva ventas sin mesa al deshabilitarlo. Los demás módulos mantienen su propia interfaz.

Se ocultan las operaciones no autorizadas. Una acción autorizada pero temporalmente bloqueada permanece visible, deshabilitada y con explicación, como cobrar sin caja abierta. La navegación conserva el acceso al historial permitido de módulos desactivados, según [Módulos iniciales, dependencias y desactivación](01-modulos-y-dependencias.md), sin permitir operaciones nuevas de esos módulos.

### Cuenta y contexto visible

En atención con mesa se selecciona la mesa y, dentro de ella, se elige o crea la cuenta de destino. Si la mesa tiene varias cuentas, se elige explícitamente cuál. En mostrador o para llevar se abre una cuenta de venta independiente sin exigir mesa.

La cuenta es el espacio compartido por chat y controles directos. Se mantienen visibles su identificación —por ejemplo, «Mesa 4 · Luis» o una venta identificada de mostrador—, total, estado del pago y entregas pendientes. La cuenta abierta es el contexto del chat salvo destino explícito; si falta claridad, se pregunta. Pago, servicio y disponibilidad de mesa se presentan como hechos distintos.

Después de pagar, los productos nuevos se registran en otra cuenta vinculada al nombre y mesa. La cuenta pagada conserva su contenido, su cobro y las entregas que aún correspondan. La liberación de mesa es explícita y respeta la terminación de todas sus cuentas.

### Productos, precios y ventas por importe

Desde la cuenta existe acceso permanente a Productos: catálogo buscable con nombre y precio de venta visibles antes de añadir. El modo de venta corresponde a la configuración del producto; no se vuelve a preguntar en cada venta.

Para un producto vendido por importe se introduce el monto, como «2000 de pan X», sin exigir cantidades físicas. La revisión distingue ese importe de las cantidades físicas controladas cuando correspondan. Consultar precios o vender no da acceso implícito a costos restringidos.

### Separación de cuentas

Desde la cuenta de origen, «Separar cuenta» permite seleccionar productos y cantidades aún no cobrados, elegir o crear la cuenta de destino y revisar ambos totales antes de confirmar. Una venta por importe sin cantidad física se traslada como línea completa.

Se conservan importes, reservas y consumos según [Cobros, recibos y cierre de cuentas](04-cobros-recibos-y-cierre.md). La interfaz no presenta esta operación como pago parcial ni permite mover productos ya cobrados.

### Preparación y entrega bajo configuración

Cuando el seguimiento de preparación esté habilitado, Preparación presenta pendientes agrupados por mesa y cuenta, incluidas las ventas sin mesa, y permite a quien prepara marcar productos y cantidades como listos. Atención registra las cantidades entregadas desde la cuenta, incluidas entregas parciales.

Estas acciones respetan el funcionamiento configurado por negocio y tipo de atención, los permisos y el control por producto. Sin seguimiento de preparación no se exige cola ni marca de listo. Los productos registrados como ya entregados entran en esa condición y no se vuelven a enviar a preparación. La configuración y los hechos registrados determinan qué acciones corresponden; mostrar esta vista no demuestra conocer cambios de celulares aislados.

### Interfaz propia y chat para todas las operaciones

Cada operación habilitada del MVP puede realizarse desde su interfaz propia o solicitarse por chat. Esto comprende las operaciones de Pedidos, Mesas, Inventario, Gastos y Notas y las acciones de configuración ya incluidas para quien tenga permiso. La equivalencia no añade funciones al alcance.

Ambas vías respetan las mismas reglas, configuración, permisos y condiciones de operación. Los controles directos son una vía habitual, accesible sin que el chat deba funcionar. Sin IA o sin conexión se mantienen las operaciones manuales que estén habilitadas en esas condiciones; la equivalencia no promete interpretación de chat sin conexión ni nuevas autorizaciones offline.

### Modos de aprobación de escrituras

Actualización acordada el 23 de noviembre de 2026 durante [Validación técnica y condiciones de salida del piloto](09-validacion-y-salida-del-piloto.md). Sustituye la confirmación individual obligatoria en todas las escrituras por dos modos seleccionables:

- **Manual**: antes de escribir, presenta una propuesta estructurada con acción, destino, productos, cantidades o importe y efecto económico cuando corresponda. Permite aprobar, corregir o descartar; aprobar corresponde exactamente al contenido y destino mostrados.
- **Auto**: ejecuta las escrituras solicitadas explícitamente por la persona sin pedir aprobación individual adicional y muestra lo registrado. Se aplica a las operaciones habilitadas del MVP, sin una excepción implícita que reduzca el modo a añadir productos o notas. Registrar un cobro o reembolso sigue siendo distinto de mover dinero físico.

En ambos modos se mantienen configuración, permisos, validaciones, historial y bloqueos operativos. Una petición ambigua requiere aclaración antes de escribir. El destino explícito distinto de la cuenta abierta se destaca. Auto elimina el paso adicional de aprobación; no permite inventar peticiones, iniciar movimientos por decisión propia, habilitar operaciones fuera del MVP ni interpretar chat sin conexión. El modo puede cambiarse entre Manual y Auto y debe ser visible al operar. No altera las confirmaciones de los controles directos.

Leer un comprobante sigue produciendo una propuesta: su lectura por sí sola no pide registrar un gasto o entrada. La escritura posterior solicitada por la persona aplica el modo de aprobación elegido.

### Cobro, recibos y caja

La cuenta ofrece «Cobrar», con resumen del total y captura de efectivo conforme al modo configurado. Los recibos, correcciones y reembolsos se acceden desde el cobro registrado. Caja ofrece apertura, movimientos y cierre. Cada operación presenta sus datos para confirmarla y explica los bloqueos aplicables.

Se aplican las opciones de efectivo, reembolso y presentación del recibo ya acordadas. El chat permite solicitar estas mismas acciones aplicando el modo Manual o Auto, sin ampliar medios de pago ni introducir abonos.

### Criterios de aceptación para implementación posterior

- Una persona puede seleccionar una cuenta de mesa compartida o una venta sin mesa y conservar su contexto al alternar entre controles y chat.
- Los precios de venta se consultan antes de añadir; una venta por importe no exige inventar unidades físicas.
- Separar productos muestra origen, destino y ambos totales y conserva el total conjunto registrado.
- Preparación y entrega respetan la configuración: no se exige marcar listo sin seguimiento ni preparar de nuevo lo ya entregado.
- Las cantidades pendientes, listas y entregadas se distinguen cuando correspondan, incluso en entregas parciales.
- Cada operación habilitada tiene controles propios y puede solicitarse por chat con las mismas restricciones. Una petición ambigua no genera una escritura confirmable hasta aclararse.
- En Manual, la propuesta muestra destino y contenido exactos y no escribe antes de aprobar. En Auto, una petición explícita no requiere aprobación individual y muestra lo registrado. Ambos modos aclaran ambigüedades y respetan permisos y bloqueos; una petición dirigida a otra cuenta destaca ese destino.
- Un cobro puede completarse por controles directos sin depender de la IA y conserva revisión, permisos y configuración.
- Pago, servicio y disponibilidad de mesa son visibles por separado. Registrar nuevos productos tras pagar conserva intacta la cuenta pagada.
- Las operaciones no autorizadas se ocultan; las permitidas pero bloqueadas explican el motivo. El historial permitido sigue accesible tras desactivar un módulo.

### Continuidad del mapa

[Evaluación y límites de la IA del MVP](08-evaluacion-y-limites-ia.md) debe evaluar la cobertura de las operaciones habilitadas mediante peticiones por texto, sus aclaraciones, permisos y confirmaciones, incluida la equivalencia con las interfaces propias. No debe limitar la evaluación a añadir productos.

[Autoridad sobre mesas, cobros y cupos sin comunicación](05-autoridad-y-cupos-offline.md) y [Vigencia offline, revocación y recuperación de dispositivos](06-vigencia-permisos-y-recuperacion.md) conservan la decisión sobre disponibilidad y autoridad durante el aislamiento. Esta resolución define navegación e interacción; no adjudica autoridad entre dispositivos.
