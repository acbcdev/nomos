# Validación técnica y condiciones de salida del piloto

Labels: wayfinder:grilling
Type: grilling
Status: resolved
Parent: ../map.md
Assignee: acbc
Blocked by: 05, 06, 07, 08

## Question

¿Qué matriz de dispositivos, escenarios y resultados deberá superar la validación técnica antes de aprobar el stack y un turno de piloto antes de uso operativo?

Concretar pruebas futuras de dos celulares aislados, reapertura, cupos, cobros, reconexión en distinto orden, permisos, pérdidas de respuesta y archivos pendientes. Incluir fallos de almacenamiento, actualización y recuperación según las políticas elegidas. Vincular las pruebas a invariantes y flujos acordados y definir quién acepta resultados. Este ticket define la prueba y la puerta de salida; no ejecuta el prototipo ni da por viable la PWA sin evidencia física.

Depende de [Autoridad sobre mesas, cobros y cupos sin comunicación](05-autoridad-y-cupos-offline.md), [Vigencia offline, revocación y recuperación de dispositivos](06-vigencia-permisos-y-recuperacion.md), [Configuración internacional y política monetaria](07-configuracion-internacional.md) y [Evaluación y límites de la IA del MVP](08-evaluacion-y-limites-ia.md).

## Comments

### Primera ronda aceptada — 23 de noviembre de 2026

El usuario respondió «si , si, si , si ,si0», interpretado como aceptación de las cinco recomendaciones presentadas:

- Validar Android e iPhone desde el primer MVP, con al menos dos celulares físicos, uno de cada plataforma, incluyendo aislamiento entre ambos. Esto no declara soportadas todas las versiones ni demuestra la viabilidad técnica.
- Dos puertas: validación técnica controlada con datos sintéticos y piloto supervisado antes del uso operativo. Ambas exigen cero pérdidas de operaciones confirmadas como guardadas, cero duplicaciones de efectos y cero acciones sin permiso. Una violación bloquea la aprobación. Falta precisar la distinción entre repetir una misma operación y dos cobros físicos independientes durante el aislamiento, para no contradecir la política de cuentas compartidas ya acordada.
- Perder físicamente el celular o borrar sus datos puede hacer irrecuperables las operaciones nunca sincronizadas; aplicar las reglas de «Celular perdido» y «Por revisar». Cerrar la aplicación, reiniciar el celular o actualizarla debe conservar pendientes. Un fallo de almacenamiento no puede presentarse como operación guardada.
- Piloto mínimo de tres turnos completos consecutivos satisfactorios, con apertura, atención, cobro, gastos y cierre según los módulos habilitados. Añadir escenarios controlados de aislamiento, conflictos, reconexión en ambos órdenes, permisos, archivos pendientes y recuperación. Un defecto bloqueante exige corrección, repetición de pruebas afectadas y reinicio de los tres turnos satisfactorios.
- Salida con aprobación técnica basada en resultados reproducibles y aceptación de una persona responsable del negocio, que confirme que el equipo puede operar, sincronizar y resolver pendientes. Ninguna sustituye a la otra.

El ticket sigue reclamado: quedan por concretar la matriz, la evidencia y los criterios restantes de salida. No se ha ejecutado validación ni aprobado un stack.

### Segunda ronda y nueva petición de aprobación — 23 de noviembre de 2026

El usuario respondió «si , en 9 que hallan salga lo que va anadir y se aprove y un modo que apreuve siempre». Se registra aceptación de las recomendaciones de la ronda, con una petición adicional sobre la aprobación de acciones de IA cuyo alcance debe aclararse antes de cerrar:

- Reintentar la misma operación nunca duplica su efecto. Dos pagos físicos distintos durante el aislamiento se conservan y revisan al sincronizar, sin prometer impedirlos ni eliminarlos al elegir una copia.
- Matriz obligatoria aceptada:

| Escenario | Resultado exigido |
| --- | --- |
| Dos celulares sin internet ni comunicación entre ellos | Operación manual según configuración y permisos, con aviso de copia posiblemente incompleta. |
| Cierre de aplicación, reinicio y actualización con pendientes | Conservar operaciones y archivos guardados y recuperarlos sin duplicaciones. |
| Sincronización interrumpida o respuesta perdida | Reintento seguro y distinción entre enviado, pendiente y por revisar. |
| Reconexión Android primero e iPhone después, y orden inverso | Mismos hechos e importes tras resolver las mismas diferencias, conservando historial. |
| Cambios concurrentes de cuenta, cobros y reembolsos | Comparación por cuenta, permisos y revisión explícita de efectos financieros. |
| Cupos, recetas, preparación y entregas parciales | Reservas y consumos sin duplicación, sin inventar existencias del pan por importe. |
| Vencimiento, revocación, cambio de empleado y celular perdido | Límites y revisión acordados, conservando pendientes. |
| Almacenamiento lleno y archivo que no termina de subir | Sin falso aviso de guardado o carga completa; pendientes visibles y reintentables cuando corresponda. |
| Cambios sensibles, reloj incorrecto y cierre de caja | Respetar configuración vigente, revisar horas dudosas e identificar totales incompletos. |
| Dinero, separación de cuentas y recibos | Importes exactos, historial intacto y reemisión sin nuevos efectos. |
| Módulos y modalidades configurables | Respetar dependencias, disponer de controles manuales y comprobar permisos. |

- Registrar modelo, versión del sistema, versión de aplicación y modo de uso probado. Soporte limitado a la matriz validada. Si el piloto utiliza tres celulares simultáneos, probar los tres roles concurrentes.
- Objetivos en ambos tipos de celular: p95 de respuesta local ≤1 s y apertura con datos locales ≤5 s bajo carga equivalente a dos turnos del piloto. El equipo completa el turno y las revisiones desde la interfaz, sin intervención técnica ni edición de datos; si falla, corregir antes de aprobar.
- La operación manual puede aprobarse aunque una capacidad de IA no alcance los criterios, manteniéndola desactivada. Activar cada capacidad exige evaluación acordada, costo medido por operación y negocio-mes, aceptación del responsable y tope diario definido.
- Evidencia por prueba: configuración, pasos, resultado esperado y observado. Pérdidas, duplicaciones, permisos incorrectos, importes erróneos e imposibilidad de completar flujos obligatorios bloquean salida. Defectos menores solo pendientes con aceptación técnica y del negocio.
- Petición nueva: mostrar lo que la IA va a registrar y permitir aprobarlo, más un modo de «aprobar siempre». La presentación previa ya coincide con la navegación acordada. La aprobación automática modificaría la confirmación exacta obligatoria de las decisiones vigentes de IA y navegación. Pendiente aclarar las acciones cubiertas; no se presume autorización automática de cobros, reembolsos, precios ni configuración.

El ticket permanece reclamado mientras se aclara este cambio de comportamiento.

### Aclaración final — 23 de noviembre de 2026

El usuario precisó «dos modos como ej auto mode , manual para aprovar las escrituras». Se adopta esa distinción para las escrituras solicitadas, en lugar de limitar Auto a productos o notas. La regla vigente queda en [Navegación y operación por chat y controles](11-navegacion-chat-y-controles.md#modos-de-aprobación-de-escrituras); se actualizan la evaluación de IA, las referencias de cobro y flujos, la base y el glosario. Los comentarios anteriores conservan la conversación y las propuestas reemplazadas.

## Answer

Resolución acordada con el usuario el 23 de noviembre de 2026. Define pruebas y puertas de aprobación futuras; no ejecuta pruebas físicas ni aprueba todavía la PWA o el stack propuesto.

### Puertas y responsables

1. Validación técnica controlada con datos sintéticos, antes de aprobar el stack para el piloto.
2. Piloto supervisado de tres turnos completos consecutivos satisfactorios antes de aprobar uso operativo. Incluye apertura, atención, cobro, gastos y cierre según módulos habilitados, además de escenarios controlados de fallo que no se dejan al azar del turno real.

Ambas puertas requieren resultados reproducibles aceptados por la persona técnica responsable y aceptación de una persona responsable del negocio. Esta última comprueba que el equipo puede operar, sincronizar y resolver pendientes desde la interfaz, sin intervención técnica ni edición directa de datos. Ninguna aprobación sustituye a la otra.

### Equipos y cobertura

Al menos dos celulares físicos, uno Android y un iPhone. Registrar modelo, versión del sistema, versión de aplicación y modo de uso probado; el soporte se limita a la matriz efectivamente validada. Si el piloto usa tres celulares simultáneos para atención, preparación y cobro, probar también esos tres roles concurrentes. No extrapolar a todas las versiones de ambos sistemas.

Probar las modalidades configurables y módulos habilitados, incluidos sus permisos y dependencias. Con y sin Inventario, con y sin Mesas, cobro antes o después, preparación habilitada o no, ventas por importe, cuentas compartidas, entregas parciales y configuración de cobro, recibo y reembolso según las decisiones de cada flujo. Vincular cada caso a la regla del ticket que lo origina; esta matriz no la sustituye.

### Matriz obligatoria

| Escenario | Resultado exigido |
| --- | --- |
| Dos celulares sin internet ni comunicación entre ellos | Operación manual según configuración y permisos, con aviso de copia posiblemente incompleta. |
| Cierre de aplicación, reinicio y actualización con pendientes | Conservar operaciones y archivos guardados y recuperarlos sin duplicaciones. |
| Sincronización interrumpida o respuesta perdida | Reintento seguro y distinción entre enviado, pendiente y por revisar. |
| Reconexión Android primero e iPhone después, y orden inverso | Mismos hechos e importes tras resolver las mismas diferencias, conservando historial. |
| Cambios concurrentes de cuenta, cobros y reembolsos | Comparación por cuenta, permisos y revisión explícita de efectos financieros. |
| Cupos, recetas, preparación y entregas parciales | Reservas y consumos sin duplicación, sin inventar existencias del pan por importe. |
| Vencimiento, revocación, cambio de empleado y celular perdido | Límites y revisión acordados, conservando pendientes. |
| Almacenamiento lleno y archivo que no termina de subir | Sin falso aviso de guardado o carga completa; pendientes visibles y reintentables cuando corresponda. |
| Cambios sensibles, reloj incorrecto y cierre de caja | Respetar configuración vigente, revisar horas dudosas e identificar totales incompletos. |
| Dinero, separación de cuentas y recibos | Importes exactos, historial intacto y reemisión sin nuevos efectos. |
| Módulos y modalidades configurables | Respetar dependencias, disponer de controles manuales y comprobar permisos. |
| Modos Manual y Auto de escrituras asistidas | Manual muestra acción, destino y contenido exactos antes de aprobar, corregir o descartar. Auto ejecuta la petición explícita válida sin aprobación individual adicional y muestra lo registrado. Ambos aclaran ambigüedades, conservan permisos y bloqueos y no actúan por iniciativa propia. Probar también el cambio de modo. |

Ejecutar las reconexiones en ambos órdenes. Mantener sincronización iniciada por la persona, sin confundir Auto de escrituras con sincronización automática. Probar fallos antes y después de guardar, enviar y recibir la respuesta, tanto para operaciones como para archivos. Un archivo aún no cargado no se muestra como disponible en la nube ni vuelve a registrar su gasto o entrada al reintentarse.

### Invariantes y límites de recuperación

Cero pérdidas de operaciones confirmadas como guardadas, cero duplicaciones del efecto de una misma operación y cero acciones sin permiso. Conservar importes exactos e historial. Una sola violación bloquea la aprobación.

Reenviar el mismo cobro no produce otro efecto. Dos cobros físicos distintos durante el aislamiento son hechos distintos: se conservan y se revisan al reunir los registros, conforme a [Autoridad sobre mesas, cobros y cupos sin comunicación](05-autoridad-y-cupos-offline.md). No se exige una prevención absoluta incompatible con las cuentas compartidas aisladas ni se oculta dinero recibido al elegir una versión.

Cerrar la aplicación, reiniciar el celular o actualizarlo conserva operaciones y archivos guardados pendientes. Si el almacenamiento impide guardar, la interfaz avisa y no confirma un guardado inexistente. Perder el celular o borrar su única copia local puede hacer irrecuperable lo nunca sincronizado; se aplica [Vigencia offline, revocación y recuperación de dispositivos](06-vigencia-permisos-y-recuperacion.md), con pendientes no verificados y revisión, sin prometer reconstruir datos ausentes.

### Fluidez y evidencia

En ambos tipos de celular, bajo carga equivalente a dos turnos del piloto: p95 de respuesta local ≤1 s y apertura con datos locales ≤5 s. La carga utilizada queda registrada con los resultados. Estos objetivos son condiciones por verificar, no capacidades ya demostradas.

Cada prueba conserva configuración, pasos, resultado esperado y observado y evidencia suficiente para reproducirla. Registrar por separado la evidencia física y los resultados de pruebas automatizadas; estas últimas no sustituyen el comportamiento real de los celulares.

### IA y operación por controles directos

La operación mediante controles directos puede aprobarse con capacidades de IA desactivadas si no alcanzan sus criterios. Activar cada capacidad exige la evaluación de [Evaluación y límites de la IA del MVP](08-evaluacion-y-limites-ia.md), medición de costo por operación y negocio-mes, aceptación del responsable y tope diario definido. Auto también exige evaluación aprobada; cambiar el modo no habilita una capacidad fallida ni interpreta chat sin conexión.

Los [modos Manual y Auto](11-navegacion-chat-y-controles.md#modos-de-aprobación-de-escrituras) son distintos de usar los controles directos y no eliminan su disponibilidad. La aprobación individual universal de las decisiones anteriores queda sustituida por esa elección para las escrituras asistidas.

### Defectos y repetición

Pérdidas, duplicaciones, permisos incorrectos, importes erróneos e imposibilidad de completar un flujo obligatorio bloquean la salida. Un defecto bloqueante exige corrección, repetición de pruebas afectadas y reinicio de los tres turnos satisfactorios. Solo defectos menores que no afecten esos criterios pueden quedar pendientes con aceptación explícita técnica y del negocio.
