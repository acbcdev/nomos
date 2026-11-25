# Autoridad sobre mesas, cobros y cupos sin comunicación

Labels: wayfinder:grilling
Type: grilling
Status: resolved
Parent: ../map.md
Assignee: acbc
Blocked by: 02, 03, 04, 07, 12

## Question

¿Qué comportamiento offline puede configurar cada negocio y qué reglas de autoridad sobre cuentas, cobros e inventario necesita cada opción para operar durante el aislamiento?

La asignación por mesa o cuenta y los cupos previos son propuestas que deben contrastarse con esa configuración, no restricciones universales ya cerradas. Mantener los módulos, flujos y permisos configurados; definir las opciones concretas y sus límites mediante la conversación.

Recorrer un turno concreto, incluyendo venta de mostrador, falta de cupo, cocina sin comunicación, caída súbita de red y un celular que vuelve online mientras otro sigue aislado. Determinar preparación del turno y relevo conforme a la elección posterior de cuentas compartidas y conciliación mediante UI. No mantener la garantía de impedir todo cobro concurrente entre celulares aislados cuando se ha elegido detectarlo y revisarlo después. Con Inventario deshabilitado no prometer disponibilidad controlada. Si no se acepta la política propuesta, elegir explícitamente la alternativa y sus riesgos antes de mantener garantías incompatibles con el flujo elegido.

Usar el escenario confirmado de atención, preparación y cobro en tres celulares, sin convertirlo en garantía de coordinación durante el aislamiento. Incluir varias cuentas con nombre en una mesa, separación de productos aún no cobrados y entregas parciales. Precisar el alcance de la autoridad —mesa o cuenta— y cómo se comunican preparación y entrega cuando los dispositivos no pueden intercambiar cambios. Conservar los controles directos de operación cuando el chat no esté disponible.

Aplicar la condición acordada en [Módulos iniciales, dependencias y desactivación](01-modulos-y-dependencias.md): no desactivar un módulo con operaciones dependientes activas o pendientes cuyo estado no pueda comprobarse. Definir cómo coordinar ese cambio con los dispositivos autorizados para operar sin conexión.

Aplicar [Configuración internacional y política monetaria](07-configuracion-internacional.md): decidir cómo entra en vigor un cambio de zona horaria o corte del día cuando hay dispositivos aislados, qué configuración usa cada operación y cómo se tratan referencias temporales dudosas. Conservar las jornadas anteriores y distinguir hora registrada al operar de recepción por el servidor, sin usar el reloj del celular como orden global ni reclasificar silenciosamente operaciones al sincronizar.

Depende de [Turno de referencia y flujos manuales completos](02-turno-y-flujos-manuales.md), [Productos terminados, recetas y alcance de producción](03-productos-recetas-y-produccion.md) y [Cobros, recibos y cierre de cuentas](04-cobros-recibos-y-cierre.md).

Depende también de [Cantidades y unidades entre compras, recetas y ventas](12-cantidades-unidades-y-recetas.md) para expresar cupos de ingredientes y consumos de preparaciones. Aplicar el control elegido por producto: no prometer existencias del pan vendido por importe sin control, y conservar reservas y consumos sin duplicarlos al separar cuentas o sincronizar preparación y entrega. Precisar cómo coordinar cambios de recetas, equivalencias, control por producto y conteos de reactivación con dispositivos aislados, respetando las relaciones conservadas por las cantidades ya registradas.

Aplicar la resolución de [Cobros, recibos y cierre de cuentas](04-cobros-recibos-y-cierre.md): cobro completo solo en efectivo y caja abierta obligatoria, movimientos vinculados sin duplicación, reembolsos configurables y cierres conservados. Decidir qué dispositivo o sesión puede abrir, operar y cerrar cada caja y cómo se traspasa esa autoridad. Precisar si puede cerrarse una caja mientras existen movimientos aislados aún desconocidos y cómo se presentan sus importes sin afirmar un total completo. Determinar qué información de una cuenta y sus reembolsos debe estar disponible antes de cobrar o devolver dinero sin comunicación, y cómo entran en vigor los cambios de configuración. No asumir que una cuenta cobrada en otro dispositivo ya es conocida ni que un reembolso puede autorizarse dos veces.

## Comments

### Continuidad offline y primera ronda — 19 de noviembre de 2026

El usuario respondió «sí» a las tres recomendaciones y recalcó que la aplicación debe seguir siendo funcional cuando falle internet, con tolerancia a esa caída.

- Durante el aislamiento, cada cuenta mantiene un único celular responsable de registrar sus cambios, incluido el cobro por una persona autorizada. Otro celular no cobra usando una copia posiblemente incompleta. Falta concretar si la asignación agrupa todas las cuentas de una mesa y cómo se prepara y traspasa sin dos responsables simultáneos.
- Para productos con control de inventario, se reparten previamente cantidades disponibles entre dispositivos. Agotar el cupo bloquea nuevas ventas controladas que lo requieran; no se utiliza el cupo de otro celular sin comunicación. Esto no impone conteo al pan vendido por importe sin control.
- Si los celulares no pueden comunicarse, atención y cocina coordinan verbalmente o en papel; la aplicación distingue información local de información pendiente de comunicar o registrar. No se promete recepción automática de pedidos ni de marcas de preparación entre dispositivos aislados.
- Esta confirmación no cierra el ticket: siguen pendientes caja, traspasos, sincronización parcial, configuración y los demás escenarios de la pregunta. El modo offline conserva los permisos y los controles directos, sin depender de la disponibilidad del chat.

### Sincronización manual e independencia de celulares — 19 de noviembre de 2026

- El usuario pidió una función para sincronizar iniciada por la persona, no sincronización automática. Recuperar internet no inicia por sí solo el intercambio de operaciones. Falta concretar la presentación de resultados, fallos y sincronización parcial.
- Ante la propuesta de agrupar todas las cuentas de una mesa en un único celular, pidió que cada celular funcione independientemente al entrar en modo offline. No se da por aceptada la asignación por mesa. Debe aclararse si esa independencia significa cuentas distintas por celular, incluso en la misma mesa, o modificar la misma cuenta desde celulares aislados; no se presume autorización para duplicar cobros ni para sobrescribir cambios.
- Aceptó una caja compartida con movimientos registrados por los dispositivos previamente autorizados, información parcial identificada durante el aislamiento y cierre definitivo solo después de reunir los movimientos de todos los participantes. La persona con permiso registra el cobro desde el celular responsable de la cuenta, según la primera ronda, salvo revisión explícita posterior.
- Sigue pendiente confirmar la asignación estable de cuentas antes de la caída: la respuesta a esa propuesta se centró en solicitar sincronización manual y no se interpreta como aceptación inequívoca de todos los detalles del traspaso.

### Alcance de la independencia — 19 de noviembre de 2026

El usuario reiteró que la independencia de cada celular corresponde al modo offline, cuando no hay internet. No se interpreta esa aclaración como exigir trabajo separado durante la operación conectada ni como aceptación de cuentas propias por celular. Sigue pendiente el caso concreto de una misma cuenta abierta en dos celulares al caer la conexión; debe plantearse mediante ese escenario, sin volver a preguntar en abstracto por la independencia.

### Comportamiento sujeto a configuración — 19 de noviembre de 2026

El usuario recordó que la aplicación se comporta de forma distinta según la configuración del negocio. La conversación offline debe partir de esa condición y conservar los flujos ya configurables: cobro antes o después, seguimiento de preparación, registro por preparar o ya entregado y control de inventario por producto cuando esté habilitado.

La propuesta anterior de imponer un único responsable de cuenta durante el aislamiento no cierra la política para todos los negocios. Falta acordar qué opciones de colaboración offline se ofrecen y las consecuencias de permitir cambios sobre una misma cuenta desde dispositivos aislados. No se da por aprobado ningún modo nuevo por este recordatorio; se conserva la sincronización manual solicitada y no se promete que la configuración haga visibles cambios que todavía no se han comunicado.

### Cuentas compartidas para continuar la atención — 19 de noviembre de 2026

El usuario eligió cuentas compartidas y explicó el motivo: si alguien atiende desde su celular y luego se va, otra persona debe poder ver las cuentas y continuar. Esta elección reemplaza la propuesta de cuentas independientes o permanentemente ligadas al celular que las abre; no se vuelve a proponer esa restricción como solución cerrada. El acceso sigue sujeto a permisos y a la configuración del negocio.

Compartir la cuenta no garantiza que otro celular ya tenga los cambios que solo se guardaron en el dispositivo que sale. Con sincronización manual, debe concretarse el relevo previsto (enviar lo pendiente y recibirlo en el otro equipo), qué puede consultarse o continuarse sin ese intercambio y cómo se advierte que la copia puede estar incompleta. No se interpreta esta elección como aceptación de cobros duplicados ni de sobrescribir operaciones al reunir cambios concurrentes. La pérdida o indisponibilidad de un dispositivo con operaciones sin transmitir también se tratará en [Vigencia offline, revocación y recuperación de dispositivos](06-vigencia-permisos-y-recuperacion.md).

### Comparación y elección al sincronizar — 19 de noviembre de 2026

El usuario propuso una interacción similar a la sincronización de partidas de juegos: al iniciar manualmente la sincronización, si existen diferencias, mostrar dónde están y permitir elegir entre mantener la versión de la nube o la actual del celular. Esta petición define una comparación visible y una elección humana; no autoriza resolver por la fecha más reciente ni reemplazar silenciosamente registros.

Falta confirmar el alcance de la elección (se propone por cuenta afectada, no por toda la información del negocio), cómo tratar cambios compatibles y las reglas para diferencias que afectan cobros, reembolsos, caja, reservas o consumos. La resolución de [Cobros, recibos y cierre de cuentas](04-cobros-recibos-y-cierre.md) ya establece que un cobro confirmado no se borra ni sobrescribe y que las correcciones conservan el original, permiso y motivo. Debe explicarse esa diferencia frente a una partida de juego: elegir una copia no elimina un pago físico realizado ni justifica perder su movimiento de caja. La propuesta de conservar ambos antecedentes y revisar expresamente los movimientos afectados sigue pendiente de confirmación; no se da por cerrado el ticket.

### Resolución mediante la interfaz aceptada — 19 de noviembre de 2026

El usuario respondió «sí, mediante UI» a resolver las diferencias por cuenta afectada, conservando el historial y exigiendo revisión explícita cuando afectan cobros, reembolsos o inventario.

- La persona inicia «Sincronizar» y la interfaz presenta las diferencias de cada cuenta entre «Este celular» y «Nube», mostrando los productos, cantidades, importes y estados afectados cuando corresponda. La elección y confirmación se realizan con controles directos de la interfaz; no dependen del chat.
- No se sustituye toda la información del negocio para resolver una sola cuenta. La elección conserva los antecedentes y no borra cobros ni movimientos efectivamente realizados. Las correcciones mantienen los permisos y motivos ya acordados.
- Queda confirmado el alcance por cuenta y la revisión de movimientos afectados, pendientes en el comentario anterior. Todavía deben concretarse los cambios compatibles, las acciones disponibles durante una revisión y quién está autorizado a resolverla. El ticket permanece reclamado, sin resolución final.

### Cambios compatibles, permisos y conflictos visibles en móvil — 19 de noviembre de 2026

El usuario aceptó las tres recomendaciones y precisó que los conflictos deben aparecer directamente en la interfaz, especialmente en móvil.

- Si los cambios son compatibles, como un café añadido desde un celular y un pan desde otro a la misma cuenta, la interfaz propone conservar ambos y presenta el resultado para confirmación. No se obliga a descartar uno solo por proceder de copias diferentes. Esto ocurre dentro de la sincronización iniciada por la persona, no mediante sincronización automática en segundo plano.
- Al detectar diferencias que afectan el total o el pago, se bloquean cobro y reembolso de la cuenta afectada hasta resolverlas; las demás cuentas pueden seguir operándose si no están afectadas. Este bloqueo se aplica donde se conoce el conflicto, sin prometer que llegue a un celular que sigue aislado.
- El negocio configura qué personas pueden resolver diferencias. Ese permiso no concede por sí solo autorización para reembolsar ni modificar inventario: se exigen también los permisos de cada operación afectada.
- Los conflictos detectados se muestran directamente en la UI móvil y desde la cuenta afectada se accede a su comparación y resolución. No dependen de abrir el chat ni de usar un computador. La composición visual concreta queda para el diseño de interfaz; este mapa solo planifica el comportamiento.
- Sigue vigente la sincronización manual: un celular no puede mostrar diferencias con cambios ajenos que todavía no ha recibido. El aviso de datos pendientes o información posiblemente incompleta se distingue de un conflicto efectivamente detectado.

### Configuración sensible y dos cobros confirmados — 19 de noviembre de 2026

El usuario aceptó ambas recomendaciones:

- Los celulares offline conservan la última configuración recibida. Los cambios sensibles de inventario, recetas, módulos y caja quedan pendientes hasta sincronizar los dispositivos afectados. No se activa unilateralmente una regla nueva suponiendo que un equipo aislado ya la conoce. Deben concretarse las condiciones de activación segura y aplicarse también a equivalencias, control por producto, conteos de reactivación y configuración del día operativo, según las dependencias del ticket.
- Si aparecen dos cobros de una misma cuenta, la UI exige que una persona autorizada determine si hubo un registro duplicado o dos pagos físicos. Un registro erróneo se corrige conservando historial; dos pagos reales se conservan y su devolución se registra conforme a permisos y configuración. Elegir la copia de la nube o del celular no oculta el dinero recibido ni genera por sí mismo un reembolso.
- Con cuentas compartidas y cobro durante el aislamiento no se promete prevención absoluta de dos cobros distintos: se detectan al reunir los registros y se revisan expresamente. Reintentar o transmitir de nuevo un mismo cobro sigue sin duplicarlo, según la base ya acordada.

### Pendientes de la conversación

- Condiciones de reembolso cuando no se conoce el historial de otros dispositivos, sin prometer impedir dos devoluciones físicas concurrentes por el mero hecho de conciliarlas después.
- Uso de cupos al continuar una cuenta desde otro celular, reservas o consumos ajenos aún no recibidos y tratamiento de preparación y entregas parciales sin duplicar movimientos.
- Aplicación segura de cambios sensibles y del día operativo, referencias temporales dudosas, preparación previa y recuperación de una sincronización interrumpida.

### Preparación y cierre de caja aceptados — 19 de noviembre de 2026

El usuario respondió «1 sí, sí» a la ronda sobre caja, reembolsos y hora dudosa.

- El «sí» numerado confirma abrir la caja con conexión y autorizar previamente los celulares que podrán usarla durante el aislamiento. Los cobros posteriores pueden registrarse offline por personas con permiso.
- Para cerrar, cada celular participante termina el registro de movimientos de ese turno y sincroniza lo pendiente; una persona con permiso confirma el cierre una vez reunida la información. Haber sincronizado una vez no basta si el celular puede seguir generando movimientos de ese turno después. Los totales parciales no se presentan como un cierre completo.
- El alcance del segundo «sí» requiere aclaración: no se dan por aceptadas todavía ni la propuesta de exigir conexión para reembolsar ni la de revisar referencias temporales dudosas mediante la UI. Se conservan como decisiones pendientes, sin pedir de nuevo lo ya confirmado sobre caja.

### Reembolso offline, hora dudosa y cupos al relevar — 20 de noviembre de 2026

El usuario respondió «si» a las tres recomendaciones. Sesión retomada porque la anterior no continuó.

- Reembolso offline solo si el celular tiene el cobro original en su copia local. La UI avisa «posible reembolso ya registrado en otro celular, no verificado». Dos reembolsos del mismo cobro se detectan al sincronizar y una persona autorizada decide si fue duplicado o dos devoluciones físicas. No se promete impedir dos devoluciones concurrentes mientras estén aislados.
- Cada operación guarda hora registrada al operar y hora de recepción del servidor; ninguna es orden global. Va a la jornada configurada en el celular al operar, sin reclasificar en silencio. Si la hora se aleja del servidor o cae en una jornada ya cerrada, se marca «hora dudosa» y una persona con permiso la confirma o corrige en la UI, con historial. Una jornada con operaciones dudosas pendientes no se cierra como completa.
- Cada celular gasta solo su cupo; al continuar una cuenta en otro celular se muestra como copia posiblemente incompleta y no se traslada el cupo. Al sincronizar, reservas y consumos se suman sin duplicar (identificador único por movimiento). Si la suma excede el existente real, se revisa en la UI. Sin Inventario no hay cupos ni promesa de disponibilidad.
- Pendiente: activación segura de cambios sensibles (módulos, recetas, equivalencias, control por producto, conteos, día operativo), preparación y entrega parcial sin duplicar, preparación previa del turno y recuperación de sync interrumpida.

### Cambios sensibles, preparación/entrega parcial y sync interrumpida — 20 de noviembre de 2026

El usuario respondió «si» a las tres recomendaciones.

- Un cambio sensible (módulos, recetas, equivalencias, control por producto, conteos de reactivación, día operativo) queda pendiente hasta que sincronicen todos los celulares autorizados para operar offline; mientras tanto cada celular usa su última configuración. La UI muestra qué celulares faltan. Una persona con permiso puede forzar la activación excluyendo un celular; sus operaciones se revisan en la UI al llegar. Desactivar un módulo respeta la condición de 01. Las operaciones ya hechas conservan la configuración con la que se hicieron.
- Preparación y entrega son movimientos por cantidad con identificador único, sumados al sincronizar sin duplicar. Un exceso entre celulares (p. ej. 4 entregados de 3 pedidos) es conflicto visible con revisión en la UI, sin recortar solo. Lo registrado offline se marca «pendiente de comunicar».
- El envío de sync es idempotente por identificador. La UI muestra por cuenta «enviado», «pendiente» o «falló»; lo recibido se conserva. Los conflictos de una cuenta solo se confirman con sync completa de esa cuenta. Sin sync completa no se cierra caja ni se activan cambios que esperan a ese celular.
- Pendiente: preparación previa del turno (celulares autorizados, reparto de cupos) y traspaso de autoridad de caja.

### Preparación del turno y caja del turno — 20 de noviembre de 2026

El usuario respondió «si» a ambas recomendaciones. Con eso queda cerrada la conversación del ticket.

## Answer

Resolución acordada con el usuario entre el 19 y el 20 de noviembre de 2026. Esta sección consolida las decisiones; los comentarios anteriores conservan la conversación y las propuestas reemplazadas. El comportamiento offline respeta módulos, flujos y permisos configurados por negocio, y los controles directos funcionan sin chat.

### Modelo de colaboración offline

- **Cuentas compartidas.** Cualquier celular autorizado puede ver y continuar una cuenta. No hay dueño de cuenta ni de mesa durante el aislamiento. Un celular que continúa una cuenta con cambios sin recibir la muestra como «copia posiblemente incompleta», distinto de un conflicto detectado.
- **Sincronización manual.** La persona pulsa «Sincronizar»; recuperar internet no la inicia. El envío es idempotente por identificador de operación, así que reintentar no duplica cobros, reservas ni consumos. La UI muestra por cuenta «enviado», «pendiente» o «falló». Lo recibido se conserva.
- **Comparación por cuenta.** Para cada cuenta con diferencias se muestra «Este celular» frente a «Nube» con productos, cantidades, importes y estados. Los cambios compatibles (un café desde un celular y un pan desde otro) se proponen conservar ambos, para confirmar. Las elecciones se confirman solo con sync completa de esa cuenta. Nunca se resuelve por fecha más reciente ni se sustituye todo el negocio por una cuenta.
- **Conflictos que afectan total o pago.** Bloquean cobro y reembolso de esa cuenta hasta resolverse; las demás siguen operando. El bloqueo rige donde el conflicto se conoce y no se promete a un celular aún aislado. Aparecen directamente en la UI móvil, accesibles desde la cuenta. El negocio configura quién puede resolver; ese permiso no concede reembolsar ni modificar inventario, que exigen sus propios permisos.
- **Sin garantía de prevención de doble cobro.** Con cuentas compartidas dos celulares aislados pueden cobrar la misma cuenta. Se detecta al sincronizar y una persona autorizada decide si fue registro duplicado (se corrige conservando historial) o dos pagos físicos (se conservan; su devolución es un reembolso aparte con permiso y configuración). Elegir copia no oculta dinero ni genera reembolso.

### Preparación del turno

- Se abre el turno con conexión. En ese momento el negocio define los **celulares autorizados** para operar offline; cada uno recibe cuentas abiertas, configuración y cupo.
- El cupo solo aplica a productos con control de inventario: se reparte manualmente por celular o en partes iguales. Agotarlo bloquea nuevas ventas controladas que lo requieran; no se usa el cupo de otro celular. Se puede repartir más mientras el celular esté conectado; offline no se reasigna.
- Un celular sin esa preparación queda de solo consulta hasta sincronizar. Sin Inventario no hay cupos ni promesa de disponibilidad. El pan por importe sin control no se cuenta.
- Al continuar una cuenta en otro celular cada uno gasta su propio cupo; reservas y consumos se suman al sincronizar sin duplicar. Si la suma excede lo real, se revisa en la UI y no se corrige sola.

### Preparación y entrega

Sin comunicación entre celulares, atención y cocina coordinan por voz o papel; no se promete recepción automática. Cada marca de preparación o entrega es un movimiento por cantidad con identificador único, sumado al sincronizar sin duplicar. Lo registrado offline se marca «pendiente de comunicar». Un exceso entre celulares (4 entregados de 3 pedidos) es conflicto visible en la cuenta, sin recortar solo. Pagar, entregar y liberar mesa siguen siendo independientes, según [Cobros, recibos y cierre de cuentas](../issues/04-cobros-recibos-y-cierre.md).

### Caja

- La caja pertenece al turno y se abre con conexión. Los celulares autorizados la usan durante el aislamiento, con permiso de cobro. Cada movimiento registra persona y celular.
- Para cerrar, cada celular participante termina su registro de movimientos del turno y sincroniza. Una persona con permiso (no necesariamente quien abrió) confirma el cierre. Haber sincronizado una vez no basta si el celular puede seguir generando movimientos. Los totales parciales se rotulan como parciales y no como cierre completo.
- Un celular perdido o que no sincroniza no permite cierre completo; su tratamiento va en [Vigencia offline, revocación y recuperación de dispositivos](06-vigencia-permisos-y-recuperacion.md).

### Reembolsos offline

Con reembolsos habilitados, solo se puede reembolsar offline si el celular tiene el cobro original en su copia local; la UI avisa «posible reembolso ya registrado en otro celular, no verificado». Dos reembolsos del mismo cobro se detectan al sincronizar y una persona autorizada decide si fue duplicado o dos devoluciones físicas. No se promete impedir dos devoluciones concurrentes estando aislados.

### Configuración sensible

Los celulares offline usan su última configuración recibida. Un cambio sensible (módulos, recetas, equivalencias, control por producto, conteos de reactivación, día operativo, caja) queda **pendiente** hasta que sincronicen todos los celulares autorizados; la UI muestra cuáles faltan. Una persona con permiso puede forzar la activación excluyendo un celular, y las operaciones de ese celular se revisan en la UI al llegar. Desactivar un módulo respeta la condición de [Módulos iniciales, dependencias y desactivación](01-modulos-y-dependencias.md). Las operaciones ya hechas conservan la configuración con la que se hicieron; las relaciones de cantidades ya registradas se conservan según [Cantidades y unidades entre compras, recetas y ventas](12-cantidades-unidades-y-recetas.md).

### Tiempo

Cada operación guarda la hora registrada al operar y la hora de recepción del servidor; ninguna es orden global. Pertenece a la jornada configurada en el celular al operar, sin reclasificar en silencio al sincronizar. Si la hora se aleja del servidor o cae en una jornada ya cerrada, se marca «hora dudosa»; una persona con permiso la confirma o corrige en la UI con historial. Una jornada con horas dudosas pendientes no se cierra como completa. Un cambio de zona horaria o corte del día sigue la regla de configuración sensible.

### Pasa a otros tickets

Vigencia de la autorización offline, revocación y recuperación de un celular perdido o con operaciones sin transmitir: [Vigencia offline, revocación y recuperación de dispositivos](06-vigencia-permisos-y-recuperacion.md). Umbrales concretos de «hora dudosa» y de vigencia: ese ticket o el diseño de implementación, sin bloquear esta decisión.
