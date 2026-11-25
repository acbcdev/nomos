# 07: Configurar negocio, equipo y catálogo

**What to build:** Configurar un negocio y su equipo desde la interfaz, elegir sus módulos y reglas iniciales y preparar un catálogo con precios visibles para empezar a vender.

**Blocked by:** [06: Validar viabilidad en Android e iPhone físicos](06-validar-viabilidad-en-android-e-iphone-fisicos.md).

**Status:** ready-for-agent

**Etapa:** 2. Venta completa por controles.

## Criterios de aceptación

- [ ] Configurar Pedidos, Mesas, Inventario, Gastos y Notas con sus permisos separados; Mesas requiere Pedidos y los demás mantienen las independencias acordadas.
- [ ] Gestionar las personas y permisos necesarios para los flujos del MVP; habilitar un módulo no concede automáticamente permisos de operación.
- [ ] Elegir moneda operativa, formato regional, zona horaria y comienzo del día operativo; interfaz inicial en español y precios finales sin desglose de impuestos.
- [ ] Dinero se representa y calcula exactamente en unidades menores según la precisión de la moneda; una entrada con decimales de más requiere corrección y los cálculos aplican el redondeo acordado.
- [ ] Fijar moneda y precisión tras la primera operación con importe; cambios de formato o precios no recalculan operaciones anteriores.
- [ ] Crear productos y consultar sus precios de venta antes de añadirlos; distinguir venta por cantidad de venta por importe sin exigir existencias.
- [ ] Guardar y recuperar el acento configurado por negocio y aplicarlo con la identidad del ticket 02.
- [ ] La navegación refleja módulos y permisos; oculta acciones no autorizadas y explica las permitidas temporalmente bloqueadas. Configuración sensible posterior se completa en el ticket 13.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Módulos y dependencias](../../mvp/issues/01-modulos-y-dependencias.md).
- [Configuración internacional](../../mvp/issues/07-configuracion-internacional.md).
- [Navegación, chat y controles](../../mvp/issues/11-navegacion-chat-y-controles.md).
