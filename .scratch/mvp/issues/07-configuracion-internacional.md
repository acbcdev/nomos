# Configuración internacional y política monetaria

Labels: wayfinder:grilling
Type: grilling
Status: resolved
Parent: ../map.md
Assignee: acbc
Blocked by:

## Question

¿Qué configura cada negocio en el primer MVP para operar internacionalmente y qué cambios de configuración se permiten después de registrar operaciones?

Partir de una moneda operativa elegida por negocio. Decidir precisión, redondeo, representación histórica de importes, zona horaria, corte de día operativo y formatos. Distinguir moneda configurable de idioma de interfaz y de facturación fiscal: acordar alcance inicial de idiomas, cargos e impuestos explícitos sin prometer cumplimiento de todas las jurisdicciones. No añadir tipos de cambio o cobros multimoneda sin nueva aprobación de alcance.

## Comments

### Confirmaciones del usuario — 19 de noviembre de 2026

El usuario respondió «sí a todo» a la primera ronda y añadió que un importe visible como `10.00` debe guardarse como `1000` para evitar errores.

- La moneda operativa queda bloqueada tras registrar la primera operación con importe.
- La precisión corresponde a la moneda elegida y no es configurable arbitrariamente por negocio.
- Los importes monetarios se guardan como enteros en unidades menores, con su moneda y escala inequívocas; se presentan en unidades habituales. El ejemplo `10.00` → `1000` corresponde a una escala de dos decimales y no impone multiplicar por cien a todas las monedas. La entrada y el cálculo deben conservar exactitud sin pasar por coma flotante binaria.
- La interfaz inicial está en español. Los formatos regionales de números y fechas son configurables e independientes de la moneda.
- Cada negocio elige zona horaria y hora de inicio del día operativo, inicialmente medianoche. Este corte agrupa operaciones y no cierra cuentas automáticamente.
- El primer MVP utiliza precios finales, sin configurar ni desglosar impuestos o cargos adicionales.

### Segunda ronda — 19 de noviembre de 2026

El usuario confirmó las recomendaciones sobre redondeo e historial:

- Rechazar importes introducidos con más decimales de los admitidos por la moneda, solicitando corrección en lugar de redondearlos silenciosamente.
- Redondear los importes calculados al valor representable más cercano; en una mitad exacta, alejarse de cero. Con dos decimales, un resultado calculado de `10.005` queda en `10.01`.
- En ventas se fija el importe por línea y el total suma esos enteros. Los costos estimados conservan precisión intermedia hasta obtener el resultado.
- Conservar los precios e importes registrados. Cambiar el catálogo o los formatos regionales no recalcula ventas anteriores; una reimpresión conserva los importes originales.

Sobre zona horaria, el usuario no aceptó bloquearla tras la primera operación y pidió un manejo normal de la hora por la base de datos y su presentación por la interfaz. Falta precisar la zona de presentación y los cambios de configuración; no interpretar esta petición como autorización para sustituir la hora de una operación offline por su hora de recepción al sincronizar.

### Zona de presentación — 19 de noviembre de 2026

El usuario confirmó usar la zona horaria del negocio, sugerida automáticamente al configurarlo, para mostrar las horas y agrupar las ventas por día. Consultar desde un celular en otra zona no cambia la jornada del negocio.

La propuesta distingue instantes guardados en UTC de su presentación local. Para operaciones offline se conserva la referencia temporal registrada al operar y, por separado, la hora de recepción por el servidor; sincronizar mañana no convierte automáticamente en venta de mañana una operación registrada hoy. Esto no atribuye exactitud garantizada al reloj del celular ni lo convierte en un orden global, prohibido por la base del mapa.

### Cambios de configuración aceptados — 19 de noviembre de 2026

El usuario confirmó permitir cambios de zona horaria y corte del día para operaciones futuras, conservando la jornada asignada a las operaciones anteriores. Esto completa las decisiones de este ticket.

## Answer

Resolución acordada con el usuario el 19 de noviembre de 2026. Esta sección consolida las decisiones; los comentarios anteriores conservan la conversación y las propuestas reemplazadas.

### Moneda, precisión y representación

- Cada negocio elige una moneda operativa. No hay cobros multimoneda ni conversión entre monedas en el primer MVP.
- La moneda y su precisión quedan fijadas tras la primera operación con importe. La precisión corresponde a la moneda elegida; no se configura arbitrariamente por negocio.
- Los importes se guardan como enteros en unidades menores, con moneda y escala inequívocas. Con dos decimales, `10.00` se guarda como `1000`; el factor no es necesariamente cien para todas las monedas. La interfaz muestra el importe en unidades habituales y con el formato regional elegido.
- La lectura de la entrada, la conversión y los cálculos conservan exactitud, sin utilizar coma flotante binaria para dinero. Guardar un entero al final no subsana un cálculo inexacto anterior.

### Entrada, redondeo e historial monetario

- Si una persona introduce más decimales que los admitidos, se solicita corregir el importe. No se redondea silenciosamente lo escrito.
- Los importes calculados se redondean al valor representable más cercano; una mitad exacta se aleja de cero. Con dos decimales, un resultado calculado de `10.005` queda en `10.01`.
- En ventas se fija el importe por línea y el total suma esos enteros. Los costos estimados conservan precisión intermedia hasta obtener el resultado; no se redondea prematuramente cada paso del cálculo.
- Las operaciones conservan sus precios e importes registrados. Cambiar el catálogo o los formatos regionales no recalcula ventas anteriores. Una reimpresión conserva los importes originales.

### Idioma, formatos y precios finales

La interfaz inicial está en español. Los formatos regionales de números y fechas son configurables y no determinan la moneda del negocio. Se pueden cambiar sin modificar los valores registrados.

El primer MVP trabaja con precios finales. No incorpora configuración ni desglose separado de impuestos o cargos adicionales. El recibo es interno; esta decisión no promete facturación fiscal ni cumplimiento universal.

### Hora y día operativo

- Se guardan los instantes en UTC. La interfaz muestra las horas en la zona del negocio, sugerida automáticamente al configurarlo, y los reportes agrupan las ventas según su día operativo. La zona del celular que consulta no altera esa agrupación.
- Cada negocio configura la hora de inicio de su día operativo; el valor inicial es medianoche. El corte agrupa operaciones, sin cerrar cuentas automáticamente ni equivaler a un turno de caja.
- La zona horaria y el corte pueden cambiar para operaciones futuras. Las operaciones anteriores conservan su jornada asignada y su referencia de configuración temporal; no se reclasifican por aplicarles la configuración nueva.
- En operaciones offline se distinguen la referencia temporal registrada al operar y la recepción por el servidor. La recepción tardía no sustituye automáticamente la hora de la operación ni cambia su jornada. No se garantiza exactitud al reloj del celular ni se usa como orden global.

### Criterios para la implementación posterior

- Con dos decimales, guardar `1000` y volver a mostrarlo produce `10.00`, sujeto al formato regional elegido, sin alterar el importe.
- Una entrada manual de `10.005` requiere corrección; ese mismo valor como resultado calculado se redondea a `10.01` con dos decimales.
- Cambiar un precio del catálogo no modifica una venta existente ni el importe de su recibo reimpreso.
- Consultar desde celulares en zonas distintas conserva la jornada del negocio.
- Cambiar el corte de medianoche a las 4:00 no mueve ventas anteriores entre jornadas.
- Sincronizar una operación al día siguiente no la convierte automáticamente en una venta de ese día.

### Continuidad del mapa

[Cobros, recibos y cierre de cuentas](04-cobros-recibos-y-cierre.md) aplica esta política al efectivo recibido, el cambio, las correcciones y la separación de cuentas, conservando importes sin crear o perder unidades menores por recalcularlos.

[Autoridad sobre mesas, cobros y cupos sin comunicación](05-autoridad-y-cupos-offline.md) concreta cómo coordinar la vigencia de cambios de zona horaria y corte con dispositivos aislados y cómo tratar referencias temporales dudosas sin reescribir silenciosamente jornadas anteriores. Este ticket fija el comportamiento esperado, no el protocolo de sincronización.
