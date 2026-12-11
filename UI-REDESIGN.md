# Plan de rediseño de UI

Checklist para rediseñar la interfaz de Nomos y ordenar sus flujos. Registra lo implementado, las decisiones y el trabajo pendiente.

## Problema actual

- [ ] Las vistas funcionales existen, pero varios módulos reúnen tareas distintas en páginas largas y necesitan jerarquía y navegación interna.
- [ ] Ventas concentra pedidos, caja, mesas, servicio, cobros, correcciones y revisiones en una pantalla larga.
- [ ] Inventario reúne catálogo, entradas, conteos, cupos, ajustes, recetas y vínculos de gastos en una pantalla larga.
- [ ] La navegación, jerarquía y presentación de formularios varían entre módulos.
- [ ] Los estados de sesión, permisos, conectividad y sincronización deben ser visibles donde afectan el siguiente paso.

## Mapa actual de vistas y brechas

Inventario basado en las rutas de `src/main.tsx`, la navegación y los componentes existentes. “Existe” indica que hay una vista o flujo funcional en el código; no significa que ya esté rediseñado ni que cubra todos los estados. “Falta” señala una vista independiente propuesta, no una regla de negocio nueva.

| Área | Vista/ruta actual | Situación | Brecha para el rediseño |
| --- | --- | --- | --- |
| Home | `/` (`Home`) | Existe como inicio operativo; la ruta raíz `/` es el Home. Muestra negocio, accesos, alertas y estado de dispositivo/conexión. | Rediseñar sobre la implementación real; no reemplazar por el prototipo estático de `public/prototypes/home`. Validar estados de carga, error, primera configuración y permisos. |
| Login | Sin ruta propia; formulario de acceso en `/configuracion` (`BusinessSetup`). | Existe como flujo de autenticación integrado en Configuración. | Decidir si necesita una vista de login dedicada y definir retorno al Home (`/`) después de iniciar sesión. Diseñar errores, sesión existente y recuperación de acceso. |
| Preparación de dispositivo | `/configuracion#dispositivos` (`DeviceSettings`); `/turno` solo redirige. | La preparación, renovación y gestión de pérdidas requieren permisos; el ingreso con PIN funciona en un celular ya preparado. | Mejorar la guía del flujo y los estados vencido, revocado, sin conexión y sin autorización. |
| Ventas | `/ventas` (`Sales`) | Existe: caja, venta/cuenta, pagos, servicio por mesa, preparación/entrega, traslados y revisiones/correcciones. | Reorganizar por tareas; muchas funciones viven en una sola vista. |
| Mesas | `/ventas#mesas` | Existe como sección de Ventas, no como pantalla independiente. | Organizar el servicio del momento: comandas, cuentas, cobros y acceso a caja. Decidir si conviene una vista propia. |
| Pedidos programados | Sin vista propia | El destino «Pedidos» hoy abre `/ventas` con mostrador y para llevar; no es una vista de encargos futuros. | Reservar «Pedidos» para encargos que se preparan y entregan más adelante, como tres tortas para el sábado. |
| Caja | sección dentro de `/ventas` | Existe: abrir, movimientos y cierre. | Dar acceso desde Mesas para la operación del turno; queda por decidir si Caja será una sección o una vista propia. |
| Revisión de operaciones | sección dentro de `/ventas` | Existe: operaciones no verificadas, horas, cierres incompletos y conflictos de cobro/reembolso. | No hay bandeja independiente; diseñar priorización, filtros, detalle y resolución sin perder contexto. |
| Inventario | `/inventario` (`Inventory`) | Existe: existencias, artículos, entradas, conteos, cupos, ajustes y vínculos con gastos. | Reorganizar acciones frecuentes y administración; valorar vistas separadas para detalle de artículo e historial de movimientos. |
| Gastos | `/gastos` (`Expenses`) | Existe: registro, pendientes, historial y vínculo con compra de inventario. | Clarificar el historial y el detalle de gasto/comprobante; valorar vista de detalle dedicada. |
| Notas y recetas | `/notas` (`Notes`) | Existe: apuntes y edición/listado de recetas en una página. | La navegación entre apuntes y recetas no tiene rutas propias; definir vistas/secciones y estados de detalle/edición. |
| Costos de receta | dentro de `/notas` (`RecipeCosts`) | Existe como sección/componente. | No tiene ruta propia; mejorar lectura, selección de receta y explicación de datos faltantes. |
| Configuración | `/configuracion` (`BusinessSetup`) | Existe: acceso/creación, identidad y operación, equipo, catálogo y acceso de consulta. | Diseñar recorrido de alta y separar secciones para localizar ajustes y permisos. |
| Viabilidad local | `/viabilidad/local` | Existe como herramienta técnica. | Mantener fuera de navegación de negocio; renovar UI solo si sigue siendo una herramienta de soporte. |
| Viabilidad de sincronización | `/viabilidad/sync` | Existe como herramienta técnica. | Mantener fuera de navegación de negocio; renovar UI solo si sigue siendo una herramienta de soporte. |
| Administración de equipo | sección dentro de `/configuracion` | Existe como sección, no como ruta. | Valorar vista dedicada solo si el tamaño/uso del equipo lo justifica. |
| Catálogo | sección dentro de `/configuracion` | Existe como sección, no como ruta. | Valorar vista dedicada para gestión amplia; no duplicar funciones antes de comprobar necesidad. |

### Candidatas a vistas nuevas (por decidir)

- [ ] **Login**: pantalla de acceso independiente, solo si se decide separar el formulario de acceso actual de `/configuracion`; definir su ruta y retorno al Home `/`.
- [ ] **Mesas**: vista de servicio que muestre disponibilidad, cuentas activas y acceso rápido a cada mesa. Acordar si será pestaña o ruta antes de diseñar.
- [ ] **Caja y turno**: resumen de caja, movimientos y cierre accesibles desde Mesas. Decidir si será una sección o una vista propia.
- [ ] **Pedidos programados**: diseñar el registro y seguimiento de encargos con entrega posterior, aparte del servicio en mesa.
- [ ] **Bandeja “Por revisar”**: lista priorizada con filtros por tipo/estado y un detalle por caso; evitar replicar la lógica de revisión ya existente.
- [ ] **Detalle de artículo / movimientos**: ficha con existencias e historial cuando se necesite más que la lista actual de inventario.
- [ ] **Detalle de gasto**: consulta de comprobante, importe, estado de sincronización y vínculo de inventario.
- [ ] **Consulta de receta/costos**: lectura separada de la edición, si pruebas de uso muestran que la pantalla actual mezcla tareas.
- [ ] **Vistas de estado transversales**: sin negocio, sin permiso, sin conexión, sincronización pendiente, error recuperable, carga y lista vacía para cada flujo relevante. Verificar cuáles faltan realmente durante el rediseño; no asumir que todas son pantallas separadas.

**No contar como vistas faltantes:** capacidades que ya aparecen como formularios, secciones o diálogos dentro de una ruta (por ejemplo, cobrar, registrar movimiento, editar receta). Primero evaluar si necesitan jerarquía visual o navegación propia; extraerlas solo si mejora el trabajo real.

## 1. Marco común de la aplicación

- [ ] Definir identidad visual: paleta, tipografía, escala de espacios, radios, bordes, elevación e iconografía.
- [ ] Diseñar cabecera con identidad del negocio, módulo actual y acceso al inicio.
- [ ] Rediseñar navegación entre Pedidos, Mesas, Inventario, Gastos, Notas y Configuración; dejar claro cuál módulo está activo.
- [ ] Resolver navegación móvil sin ocultar destinos ni acciones de uso frecuente.
- [ ] Unificar títulos, descripciones, encabezados de sección, tarjetas y listas.
- [ ] Unificar botones primarios, secundarios, destructivos, enlaces y estados deshabilitados.
- [ ] Unificar campos, selectores, áreas de texto, ayudas, errores y validación accesible.
- [ ] Definir presentación de alertas, confirmaciones, diálogos, recibos, carga, éxito y error.
- [ ] Mostrar conectividad y operaciones pendientes sin tapar la tarea principal.
- [ ] Revisar foco de teclado, etiquetas, contraste, objetivos táctiles, lectores de pantalla y movimiento reducido.

## 2. Home e inicio (`/`)

- [ ] Rediseñar el inicio operativo existente para hacer más claras la acción principal, las alertas y los accesos por permiso.
- [ ] Mejorar la presentación del negocio y la persona/dispositivo activos cuando esa información esté disponible.
- [ ] Dar prioridad a la acción principal del turno: abrir o continuar ventas.
- [ ] Mostrar accesos a los módulos habilitados y autorizados para esa persona.
- [ ] Mostrar tareas pendientes relevantes: caja, sincronización, configuración incompleta o revisiones.
- [ ] Diseñar estados sin negocio, sin sesión, sin módulos activos y sin permisos.
- [ ] Definir el primer recorrido de una persona que aún no configuró su negocio.

## 3. Ventas y mesas (`/ventas`)

- [ ] Separar por tarea: **Mesas** para comandas, cuentas, cobros y caja durante el servicio; **Pedidos** para encargos de entrega posterior. Definir enlaces directos y estado activo.
- [ ] Decidir dónde quedan las ventas inmediatas sin mesa (mostrador o para llevar).
- [ ] Diseñar inicio de sesión, dispositivo sin preparar, falta de permiso y módulo desactivado.
- [ ] Simplificar el flujo de caja: abrir, consultar movimientos, registrar entrada/salida y cerrar turno.
- [ ] Simplificar apertura de cuenta, modo de servicio y selección de mesa.
- [ ] Rediseñar búsqueda/selección de productos, captura de cantidad o importe y agregado a la cuenta.
- [ ] Hacer visible el resumen de cuenta y el siguiente paso: cobrar, seguir atendiendo o entregar.
- [ ] Diseñar pago, cambio, recibo y confirmación para operación rápida en móvil.
- [ ] Ordenar preparación, entrega, separación de productos y traslado entre cuentas.
- [ ] Agrupar correcciones, cancelaciones, devoluciones y sus motivos en un flujo entendible.
- [ ] Diseñar las revisiones de cobros, reembolsos, horarios y cierres incompletos como una bandeja priorizada.
- [ ] Hacer visible qué quedó guardado localmente y qué falta sincronizar.
- [ ] Revisar estados vacíos, carga, error, cuenta cerrada, conflicto y acción bloqueada.

## 4. Inventario (`/inventario`)

- [ ] Organizar la vista principal alrededor de existencias y alertas; separar administración de acciones frecuentes.
- [ ] Rediseñar alta de artículos y configuración de unidades/control de existencias.
- [ ] Rediseñar compra/entrada, comprobación y relación opcional con un gasto.
- [ ] Diseñar conteo físico inicial y reactivación del módulo.
- [ ] Simplificar ajustes por merma, sobrante y devolución física.
- [ ] Presentar cupos por dispositivo y sus límites con claridad.
- [ ] Rediseñar recetas de productos preparados y vínculos explícitos con ingredientes.
- [ ] Hacer distinguibles las entradas pendientes, sincronizadas y rechazadas.
- [ ] Diseñar historial y detalle de movimientos con fecha, responsable, cantidad y motivo.
- [ ] Revisar inventario desactivado, sin permiso, sin conexión y sin artículos.

## 5. Gastos (`/gastos`)

- [ ] Hacer rápido el registro de importe, concepto y comprobante.
- [ ] Aclarar el efecto de pagar desde caja abierta antes de guardar.
- [ ] Diferenciar gastos locales pendientes de gastos sincronizados.
- [ ] Rediseñar historial y apertura de comprobantes.
- [ ] Simplificar el vínculo entre una compra de inventario y un gasto existente.
- [ ] Cubrir sin gastos, archivo inválido, error de sincronización, falta de caja y falta de permiso.

## 6. Notas, recetas y costos (`/notas`)

- [ ] Separar Apuntes, Recetas y Costos estimados mediante secciones o pestañas claras.
- [ ] Mejorar lectura de apuntes y creación de una nota.
- [ ] Simplificar el editor de recetas: rendimiento, ingredientes, unidades y origen opcional de inventario.
- [ ] Hacer visible que guardar una receta crea una nueva versión y no registra producción ni consume existencias.
- [ ] Rediseñar consulta y edición de versiones anteriores.
- [ ] Simplificar consulta de costos estimados y explicar cuándo falta información.
- [ ] Cubrir listas vacías, permisos de escritura/consulta y errores de carga/guardado.

## 7. Configuración (`/configuracion`)

- [ ] Convertir el acceso y la creación del negocio en un inicio guiado, sin mezclarlo con la operación diaria.
- [ ] Separar Identidad y operación, Equipo, Catálogo y Acceso de consulta.
- [ ] Rediseñar la configuración de módulos, acento, moneda, reglas de cobro y servicio.
- [ ] Simplificar alta de miembros y asignación de permisos; mostrar el efecto de cada permiso.
- [ ] Rediseñar catálogo: alta, edición, modo de venta, precio y estado.
- [ ] Explicar cuándo una modificación no se puede guardar por operaciones pendientes.
- [ ] Diseñar estados de carga, error, guardado, sesión vencida y negocio no creado.

## 8. Dispositivos (sección de Configuración)

- [x] Eliminar la vista independiente de turno: centralizar preparación, renovación y gestión de celulares en `/configuracion#dispositivos`. Mantener el ingreso con PIN para personas autorizadas sin darles permisos de administración.

- [ ] Ordenar el flujo: identificar negocio, elegir personas, preparar dispositivo y confirmar.
- [ ] Diseñar entrada local con PIN y recuperación de acceso.
- [ ] Mostrar personas autorizadas y permisos con nombres comprensibles.
- [ ] Rediseñar renovación, autorización vencida y estado sin conexión.
- [ ] Diseñar reporte de dispositivo perdido y su resolución con contexto y confirmación.
- [ ] Hacer evidente qué persona y dispositivo están activos al volver a la operación.

## 9. Herramientas de viabilidad

Estas rutas parecen herramientas técnicas, no módulos de negocio. Mantenerlas fuera de la navegación de operación y revisar su UI por separado.

- [ ] `/viabilidad/local`: conservar el registro de prueba y sus estados para comprobar persistencia local.
- [ ] `/viabilidad/sync`: conservar configuración sintética y escenarios manuales de sincronización.
- [ ] Diferenciar visualmente estas herramientas de las pantallas usadas por el negocio.

## 10. Secuencia de implementación

- [ ] **Fase 1:** cerrar mapa de navegación, identidad visual y componentes compartidos.
- [ ] **Fase 2:** rediseñar portada y recorrido de primera configuración.
- [ ] **Fase 3:** rediseñar Ventas, caja y Mesas, priorizando el flujo de turno.
- [ ] **Fase 4:** rediseñar Inventario y Gastos, incluidos los vínculos entre ambos.
- [ ] **Fase 5:** rediseñar Notas, Recetas y Costos.
- [ ] **Fase 6:** rediseñar Equipo, Catálogo y preparación de dispositivos.
- [ ] **Fase 7:** revisar móvil, accesibilidad y todos los estados vacíos/error/sin conexión.

## Criterio de cierre

- [ ] Cada tarea frecuente tiene una acción principal visible y un siguiente paso claro.
- [ ] La persona sabe en qué negocio, módulo y dispositivo está trabajando.
- [ ] Permisos, conectividad y sincronización explican qué se puede hacer y qué queda pendiente.
- [ ] Ningún cambio de presentación altera reglas de caja, ventas, inventario, permisos o auditoría.
- [ ] Los flujos principales se pueden completar en móvil y escritorio sin perder contexto.
