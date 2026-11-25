# Turno de referencia y flujos manuales completos

Labels: wayfinder:grilling
Type: grilling
Status: resolved
Parent: ../map.md
Assignee: acbc
Blocked by: 01

## Question

¿Cómo transcurre un turno representativo, de abrir la atención o vender en mostrador a preparar, entregar, cobrar y cerrar, y qué persona y dispositivo realizan cada paso?

Usar la panadería de siete mesas como caso de validación, incluyendo mostrador y para llevar cuando corresponda. Determinar equipo simultáneo y celulares objetivo sin convertir esas cantidades en límites universales. Describir también qué flujo conserva un negocio al deshabilitar módulos opcionales, sin crear variantes de producto por país o tipo de negocio.

Depende de [Módulos iniciales, dependencias y desactivación](01-modulos-y-dependencias.md).

## Comments

### Equipo y corrección del flujo — 18 de noviembre de 2026

- El usuario confirmó el escenario de tres personas simultáneas, cada una con celular: atención de mesas y mostrador, preparación y cobro. Es un caso de validación, no un límite universal.
- Rechazó fijar para mesas la secuencia propuesta de registrar, confirmar, preparar, entregar y cobrar. Indicó que en atención se anota «lo que se ha pasado»; queda por precisar con un ejemplo qué hecho registra esa expresión.
- No eligió el flujo de mostrador propuesto. Pidió que el funcionamiento pueda configurarse, por ejemplo para cobrar antes o después, y expresó que las acciones se hagan mediante chat o peticiones.
- Sigue pendiente precisar las opciones de configuración y qué acciones cubre el chat. No se ha acordado un constructor de flujos ni reemplazar la operación manual disponible sin IA.

### Configuración, chat y precios visibles — 18 de noviembre de 2026

- El usuario aceptó distinguir las peticiones de productos por preparar del registro de productos ya entregados, e insistió en que sea configurable. Falta concretar dónde se elige cada modalidad.
- Aceptó configurar por negocio el cobro antes o después y la necesidad de seguimiento de preparación, con opciones concretas en lugar de un constructor de flujos arbitrarios.
- Aceptó el chat como forma principal de operar, con revisión y confirmación de las acciones interpretadas y controles manuales disponibles sin conexión. El registro de cobros sigue sujeto a permisos y confirmación.
- Añadió que los precios deben verse fácilmente en la interfaz. Esto complementa la operación por chat; todavía no se ha elegido una composición de pantallas.

### Flujos por tipo de atención y mesas compartidas — 18 de noviembre de 2026

- El usuario confirmó configurar el funcionamiento habitual por negocio y tipo de atención: mesas y mostrador/para llevar, con cobro antes o después y registro por preparar o ya entregado.
- Confirmó acumular productos sucesivos en una cuenta, y mantener ventas independientes sin mesa para mostrador o para llevar.
- Precisó que una mesa física puede compartirse entre varias cuentas separadas, identificadas por nombre: por ejemplo, «Luis» dentro de «Mesa 4». La mesa no determina una única cuenta.
- Queda pendiente precisar si también se separan productos de una cuenta existente y cómo se termina la atención de cada cuenta dentro de la mesa compartida. No se ha acordado dividir un importe en pagos parciales.

### Separación de cuentas y acciones directas — 18 de noviembre de 2026

- El usuario aceptó separar productos y cantidades de una cuenta existente antes de cobrarlos: por ejemplo, pasar dos de tres cafés a la cuenta «Luis». No se acordó dividir solo el importe ni mover consumos ya cobrados.
- Aceptó usar la cuenta abierta como contexto del chat, salvo que se indique otra explícitamente. Ante una mesa con varias cuentas sin destino claro, el modelo pregunta cuál.
- Precisó que el modelo debe preguntar cuando no entienda la petición y que las acciones también deben poder realizarse aparte del chat, mediante controles de la interfaz. La vía manual es una alternativa habitual de operación, además de servir sin IA o sin conexión.
- La responsabilidad de marcar preparación y entrega sigue pendiente; los detalles de cierre, cobro y liberación de mesa pertenecen a [Cobros, recibos y cierre de cuentas](04-cobros-recibos-y-cierre.md).

### Preparación y entrega — 18 de noviembre de 2026

El usuario confirmó que, con seguimiento de preparación habilitado, quien prepara marca productos como listos y quien atiende marca su entrega, por producto y cantidad. Se permiten entregas parciales; un producto registrado como ya entregado entra directamente en esa condición.

## Answer

### Turno de referencia y configuración

El caso de validación es la panadería de siete mesas, con tres personas simultáneas y un celular por persona: atención de mesas y mostrador, preparación y cobro. Estas cantidades no son límites universales ni definen roles de permisos obligatorios.

Cada negocio configura el funcionamiento habitual por tipo de atención: mesas y mostrador/para llevar. Las opciones acordadas son cobrar antes o después, llevar o no seguimiento de preparación, y registrar productos por preparar o ya entregados. No se establece una secuencia universal ni un constructor de flujos arbitrarios. El cobro, la entrega y la sincronización mantienen estados independientes.

### Cuentas y atención

- En mesas se acumulan productos sucesivos en una cuenta. Una mesa física puede tener varias cuentas independientes con nombre, como «Luis» y «Ana» dentro de «Mesa 4»; no se divide físicamente la mesa.
- Mostrador y para llevar usan cuentas de venta independientes sin exigir una mesa.
- Se pueden separar productos y cantidades aún no cobrados entre cuentas: de tres cafés en una cuenta común, pasar dos a «Luis». Esto redistribuye consumos existentes; no representa una venta o entrega nueva.
- Separar cuentas no autoriza dividir únicamente el importe, pagos parciales ni mover productos ya cobrados. Esas ampliaciones no se han acordado.

### Registro, preparación y entrega

La persona de atención registra productos en la cuenta de destino. Si son productos por preparar y el seguimiento está habilitado, la persona de preparación los marca listos y atención registra su entrega. Si ya se entregaron, se registran directamente como entregados, sin volver a enviarlos a preparación.

El seguimiento distingue productos y cantidades: en la cuenta de Luis pueden estar entregados dos cafés y seguir pendiente un pan. Una entrega parcial no equivale a un pago parcial. Sin seguimiento de preparación no se exige pasar por una cola o una marca de listo para registrar lo entregado.

La persona encargada de cobro registra el cobro autorizado antes o después, según la configuración. Cobrar no demuestra por sí solo que todo se haya entregado. Las condiciones exactas para cerrar una cuenta, liberar una mesa compartida y terminar caja se resolverán en [Cobros, recibos y cierre de cuentas](04-cobros-recibos-y-cierre.md); este recorrido no las da por decididas.

### Chat y controles de la interfaz

El chat es una forma principal de operar, y las acciones también están disponibles directamente en la interfaz como vía habitual, además de permitir operar manualmente sin IA o sin conexión. Los precios de venta deben verse fácilmente en la interfaz.

El chat usa la cuenta abierta como contexto salvo que la petición indique otra. «Añade un pan» puede dirigirse a la cuenta abierta de Luis; «añade un pan a Ana en mesa cuatro» indica otro destino. Si falta claridad sobre la acción, producto, cantidad o cuenta, el modelo pregunta antes de proponer un cambio; no adivina entre cuentas de una mesa compartida.

Las escrituras interpretadas por el chat aplican los [modos Manual y Auto](11-navegacion-chat-y-controles.md#modos-de-aprobación-de-escrituras), acordados el 23 de noviembre de 2026, siempre sujetas a permisos. Manual muestra el contenido exacto para aprobar; Auto ejecuta lo solicitado sin esa aprobación adicional. Registrar un cobro no mueve dinero ni verifica automáticamente una transferencia. La disposición de pantallas, selección visible de cuenta, precios y confirmaciones se decidirá en [Navegación y operación por chat y controles](11-navegacion-chat-y-controles.md).

### Módulos opcionales y límites del recorrido

Según [Módulos iniciales, dependencias y desactivación](01-modulos-y-dependencias.md), Pedidos conserva ventas sin mesa cuando Mesas está deshabilitado y funciona sin Inventario, sin prometer existencias controladas. Gastos y Notas no son pasos obligatorios de una venta. Si Pedidos está deshabilitado, no se crean ventas nuevas, pero los módulos independientes conservan su funcionamiento; Mesas requiere Pedidos.

El reparto de personas no demuestra coordinación inmediata entre celulares aislados. La preparación offline, autoridad de cobro, separación de cuentas entre dispositivos y sincronización se concretarán en [Autoridad sobre mesas, cobros y cupos sin comunicación](05-autoridad-y-cupos-offline.md). Las reglas de reserva y consumo, incluso al registrar una entrega ya realizada, siguen en [Productos terminados, recetas y alcance de producción](03-productos-recetas-y-produccion.md).
