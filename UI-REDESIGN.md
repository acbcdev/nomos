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
| Login | Sin ruta propia; formulario de acceso en `/configuracion` (`BusinessSetup`). | Existe como flujo de autenticación integrado en Configuración. | Decidir si necesita una vista de login dedicada y definir retorno al Home (`/`) después de iniciar sesión. Diseñar errores, sesión existente y recuperación de acceso. Dirección (2026-12-14): entrada por correo o teléfono invitados por quien administra (ver sección 8). |
| Preparación de dispositivo | `/configuracion#dispositivos` (`DeviceSettings`); `/turno` solo redirige. | La preparación, renovación y gestión de pérdidas requieren permisos; el ingreso con PIN funciona en un celular ya preparado. | Mejorar la guía del flujo y los estados vencido, revocado, sin conexión y sin autorización. Dirección (2026-12-14): dejar de ser el primer paso; el celular se registra al primer ingreso de la persona (ver sección 8). |
| Ventas | `/ventas` (`Sales`) | Existe: caja, venta/cuenta, pagos, servicio por mesa, preparación/entrega, traslados y revisiones/correcciones. | Reorganizar por tareas; muchas funciones viven en una sola vista. |
| Mesas | `/ventas#mesas` | Es la pantalla completa de `/ventas` (`SalesDesk`), con una sola entrada en el menú: «Mesas», o «Ventas» si el negocio no usa mesas. | — |
| Pedidos programados (**Encargos**) | Sin vista propia en producción | No existe en el código: ni ruta, ni tabla, ni RPC. `pedidos` es hoy la llave de módulo de ventas y caja (`enabled_modules`), no encargos. El destino «Pedidos» abre `/ventas`. | Referencia: `prototypes/encargos/` (ver «Decisiones del prototipo de Encargos»). Reservar «Encargos» para entregas posteriores; ventas y caja siguen en Mesas. |
| Caja | sección dentro de `/ventas` | Existe: abrir, movimientos y cierre. | Dar acceso desde Mesas para la operación del turno; queda por decidir si Caja será una sección o una vista propia. |
| Revisión de operaciones | sección dentro de `/ventas` | Existe: operaciones no verificadas, horas, cierres incompletos y conflictos de cobro/reembolso. | No hay bandeja independiente; diseñar priorización, filtros, detalle y resolución sin perder contexto. |
| Inventario | `/inventario` (`Inventory`) | Existe: existencias, artículos, entradas, conteos, cupos, ajustes y vínculos con gastos. | Reorganizar acciones frecuentes y administración; valorar vistas separadas para detalle de artículo e historial de movimientos. |
| Gastos | `/gastos` (`Expenses`) | Existe: registro, pendientes, historial y vínculo con compra de inventario. | — |
| Notas y recetas | `/notas` (`Notes`) | Existe: apuntes y edición/listado de recetas en una página. | La navegación entre apuntes y recetas no tiene rutas propias; definir vistas/secciones y estados de detalle/edición. |
| Costos de receta | dentro de `/notas` (`RecipeCosts`) | Existe como sección/componente. | No tiene ruta propia; mejorar lectura, selección de receta y explicación de datos faltantes. |
| Configuración | `/configuracion` (`BusinessSetup`) | Existe: acceso/creación, identidad y operación, equipo, catálogo y acceso de consulta. | Diseñar recorrido de alta y separar secciones para localizar ajustes y permisos. |
| Viabilidad local | `/viabilidad/local` | Existe como herramienta técnica. | Mantener fuera de navegación de negocio; renovar UI solo si sigue siendo una herramienta de soporte. |
| Viabilidad de sincronización | `/viabilidad/sync` | Existe como herramienta técnica. | Mantener fuera de navegación de negocio; renovar UI solo si sigue siendo una herramienta de soporte. |
| Administración de equipo | sección dentro de `/configuracion` | Existe como sección, no como ruta. | Valorar vista dedicada solo si el tamaño/uso del equipo lo justifica. Dirección (2026-12-14): aquí se invita por correo o teléfono con permisos (ver sección 8). |
| Catálogo | sección dentro de `/configuracion` | Existe como sección, no como ruta. | Valorar vista dedicada para gestión amplia; no duplicar funciones antes de comprobar necesidad. |

### Candidatas a vistas nuevas (por decidir)

- [ ] **Login**: pantalla de acceso independiente, solo si se decide separar el formulario de acceso actual de `/configuracion`; definir su ruta y retorno al Home `/`.
- [ ] **Mesas**: vista de servicio que muestre disponibilidad, cuentas activas y acceso rápido a cada mesa. Decidido en prototipo: plano por áreas con ventas directas incluidas (ver «Decisiones del prototipo de Inicio»); falta acordar pestaña o ruta.
- [ ] **Configuración › Mesas**: crear áreas, mesas, tipo de mesa y su casilla en la cuadrícula del área. Decidido en prototipo: plano de casillas con barra fija y herramientas sobre el plano (ver «Decisiones del prototipo de Configuración › Mesas»); falta el dominio.
- [ ] **Caja y turno**: resumen de caja, movimientos y cierre. Decidido en prototipo: tarjeta en el panel derecho de Inicio, sujeta a permisos (ver «Decisiones del prototipo de Caja y turno»); falta acordar cómo se llega a ella desde Mesas.
- [ ] **Encargos** (antes «Pedidos programados»): registro y seguimiento de encargos con entrega posterior, aparte del servicio en mesa. «Nuevo encargo» decidido en prototipo (ver «Decisiones del prototipo de Encargos»); «Detalle» y entrega/cobro del saldo decididos (Fila); faltan editar y cancelar.
- [ ] **Por revisar**: casos que el sistema no decide solo. Decidido en prototipo: sin página ni bandeja; los casos se abren en la columna derecha de Inicio (ver «Decisiones del prototipo de Por revisar»); falta el dominio de varias cajas.
- [ ] **Detalle de artículo / movimientos**: ficha con existencias e historial cuando se necesite más que la lista actual de inventario. Decidido en prototipo: la ficha encabeza el libro al tocar un saldo, sin ruta propia (ver «Decisiones del prototipo de Inventario»); falta Administración.
- [ ] **Detalle de gasto**: consulta de comprobante, importe, estado de sincronización y vínculo de inventario.
- [ ] **Consulta de receta/costos**: lectura separada de la edición, si pruebas de uso muestran que la pantalla actual mezcla tareas.
- [ ] **Vistas de estado transversales**: sin negocio, sin permiso, sin conexión, sincronización pendiente, error recuperable, carga y lista vacía para cada flujo relevante. Verificar cuáles faltan realmente durante el rediseño; no asumir que todas son pantallas separadas.

**No contar como vistas faltantes:** capacidades que ya aparecen como formularios, secciones o diálogos dentro de una ruta (por ejemplo, cobrar, registrar movimiento, editar receta). Primero evaluar si necesitan jerarquía visual o navegación propia; extraerlas solo si mejora el trabajo real.

## 1. Marco común de la aplicación

### Base conceptual: prototipo de marco (2026-12-11)

Referencia viva: `prototypes/marco/` (ronda 2, distribución **Cuaderno**; la ronda 1 queda en `prototypes/marco/ronda-1/`). Es la base que toman las demás pantallas, empezando por `prototypes/inicio/`. **En producción** (`BusinessFrame`, `BusinessNavigation`, `page.tsx`, `palettes.ts`, `ModuleAccess.tsx`, `index.css`); falta incluir una serifa propia.

- **Barra lateral de texto:** marca «Nomos» con el nombre del negocio debajo; destinos agrupados en **Servicio** (Inicio, Mesas, Encargos) y **Gestión** (Inventario, Gastos, Notas, Configuración); el activo se marca con peso y una raya a la izquierda (con el acento en paletas de color). Al pie: persona activa y dispositivo. Sin iconos.
- **Móvil:** la barra lateral pasa a un cajón (`dialog`) con el mismo contenido; en la barra superior quedan marca, menú y estado.
- **Estado del dispositivo:** arriba a la derecha, «En línea / Sin conexión · N pendientes». Al tocarlo se abre un detalle («Camila Gómez · Caja 1») que explica qué queda guardado sin conexión.
- **Voz editorial:** serifa para títulos, encabezados de sección y frases de resumen; sans (Manrope) para datos, filas y controles. Pendiente: incluir una serifa propia en producción (hoy usa la del sistema).
- **Base compartida, una sola vez:** una familia, pocos tamaños (`--t-xs`, `--t-sm`, `--t-md` más los títulos), un radio (`--radius`), líneas finas en lugar de sombras, importes con cifras tabulares.
- **Estado = punto + texto:** el color va en un punto; el texto queda neutro (por cobrar en ámbar, en preparación en azul, en servicio en verde).
- **Paletas como eje propio:** 12 paletas (Cuaderno, Terracota, Salvia, Porcelana, Pizarra, Ciruela, Mostaza, Bruma, Lino, Nube, Rosa, Menta) que solo cambian color (papel, tinta, material de la barra lateral, acento y estados), nunca tipografía ni radio. Claro u oscuro sigue al dispositivo; los oscuros no llegan a negro.
- **Acento con contraste calculado:** cada paleta define un color semilla; el texto sobre el acento (negro o blanco) se elige por contraste, y en oscuro el acento se aclara.
- **Elección de paleta:** en Configuración › Apariencia; se guarda en el navegador.
- **Páginas de área:** encabezado con antetítulo (Servicio / Gestión), título y una línea de descripción; debajo, secciones con encabezado, contador y filtro segmentado cuando aplica.

### Permisos en la navegación (2026-12-14)

Decidido en la conversación sobre Gastos; sin prototipo propio todavía.

- **Sin permiso, sin enlace:** la barra lateral y el menú móvil solo muestran módulos habilitados y autorizados para la persona activa. Producción ya lo hace (`availableBusinessLinks`); el prototipo de Gastos lo refleja en el escenario «Sin permiso de Gastos».
- **La ruta no redirige ni da 404:** si alguien llega por URL, favorito o botón atrás, la página muestra un estado «sin permiso» dentro del marco. La URL existe y el permiso depende de quién esté activo en ese celular; un 404 no dice cómo arreglarlo y una redirección pierde la explicación. Un 404 real queda solo para URLs inexistentes (hoy caen en el Home: por decidir).
- **El estado explica según la causa:** sin sesión → iniciar sesión; celular sin registrar → ir a Configuración; módulo desactivado → «su historial se conserva»; sin permiso → nombre real del permiso (p. ej. «Operar Gastos») y persona activa. «Cambiar de persona» solo aparece si el celular tiene varias personas autorizadas; la salida común es «Ir a Inicio».
- **Inicio** debe ocultar también las filas de Gestión sin permiso (hoy el prototipo de Inicio no lo hace).
- [x] Diseñar el estado «sin permiso» como pieza común para todos los módulos (`ModuleAccessNotice` en `src/business/ModuleAccess.tsx`, usado en Ventas, Inventario, Gastos y Notas).

- [x] Definir identidad visual: paleta, tipografía, escala de espacios, radios, bordes, elevación e iconografía.
- [x] Diseñar cabecera con identidad del negocio, módulo actual y acceso al inicio.
- [x] Rediseñar navegación entre Pedidos, Mesas, Inventario, Gastos, Notas y Configuración; dejar claro cuál módulo está activo.
- [x] Resolver navegación móvil sin ocultar destinos ni acciones de uso frecuente.
- [x] Unificar títulos, descripciones, encabezados de sección, tarjetas y listas.
- [ ] Unificar botones primarios, secundarios, destructivos, enlaces y estados deshabilitados.
- [ ] Unificar campos, selectores, áreas de texto, ayudas, errores y validación accesible.
- [ ] Definir presentación de alertas, confirmaciones, diálogos, recibos, carga, éxito y error.
- [x] Mostrar conectividad y operaciones pendientes sin tapar la tarea principal.
- [ ] Revisar foco de teclado, etiquetas, contraste, objetivos táctiles, lectores de pantalla y movimiento reducido.

## 2. Home e inicio (`/`)

### Decisiones del prototipo de Inicio (2026-12-11)

Referencia viva: `prototypes/inicio/` (variante **Estado**), servida sobre el marco de `prototypes/marco/`. **En producción parcial** (`Home.tsx`, `HomePanels.tsx`, `table-tile.tsx`, `CashKeypad.tsx`); faltan venta directa interactiva en Inicio, áreas/tipos/coordenadas de mesa, medios de pago distintos a efectivo y Encargos.

- **Estructura «Panel»:** las mesas a la izquierda; la cuenta elegida queda fija a la derecha (productos, agregar, pedir la cuenta, cobrar), sin diálogo. Debajo del plano: Ventas directas y Gestión. A la derecha, bajo la cuenta: Próximos encargos y Por atender. En móvil el orden es plano → cuenta → resto, para que la cuenta quede junto a la mesa tocada.
- **Venta directa = ticket, no cuenta:** «Venta directa» abre «Nuevo ticket» en el panel derecho; se tocan productos (se agrupan: «2 × Latte»), se cobra y termina. No queda nada abierto; la sección Ventas directas lista los tickets cobrados del turno, solo lectura.
- **Gestión en Inicio (variante «Resumen», 2026-12-12):** una sección «Gestión» con una fila por módulo (Inventario, Gastos, Notas): nombre, una frase del estado de hoy y una flecha que lleva al módulo. Sin cifras grandes ni detalle; eso vive en cada módulo. Configuración no aparece. Filas sin líneas divisorias: el texto queda alineado al borde de la sección y el hover es un fondo redondeado que sobresale 0.75rem por lado (con líneas, un hover que se sale de ellas choca con los bordes redondeados). Descartadas: franja de mini-tarjetas, avisos agrupados por módulo, frase en el encabezado y filas desplegables.
- **Nombres:** «Pedidos» pasa a llamarse **Encargos** y queda solo para entregas posteriores. **Mesas** maneja todas las ventas del turno, también las directas (sin mesa / para llevar). No usar «Mostrador» en la UI.
- **Plano de mesas:** un solo bloque con todas las mesas; cada **área** (definida por el negocio) es una región con un tinte derivado del acento de la paleta, nunca de los colores de estado. Solo mesas: sin paredes, ventana, barra ni caja.
- **Tipos de mesa:** redonda (2), cuadrada (4), rectangular (6), sofá (4) y alta (2), dibujadas desde arriba con trazo fino y sus sillas.
- **Posición:** cada mesa ocupa una casilla (columna, fila) de la cuadrícula de su área; así nunca se superponen y se ven bien en móvil. Crear áreas, mesas, tipos y posiciones va en **Configuración › Mesas**, no en Inicio.
- **Estado y selección:** mesa libre punteada; en servicio en verde; por cobrar en ámbar. Al elegir una mesa, las demás se atenúan y la elegida toma su color de estado sobre toda la ficha (dibujo, estado y valor). Tocarla otra vez quita la selección. El hover no cambia el color de estado de las mesas ocupadas. Una cuenta sin productos muestra «Recién abierta», sin importe.
- **Cobro con teclado (2026-12-12):** «Cobrar» abre una hoja (abajo en móvil, centrada en escritorio) con el total, el efectivo recibido en grande, botones de billete (Exacto y los siguientes redondeos: 48.500 → 49.000, 50.000, 60.000) y un teclado numérico; el botón principal dice el resultado («Cobrar · cambio $ 1.500», «Faltan $ 8.500») y no se activa si el efectivo no alcanza. Al cobrar, la misma hoja muestra el cambio que hay que entregar y «Listo». Vale igual para una cuenta de mesa y para una venta directa, en Inicio y en Mesas. Implementado en `prototypes/inicio/cobro.tsx`. Descartadas: cobro dentro del panel (en el celular el teclado del sistema tapa media pantalla) y «un toque» con deshacer (no guarda el efectivo recibido).
- **Medio de pago (2026-12-12):** arriba de la hoja, un selector con los medios que el negocio activó: Efectivo, Nequi, Bre-B y Tarjeta. Efectivo usa el teclado y calcula el cambio. Los demás muestran el total, cómo comprobarlo (app de Nequi, banco para la llave Bre-B, comprobante del datáfono), una referencia opcional y «Confirmé el pago por …». La verificación es manual. El medio categoriza cada cobro: aparece en el recibo, en Ventas directas y en un desglose del turno («Cobrado: Efectivo … · Nequi …»). Solo el efectivo cuenta para la caja.
- **Cambios de dominio que exige el medio de pago** (hoy `business_account_payments` solo admite efectivo y exige `register_id`, `received` y `change`):
  - [ ] Columna de medio y referencia opcional en `business_account_payments`; `received`/`change` solo para efectivo.
  - [ ] Configuración › Cobros: activar medios por negocio (la llave Bre-B o la cuenta Nequi solo como dato de referencia).
  - [ ] Cierre de caja: esperar solo el efectivo; el resto se informa por medio.
  - [ ] Correcciones y reembolsos según el medio (un reembolso por Nequi no sale del cajón).
  - [ ] Permisos: `cash.collect` hoy significa «Cobrar en efectivo»; definir si los otros medios usan el mismo permiso.
  - Pendiente de decidir: pago mixto (efectivo + Nequi en una cuenta) choca con `account_id unique`; verificación automática con banco o pasarela, que requiere investigar proveedores y choca con la operación sin conexión.
- **Falta para el cobro:** el modo `exact` de `cash_entry_mode` (hoy la hoja siempre pide el efectivo recibido), el estado guardado en el celular sin conexión y el recibo para compartir o imprimir.
- **Falta para implementar:** `business_tables` solo tiene `name` y `status`; hace falta guardar área, tipo, columna y fila (migración + RPC), la vista Configuración › Mesas y el marco nuevo en producción (Fase 1).

### Decisiones del prototipo de Encargos (2026-12-12)

Referencia viva: `prototypes/encargos/` (variante **Panel**), sobre el marco de `prototypes/marco/` y el Shell de `prototypes/inicio/`. Las rondas descartadas están en `ronda-1/` y `ronda-2/`. **En producción** (`src/scheduled-orders/`, migración `20261231000100_scheduled_orders.sql` sin aplicar); sin cola sin conexión, edición ni cancelación.

- **Un solo marco, sin salto:** la página Encargos conserva título, ancho y columnas en la lista y al crear. Lista a la izquierda; a la derecha, el resumen o el panel del encargo nuevo. Crear cambia el contenido en el sitio. Descartadas: página aparte con otro título y ancho (el salto molestaba) y **Hoja** (diálogo sobre la lista).
- **Columna derecha en la lista = Resumen**, no un vacío: próxima entrega («en 2 días · cliente»), saldo por cobrar (total menos anticipos) con anticipos recibidos, y por preparar (productos sumados por día de entrega, próximos dos días).
- **Nuevo encargo, a la izquierda: Buscar + Categorías.** Buscador sobre todo el catálogo y chips Frecuentes + categorías con contador de lo elegido; escribir reemplaza los tiles por filas con −/+; Enter agrega el primer resultado. Descartadas: **Ficha** y **Agenda** (ronda 1), y Buscar, Categorías o **Escribir** (`50 pandebono`) por separado. Los tiles solos no escalan con catálogo grande.
- **Nuevo encargo, panel derecho:** líneas con cantidad editable y subtotal, total, cliente (nombre; teléfono opcional), fecha y hora con atajos (Mañana, Sábado, Lunes), anticipo (monto, medio, «Mitad», saldo al entregar) y nota. Guardar se habilita cuando no falta nada y dice qué falta («Falta: cliente, fecha y hora»). Bloquea horas ya pasadas hoy y anticipo mayor que el total. Sin conexión, el aviso dice que quedó guardado sin conexión.
- **Vocabulario neutro:** sin palabras de un tipo de negocio («cocina», «comanda», «torta») en etiquetas, ayudas ni nombres de variante. Los datos de ejemplo pueden ser de café.
- **Nombre y llave:** «Pedidos» se retira como nombre de UI. En el código `pedidos` es la llave que habilita cuentas y cajas (`enabled_modules`, triggers `require_pedidos_enabled`); renombrarla rompería ventas y caja.

**Detalle y entrega (ronda 4, 2026-12-12):**

- **Fila (elegida):** el encargo se abre en su propia fila (un solo abierto a la vez) y el Resumen se queda a la derecha. Muestra cliente y teléfono, entrega, productos con subtotal, total, anticipo recibido, saldo por cobrar y nota. Descartadas (en `prototypes/encargos/ronda-4/`): **Detalle** (el detalle reemplaza el Resumen en la columna derecha) y **Directo** (botón «Entregar» en cada fila, sin detalle).
- **Entregar:** con saldo, abre la hoja de cobro de Inicio con el saldo (total menos anticipo) y muestra el recibo; sin saldo entrega directo. El encargo pasa a «Entregados hoy» y baja el saldo por cobrar del Resumen. Solo se cobra el saldo.
- **Fuera de esta ronda:** editar y cancelar. Cancelar con anticipo obliga a decidir si se devuelve.

Falta para implementar:

- [ ] Decidir la llave del módulo (propuesta: llave nueva `encargos`, `pedidos` sigue siendo ventas con etiqueta Mesas) y actualizar `GLOSSARY.md` («Pedido programado» pasa a «Encargo»).
- [ ] Esquema: encargo con líneas, cliente, fecha y hora, anticipo con medio y nota; permisos propios.
- [ ] Anticipo: ¿entra a la caja del turno al recibirlo o al entregar? Hoy el texto dice que no pasa por caja hasta la entrega. ¿Qué permiso usa, `cash.collect` u otro? (misma pregunta que los otros medios de pago).
- [ ] Editar y cancelar un encargo (no prototipados). ¿Se devuelve el anticipo al cancelar?
- [ ] Entrega: ¿el saldo cobrado en efectivo entra a la caja del turno? (misma pregunta del anticipo; hoy el prototipo solo reutiliza la hoja de cobro).
- [ ] «Frecuentes» calculados del uso real; hoy están fijos en el prototipo.

### Decisiones del prototipo de Caja y turno (2026-12-12)

Referencia viva: `prototypes/caja/` (variante **Panel**), sobre el marco de `prototypes/marco/` y el Shell de `prototypes/inicio/`. Rondas descartadas: `ronda-1/` (Pulso/Libro/Relevo y Registro/Cuadre/Bitácora, antes del marco), `ronda-2/` (Sección en Mesas, Página propia, Hoja desde la barra superior) y `ronda-3/` (Barra del turno, Pestaña en Mesas). **En producción parcial** (`CashBreakdown.tsx`, `CashKeypad.tsx`, `HomePanels.tsx`, `SalesCash.tsx`); faltan acciones de caja en línea dentro de Inicio y los cambios de dominio pendientes.

- **Ubicación = Panel:** Caja es el estado en reposo de la columna derecha de Inicio (hoy «Nada abierto»). Al tocar una mesa o abrir una venta directa la reemplaza esa cuenta; al soltarla vuelve Caja. Sin destino nuevo en el menú.
- **Contenido (igual en todas las rondas):** efectivo esperado grande con «Total conciliado / parcial»; desglose (fondo inicial, ventas en efectivo, entradas, retiros); movimientos con filtro Todos/Entradas/Retiros (3 recientes, «Ver los N»); «Nuevo movimiento» en línea; «Cerrar caja» abre la hoja con teclado del cobro (contado, diferencia, motivo si hay un dispositivo perdido); recibo de cierre. Solo el efectivo cuenta; los demás medios se informan aparte.
- **Permisos (los reales de `business-types.ts`):** sin `cash.open` ni `cash.collect` la tarjeta no se muestra y la columna conserva su estado vacío original. `cash.open` («Abrir y preparar caja») abre y cierra la caja; `cash.collect` («Cobrar en efectivo») registra movimientos. Quien tiene uno y no el otro ve el resumen y los movimientos, y en lugar del botón que no puede usar ve una línea que nombra el permiso faltante.
- **Reglas de dominio conservadas:** movimiento sin conexión queda «Sin sincronizar» y no suma hasta sincronizar; sin conexión o con pendientes no se puede cerrar ni abrir; un dispositivo perdido exige motivo y deja el cierre incompleto («Por revisar»). La caja lista a las personas que trabajan en ella, por nombre.
- **Escenarios del prototipo:** selector de escenario (en curso, por abrir, dispositivo perdido) y de permisos (abrir y cobrar, solo cobrar, solo abrir, sin permisos) en la esquina inferior derecha; la conexión se simula en el estado de la barra superior.

Falta para implementar:

- [ ] Confirmar si quien solo tiene `cash.collect` debe ver el efectivo esperado (en producción el resumen se muestra a quien opera ventas; arqueo a ciegas es una alternativa).
- [x] Mesas no tiene columna derecha: decidir cómo se llega a Caja desde ahí (hoy el panel solo existe en Inicio).
- [ ] La frase de Inicio «Caja abierta desde las 8:02…» está fija en el prototipo; debe salir del estado real de la caja (abierta, por abrir, cerrada).
- [ ] `exact` en `cash_entry_mode` para el conteo del cierre, y las preguntas de medios de pago que afectan al cierre (ver «Cambios de dominio que exige el medio de pago»).

### Decisiones del prototipo de Por revisar (2026-12-19)

Referencia viva: `prototypes/revision/` (variante **En contexto**). Descartadas en la misma ronda: Panel (página con lista y detalle) y Cola (un caso a la vez). **En producción (una caja)** en Inicio (`HomeReviews.tsx`, `home-reviews.ts`, `Home.tsx`, `HomePanels.tsx`) y `SalesReviews.tsx`; falta el dominio de varias cajas. Casos y reglas tomados de `src/sales/SalesReviews.tsx`.

- **Ubicación = En contexto:** sin página propia. Cada caso es una fila de «Por atender» y se abre en la columna derecha de Inicio, como una mesa; al resolver pasa al siguiente. Una mesa o venta directa abierta toma la columna.
- **Volver a abrir:** mientras queden casos, la tarjeta de Caja muestra arriba una línea con acceso («El cierre espera 2 revisiones de 7. Revisar» o «7 casos por revisar. Revisar»). Si la persona no ve Caja, la tarjeta queda solo con esa línea.
- **«Fuera de vigencia»** (antes «Celular sin autorización»): sin un permiso válido no se puede registrar nada (`submit_business_operation_for_review` lo rechaza). El caso es otro: la persona tenía acceso, trabajaba sin conexión, se lo revocaron o venció y siguió registrando; al reconectarse queda en revisión.
- **Nombrar por persona, no por dispositivo (todos los prototipos vivos, 2026-12-19):** «celular» no aparece en la interfaz. Lo guardado sin conexión dice «sin conexión»; las invitaciones son por «correo o teléfono»; la gestión de equipos se llama «Dispositivos». Los casos dicen quién lo hizo («Luisa Mejía», «Devolución de Andrés Ruiz»), nunca «celular Terraza» ni «Hora en el celular». El dispositivo es contexto técnico y no aparece como nombre en la interfaz.
- **Permisos:** solo «Revisar operaciones» (`operations.review`) ve y resuelve; «Abrir y preparar caja» solo ve cierres incompletos, en lectura. Cada decisión pide motivo (≤ 500) y queda en el historial; resolver necesita conexión (las colas no están en la copia local).
- **Una caja o varias:** la cantidad la define el negocio, no hay modo. Con una caja el nombre no aparece y nada cambia. Con dos o más, cada caso dice de qué caja es y la tarjeta de Caja muestra la de la sesión («Caja 1») y solo sus bloqueos («El cierre de Caja 1 espera una revisión de 7»).

Cambios de dominio que exige «varias cajas»:

- [ ] Tabla de cajas del negocio (nombre, activa) con una predeterminada; hoy no existe.
- [ ] Reemplazar `one_open_cash_register_per_business` (una sola caja abierta por negocio) por una abierta por caja definida.
- [ ] Asignar una caja específica a cada persona (decidido 2026-12-19: por persona, no por dispositivo; sesión «Camila Gómez · Caja 1»). Hoy la caja guarda dispositivos (`participating_device_ids`); pasar a personas es parte del cambio.
- [ ] Bloqueo del cierre por caja: los reembolsos ya se filtran por caja (`has_business_refund_review_pending(p_business_id, p_register_id)`); las horas dudosas no (`has_business_time_review_pending` mira todo el negocio).
- [ ] Pantalla para agregar cajas y asignarlas: va en Configuración, prototipo aparte.

- [x] Rediseñar el inicio operativo existente para hacer más claras la acción principal, las alertas y los accesos por permiso.
- [x] Mejorar la presentación del negocio y la persona/dispositivo activos cuando esa información esté disponible.
- [x] Dar prioridad a la acción principal del turno: abrir o continuar ventas.
- [x] Mostrar accesos a los módulos habilitados y autorizados para esa persona.
- [x] Mostrar tareas pendientes relevantes: caja, sincronización, configuración incompleta o revisiones.
- [x] Diseñar estados sin negocio, sin sesión, sin módulos activos y sin permisos.
- [x] Definir el primer recorrido de una persona que aún no configuró su negocio (ver «Decisiones del prototipo de Primer uso»).

### Decisiones del prototipo de Primer uso (2026-12-31)

Aprobado. Referencia viva: `prototypes/primer-uso/` (variante **Lista**), sobre el marco de `prototypes/marco/` y el Shell de `prototypes/inicio/`. **En producción sin importación** (`home-first-use.tsx`). Rondas descartadas, solo como referencia de código (no se ejecutan): `ronda-1/` (Guía, Lista sin importación y Vendiendo; la Lista fue la base) y `ronda-2/` (Al lado, Chat y En su sitio; de Al lado quedó la revisión).

- **Es Inicio, sin pantalla aparte:** un negocio recién creado ve «Salón» con la sección «Para empezar»: filas **Lo que vendes**, **Caja** y **Mesas** (opcional), con estado de punto + texto. La frase bajo el título dice qué falta. «+ Venta directa» se activa con al menos un producto y la caja abierta. Los módulos apagados no aparecen en el menú.
- **Una sola tarjeta a la derecha:** en la misma columna de una cuenta abierta se importa, se revisa el original, se abre la caja y aparece el ticket.
- **Importar sin formato preferido:** una sola caja para pegar, escribir, arrastrar o adjuntar (lista, carta, hoja de cálculo, PDF, fotos), más «Usar mi agente» y «Escribir a mano». La fila «Lo que vendes» tiene su botón **Importar**. Descartado: presentar la importación como «fotos».
- **Revisión en el mismo marco:** filas editables a la izquierda, las dudosas primero; a la derecha el original en su propio formato, con la línea revisada resaltada. «Crear N productos» va arriba del original para que quede visible.
- **Reglas:** nada se guarda sin aprobar; un dato que no se lee o es ambiguo se marca y no se inventa; un producto sin precio queda fuera; sin conexión no se importa ni se guarda.
- **Después de la primera venta:** la izquierda muestra las mesas y debajo las ventas directas. «Cuando quieras» recuerda Equipo, Cobros y Módulos.
- La lectura del prototipo es simulada: cualquier origen devuelve la misma lista de ejemplo.

Falta para implementar:

- [ ] Decidir qué es «mi agente»: el lector dentro de Nomos, un agente externo o ambos. Uno externo necesita un conector que solo pueda crear borradores.
- [ ] Conciliar con las decisiones de IA del MVP (`.scratch/mvp/issues/08-evaluacion-y-limites-ia.md`): cada capacidad es opt-in por negocio, la activa un administrador y requiere una suite aprobada. Importar el catálogo no es ninguna de las tres capacidades definidas (chat, comprobantes, análisis) y aquí se usa antes de configurar nada.
- [ ] Decidir si el borrador se guarda o vive en la sesión (en el prototipo se pierde al recargar), y qué formatos, tamaños y cantidad de archivos se aceptan.
- [ ] Importar sobre un catálogo con productos: cómo tratar duplicados.
- [ ] Alcance: hoy solo productos y cantidad de mesas. Gastos, existencias, recetas y equipo no se importan.
- [ ] Crear mesas desde aquí debe activar el módulo `mesas`; un negocio nuevo solo trae `pedidos`.
- [ ] No probado en el prototipo: móvil, tema claro, adjuntar o arrastrar un archivo real, usar el agente y escribir a mano en la versión final, sin conexión, cobrar la primera venta y las mesas que aparecen después.

## 3. Ventas y mesas (`/ventas`)

- [x] Separar por tarea: **Mesas** para comandas, cuentas, cobros y caja durante el servicio; **Pedidos** para encargos de entrega posterior. Definir enlaces directos y estado activo.
- [x] Decidir dónde quedan las ventas inmediatas sin mesa (mostrador o para llevar).
- [x] Diseñar inicio de sesión, dispositivo sin preparar, falta de permiso y módulo desactivado.
- [x] Simplificar el flujo de caja: abrir, consultar movimientos, registrar entrada/salida y cerrar turno.
- [x] Simplificar apertura de cuenta, modo de servicio y selección de mesa.
- [x] Rediseñar búsqueda/selección de productos, captura de cantidad o importe y agregado a la cuenta.
- [x] Hacer visible el resumen de cuenta y el siguiente paso: cobrar, seguir atendiendo o entregar.
- [x] Diseñar pago, cambio, recibo y confirmación para operación rápida en móvil.
- [x] Ordenar preparación, entrega, separación de productos y traslado entre cuentas.
- [ ] Agrupar correcciones, cancelaciones, devoluciones y sus motivos en un flujo entendible.
- [x] Diseñar las revisiones de cobros, reembolsos, horarios y cierres incompletos como una bandeja priorizada.
- [x] Hacer visible qué quedó guardado localmente y qué falta sincronizar.
- [ ] Revisar estados vacíos, carga, error, cuenta cerrada, conflicto y acción bloqueada.

### Decisiones de la pantalla Mesas (2027-01-01)

En producción en `src/sales/sales-desk.tsx`.

- **Una sola pantalla:** plano y «Cobrado» a la izquierda; a la derecha, una cosa a la vez: la cola «Por atender», la mesa tocada, la venta directa o el cambio del último cobro. En el celular esa columna queda debajo del plano y la pantalla baja sola hasta ella.
- **«Por atender» reemplaza Ronda y Foco:** cada cuenta abierta, ordenada por urgencia, con su siguiente paso a un toque (Entregar, Lista, Cobrar).
- **Mesa libre:** tocarla muestra el menú; la cuenta se abre al guardar los primeros productos, sin pedir nombre.
- **«Entregar N y cobrar»:** el botón de cobro marca lo que falta entregar. Queda entregado aunque se cancele el cobro.
- **Venta directa:** productos, cobro y cambio se guardan juntos. Las cuentas abiertas sin mesa están en «Para llevar».
- **Caja:** botón con el efectivo esperado junto al título; abre movimientos y cierre. Con la caja cerrada, «Abre la caja» ocupa la columna derecha.
- **Plano:** se edita solo en Configuración › Mesas.

## 4. Inventario (`/inventario`)

### Decisiones del prototipo de Inventario (2026-12-13)

Referencia viva: `prototypes/inventario/` (variante **Enlazado**), sobre el marco de `prototypes/marco/` y el Shell de `prototypes/inicio/`. Rondas descartadas: `ronda-1/` (Lista, Panel, Tareas), `ronda-2/` (Plano, Recibo, Diario), `ronda-3/` (Libro, Bitácora, Jornada) y `ronda-4/` (Tablero, En la fila). **En producción parcial** (`Inventory.tsx`, `InventoryLedger.tsx`, `InventoryStock.tsx`); faltan diálogos modales para Entrada/Ajuste, vista separada de Administración y los cambios de dominio pendientes.

- **Dos mitades visibles a la vez:** el **libro de movimientos** a la izquierda (agrupado por día: Hoy, Ayer, fecha) y los **saldos** a la derecha, agrupados en «Por reponer» y «Con existencias», con buscador. Es el Diario de la ronda 2 refinado; esconder los saldos (ronda 3) no gustó.
- **Enlazado:** tocar un saldo convierte el libro en el historial de ese artículo y pone arriba su ficha (saldo, «Registrar entrada», «Ajustar», «Ver todo»). Tocarlo otra vez o «Ver todo» devuelve el libro completo. «Registrar entrada» y «Ajustar» del encabezado abren un diálogo sin artículo elegido.
- **Fila del libro:** hora, artículo, detalle (tipo · persona o motivo · valor pagado) y cantidad con signo. El estado se muestra solo si está «Por sincronizar» (punto ámbar + «Sincronizar»); las filas confirmadas no repiten «Confirmado». «Sincronizar todo» es una línea sobre el libro.
- **Sin «saldo después» por movimiento:** las ventas y las recetas también descuentan existencias y no están en este libro; un saldo acumulado saldría mal.
- **Administración** (catálogo, recetas, cupos por dispositivo, vínculos con gastos) queda detrás de un enlace secundario del encabezado. No está prototipada: solo un resumen de solo lectura que muestra dónde vive cada cosa.
- **Reglas de dominio conservadas (revisadas en el código):** «por reponer» es saldo confirmado 0; una entrada sin conexión queda por sincronizar y no mueve el saldo; los ajustes (merma, sobrante, devolución física) necesitan conexión; la devolución solo aplica a productos terminados. Permisos con sus nombres reales: «Operar Inventario» (`inventory.write`) registra entradas y «Registrar mermas y devoluciones físicas» (`inventory.adjust`) los ajustes; quien no tiene uno ve el texto que nombra el permiso faltante.
- **Ideas descartadas que pueden volver:** recibir varios artículos en una sola tabla (Recibo, ronda 2), «+» en cada saldo para registrar sin diálogo y franja con tres cifras arriba (ronda 4).
- **Escenarios del prototipo:** selector de permisos (operar y ajustar, solo operar, solo consulta) abajo a la derecha; la conexión se simula en el estado de la barra superior.

Falta para implementar:

- [ ] **Responsable en el libro:** `list_business_inventory_movements` trae `operational_day` y `created_at` pero no la persona, y los ajustes solo traen `device_id`. El prototipo muestra la persona; hace falta devolverla o quitarla del detalle.
- [x] **Un solo libro:** entradas, ajustes y borradores locales se muestran juntos ordenados por hora en `InventoryLedger.tsx`.
- [ ] **«Por debajo del mínimo»:** `inicio/Gestion.tsx` lo dice, pero el esquema no tiene mínimo por artículo (por reponer = 0). Cambiar el texto o registrar «mínimo por artículo» como cambio de dominio.
- [ ] Conteo físico inicial y reactivación, autorización vencida y vista de Administración: no prototipados.
- [ ] El marco nuevo en producción (Fase 1) y una serifa propia, igual que el resto de pantallas.

- [x] Organizar la vista principal alrededor de existencias y alertas; separar administración de acciones frecuentes.
- [ ] Rediseñar alta de artículos y configuración de unidades/control de existencias.
- [ ] Rediseñar compra/entrada, comprobación y relación opcional con un gasto.
- [ ] Diseñar conteo físico inicial y reactivación del módulo.
- [ ] Simplificar ajustes por merma, sobrante y devolución física.
- [ ] Presentar cupos por dispositivo y sus límites con claridad.
- [ ] Rediseñar recetas de productos preparados y vínculos explícitos con ingredientes.
- [x] Hacer distinguibles las entradas pendientes, sincronizadas y rechazadas.
- [ ] Diseñar historial y detalle de movimientos con fecha, responsable, cantidad y motivo.
- [x] Revisar inventario desactivado, sin permiso, sin conexión y sin artículos.

## 5. Gastos (`/gastos`)

- [x] Hacer rápido el registro de importe, concepto y comprobante.
- [x] Aclarar el efecto de pagar desde caja abierta antes de guardar.
- [x] Diferenciar gastos locales pendientes de gastos sincronizados.
- [x] Rediseñar historial y apertura de comprobantes.
- [x] Simplificar el vínculo entre una compra de inventario y un gasto existente.
- [x] Cubrir sin gastos, archivo inválido, error de sincronización, falta de caja y falta de permiso.

### Decisiones de Gastos (2027-01-01)

- **Registrar varios seguidos:** al guardar, el formulario queda vacío con el cursor en el importe; el concepto sugiere los anteriores y el botón repite el importe con formato.
- **El comprobante viaja aparte:** el gasto se envía primero y el archivo después. Mientras falte, dice «Por subir» y se puede abrir desde el celular que lo tiene.
- **Un solo lugar para vincular:** el detalle del gasto, con las entradas del mismo valor primero. También funciona sin conexión.
- **Por resolver:** lo que el servidor no acepta queda arriba del historial con su motivo, para reintentar o descartar.

## 6. Notas, recetas y costos (`/notas`)

### Decisiones del prototipo de Notas (2026-12-15)

Referencia viva: `prototypes/notas/` (variante **Lateral**, `Lateral2` en `Nota.tsx`), sobre el marco de `prototypes/marco/` y el Shell de `prototypes/inicio/`. Rondas descartadas: `ronda-1/` (Pestañas, Panel, Ficha), `ronda-2/` (Columnas, Cola, Tabla, Hoja) y `ronda-3/` (Archivo, En vivo: texto con encabezado `---`); en `Nota.tsx` quedan sin usar Página, Tarjetas, Buscador, Adaptable, Expandida y el Lateral anterior. **En producción parcial** (`Notes.tsx`, `NotesPanel.tsx`, `RecipeCosts.tsx`, `use-recipe-costs.ts`); faltan costos en vivo dentro del editor y los cambios de dominio pendientes.

- **Apuntes y recetas son una sola cosa, la «nota».** Título y texto; «Añadir ingredientes» la convierte en receta. Un índice, un botón «Nueva nota». Es una fusión solo de interfaz: lo guardado sigue siendo título y cuerpo (apunte) o líneas estructuradas con versiones (receta).
- **Costos no es un destino:** vive en cada línea de ingrediente (importe y origen: «Última compra» o «Precio manual») y su total al pie. «Poner precio» se escribe en la misma fila. Los adicionales y el total («Elaboración estimada» o «Faltan N») cierran la receta.
- **Lateral:** tarjetas en columnas a la izquierda y panel fijo a la derecha. El panel nunca está vacío: abre en «Nota nueva»; cerrar una nota vuelve a ese editor.
- **Tarjetas por lo que son:** la receta lleva fondo y un segmento por ingrediente (verde si tiene precio) con su total o «Falta N»; el apunte solo lleva contorno y fecha. Títulos en serifa.
- **Receta en el panel como libro de cuentas:** cantidad, ingrediente, línea de puntos, costo. El total es el único número grande.
- **Formulario sin saltos:** textarea de alto fijo, cada ingrediente en dos líneas fijas (cantidad, unidad, nombre, quitar / vínculo con Inventario, costo), el campo de precio ocupa la misma caja que su botón, y el error de un campo sale en la línea de su etiqueta.
- **Sintaxis descartada:** escribir `---`, `tipo: receta` y `- 100 g Nombre` (ronda 3) se sintió técnico y pesado. Los vínculos con Inventario se siguen eligiendo a mano.
- **Nombre del módulo sin decidir:** el prototipo usa «Recetas y apuntes» (constante `NAME`). Descartados: Libreta, Manual, Documentos, Archivo. Renombrar toca también `src/notes/`, el permiso «Operar Notas» y los enlaces de navegación.
- **Reglas de dominio conservadas (revisadas en el código y las migraciones):** leer y escribir Notas piden el mismo permiso, «Operar Notas» (`notes.write`); los costos piden «Consultar costos» (`costs.read`); los apuntes solo se crean (título hasta 120, texto hasta 10 000); `list_business_recipes` devuelve solo la versión actual y guardar crea una versión nueva; el vínculo con Inventario es solo por elección explícita y escribir el nombre lo quita; los precios manuales y adicionales no se guardan; Notas no tiene cola sin conexión (guardar necesita conexión). El texto dice «no registra producción» y no «no consume existencias», porque las recetas se vinculan a productos de Inventario.
- **Escenarios del prototipo:** selector de permisos (Notas y costos, solo Notas, sin permiso, sin apuntes ni recetas) abajo a la derecha; la conexión se simula en el estado de la barra superior.

Falta para implementar:

- [ ] **Fusión en el dominio:** hoy hay dos modelos (apunte y receta). Decidir si «nota con ingredientes» es solo interfaz (como el prototipo) o un cambio de dominio; en particular, que un apunte no se pueda editar choca con «una sola cosa».
- [ ] **Permiso de solo lectura:** no existe; quien lee Notas necesita «Operar Notas».
- [ ] **Versiones anteriores:** no hay RPC para listarlas; el prototipo solo dice que se conservan.
- [ ] **Precios manuales y adicionales** no se guardan; guardarlos sería un cambio de dominio.
- [ ] **Costo por unidad:** producción no divide por el rendimiento aunque exista; el prototipo solo avisa cuando falta.
- [x] **Una fila de adicional vacía:** ignorada en `computeRecipeCost` (`src/notes/use-recipe-costs.ts`).
- [ ] **Nombre del módulo y módulo ↔ documento de Notas** (aún no existe).
- [ ] No probado en el prototipo: móvil, guardar dentro del panel nuevo, sin conexión y sin permisos en Lateral 2.
- [ ] El marco nuevo en producción (Fase 1) y una serifa propia, igual que el resto de pantallas. Producción usa Tailwind en `src/index.css`; el prototipo usa clases `q-*`.

Lista de trabajo anterior:

- [x] Separar Apuntes, Recetas y Costos estimados mediante secciones o pestañas claras.
- [x] Mejorar lectura de apuntes y creación de una nota.
- [ ] Simplificar el editor de recetas: rendimiento, ingredientes, unidades y origen opcional de inventario.
- [x] Hacer visible que guardar una receta crea una nueva versión y no registra producción ni consume existencias.
- [ ] Rediseñar consulta y edición de versiones anteriores.
- [x] Simplificar consulta de costos estimados y explicar cuándo falta información.
- [x] Cubrir listas vacías, permisos de escritura/consulta y errores de carga/guardado.

## 7. Configuración (`/configuracion`)

### Decisiones del prototipo de Configuración › Mesas (2026-12-19)

Referencia viva: `prototypes/equipo/` (sección Mesas del diálogo de Configuración, variante **Barra**; `?s=mesas`). Variantes descartadas del control de modo: Segmento (solo texto), Interruptor (un switch «Recortar») y En el área (el botón en el encabezado del área). En producción (`business-tables.tsx`, `floor-model.ts`) con la migración sin aplicar; faltan las animaciones, que la mesa o el área sigan al puntero al arrastrar y el desplazamiento cerca del borde. El nombre del área se edita en la barra.

- **Plano de casillas:** un área es cualquier conjunto de casillas (rectángulo, L…); cada mesa ocupa una casilla de su área. Las áreas se tiñen del acento de la paleta, como en Inicio.
- **Tamaño mínimo:** el plano mide lo que ocupan las áreas y siempre empieza en la esquina superior izquierda. Crece hacia la derecha y hacia abajo, hasta 12 columnas y 10 filas. Se ven 6 columnas a la vez y lo demás se recorre con scroll horizontal; cerca del borde, el arrastre desplaza el plano.
- **Se expande cuando hace falta:** se abre una fila y una columna de reserva al seleccionar un área o al nombrar una nueva, y todas (tantas como el área más grande) al arrastrar un área o pintar un rectángulo. Abrir y cerrar es animado. Un área nueva o movida fuera de la vista se desplaza hasta verse.
- **Herramientas en una fila sobre el plano:** a la izquierda, las de la selección (Mover/Recortar y «+ Mesa» para un área; el tipo de mesa, con íconos, para una mesa); a la derecha, Deshacer y «+ Área». La fila tiene alto fijo, así que el plano no se mueve al seleccionar.
- **Mover / Recortar:** un control segmentado con ícono y nombre; el modo activo va relleno (ámbar en Recortar). Teclas V y X, visibles en el tooltip. En Mover se arrastra el área y una casilla libre la amplía; en Recortar se sueltan sus casillas vacías, el borde del área se pone ámbar y las casillas muestran «−». Shift hace de Recortar en escritorio.
- **Barra fija abajo, del mismo alto en todos los estados:** qué está seleccionado (nombre y datos; el nombre de la mesa se edita ahí), una ayuda de hasta dos líneas que también muestra errores y el aviso sin conexión, y la salida: quitar o eliminar en texto ámbar discreto, separado de **Listo**, que es el único botón destacado.
- **Arrastre de mesas:** la casilla destino se calcula desde el centro de la mesa, no desde el cursor, y se marca con un contorno punteado y la silueta del tipo de mesa. Al soltar, la mesa se asienta animada en su casilla; si el destino no es válido, vuelve a su lugar animada.
- **Selección como en Inicio:** la mesa elegida toma el tinte de su área y las demás se atenúan.
- **Siempre se puede deshacer**, una acción a la vez. Cambiar el plano necesita conexión.

Falta para implementar:

- [x] **Dominio:** áreas en `test_businesses.floor_areas` y todo el plano se guarda con `save_business_floor`.
- [x] Quitar una mesa o un área conserva su historial (`business_tables.removed_at`).
- [ ] No probado en el prototipo: móvil, la barra en ancho angosto, y crecer hacia la izquierda o hacia arriba (no está soportado).
- [ ] Ideas pendientes: intercambiar dos mesas al soltar una sobre otra, y asentar animada también un área al soltarla.

- [ ] Convertir el acceso y la creación del negocio en un inicio guiado, sin mezclarlo con la operación diaria.
- [x] Separar Identidad y operación, Equipo, Catálogo y Acceso de consulta.
- [x] Rediseñar la configuración de módulos, acento, moneda, reglas de cobro y servicio.
- [x] Simplificar alta de miembros y asignación de permisos; mostrar el efecto de cada permiso.
- [x] Rediseñar catálogo: alta, edición, modo de venta, precio y estado.
- [x] Explicar cuándo una modificación no se puede guardar por operaciones pendientes.
- [ ] Diseñar estados de carga, error, guardado, sesión vencida y negocio no creado.

## 8. Personas, acceso y dispositivos (sección de Configuración)

### Dirección: personas primero (2026-12-14)

Estado: dirección acordada en conversación; ingreso con prototipo aprobado (abajo) y con puntos abiertos. No implementar como cerrada.

- **Principio:** Nomos no impone cómo trabaja el negocio. Un celular compartido por turnos y un celular por persona deben funcionar ambos, sin un interruptor «modo compartido / personal» a nivel de negocio. El comportamiento sale de los datos: con una sola persona autorizada en el celular no hay selector de persona; con varias, hay cambio rápido.
- **Solo correo por ahora (decidido 2026-12-21):** se invita y se entra con correo. El teléfono queda para después, cuando se elija cómo enviarle el código; donde esta sección dice «correo o teléfono», hoy aplica solo correo.
- **La persona es la identidad:** quien administra agrega a la persona con **correo o número de teléfono** y sus permisos. La persona entra con eso y ve solo lo que puede hacer (ver «Permisos en la navegación», sección 1).
- **El celular es contexto:** se registra solo en el primer ingreso y deja de ser el primer paso. «Dispositivos» pasa a una lista secundaria para celular perdido, cupos de Inventario y caja por celular.
- **Celular de turno:** tras entrar con su cuenta, la persona puede dejar el celular «compartido» (queda en su lista de personas con un PIN local) o no. El cambio rápido con PIN, hoy en `local-auth.ts`, sigue sirviendo a ese caso.
- **Descartado:** eliminar los dispositivos por completo. La caja y su cierre por celular, los cupos de Inventario, el celular perdido, la auditoría «quién y desde dónde» y el trabajo sin conexión dependen de ellos.

Lo que existe hoy (verificado en el código):

- `add_business_member_by_email` agrega por correo, pero falla si la persona aún no tiene cuenta («La persona debe crear una cuenta antes de añadirla»). Después se asignan permisos con `set_business_member_permissions`.
- Solo hay ingreso con correo y contraseña. No hay teléfono, código por mensaje ni invitaciones pendientes.
- Los dispositivos y el PIN (6 dígitos, guardado en el celular) son otra capa: copia local de autorizaciones con vencimiento que permite operar sin conexión.

Cambios de dominio que exige:

- [ ] Invitaciones pendientes: correo o teléfono sin cuenta, con sus permisos, que se reclaman al primer ingreso.
- [ ] Ingreso sin contraseña (código o enlace por correo; por teléfono requiere proveedor, ver pendientes).
- [ ] Registro automático del celular en el primer ingreso (hoy lo autoriza quien administra con `devices.authorize`).
- [ ] Sesión sin conexión: la sesión de cuenta necesita red para renovarse; la copia local de autorizaciones con vencimiento sigue siendo la base del trabajo sin conexión.
- [ ] Revisar qué permiso invita personas (hoy `team.manage`) y quién puede ver o revocar celulares.

Pendiente de decidir:

- Para después: proveedor para ingreso por teléfono, SMS o WhatsApp, con costo por mensaje. No bloquea el ingreso por correo.
- Si el PIN de cambio rápido se mantiene tal cual para celulares de turno, y cómo se revoca a una persona de un celular compartido.
- Recuperación de acceso cuando no hay PIN ni cuenta a mano.

### Decisiones del prototipo de Acceso (2026-12-21)

Aprobado. Referencia viva: `prototypes/acceso/`. **Directo**: una sola pantalla sin tarjeta que pide solo lo que falta (contacto, código o PIN). El correo ya confirmado se lee como texto con «Cambiar», no como campo. Los errores unen dos ideas: la franja bajo el campo lleva la salida y se tiñe en el mismo lugar con el mensaje y la salida («Olvidé mi PIN», «Pedir otro»); en los campos sin salida, el error aparece y empuja el botón. Sin textos de ayuda: solo título, campo, botón y datos que no se ven en otra parte. Descartadas: **Centro**, **Pase**, **Pasos**, **Equipo** (lista de personas junto a un teclado) y **Frase** (campos en línea a tamaño de título). En producción en `/entrar`, con la migración sin aplicar; las demás pantallas todavía no redirigen ahí y el ingreso con contraseña sigue en Configuración hasta que haya un SMTP propio.

- **El correo es la identidad (decidido):** nadie elige su nombre de una lista ni declara quién más entra aquí. Reemplaza el selector de persona descrito arriba en «Principio» y «Celular de turno».
- **Un solo comienzo:** se escribe el correo. Si ya entró aquí, pide el PIN, con o sin conexión; si no, envía un código. Un dispositivo compartido y uno personal funcionan igual.

Comportamiento del prototipo aprobado:

- El PIN se crea solo cuando alguien más ya entró en ese dispositivo, o al recuperar uno olvidado (2027-01-01; antes lo creaban todas las personas en el primer ingreso).
- Si solo una persona ha entrado aquí, se abre directo en su PIN, con «Cambiar» para salir de ahí; si no tiene PIN, su correo ya viene escrito.
- El nombre viene en la invitación: quien administra lo escribe al invitar. El prototipo de Equipo ya pide el nombre.
- Si alguien tiene invitación se dice solo después de comprobar su código.
- «Olvidé mi PIN» envía un código a la persona y pide un PIN nuevo; necesita conexión.
- Sin invitación se abre directo «Crea tu negocio», que dice para qué correo no hubo invitación y permite cambiarlo (2027-01-01; antes había una pantalla intermedia).
- Sin nadie en el dispositivo, cualquier pantalla muestra el ingreso en su lugar y al entrar abre la que se pidió (2027-01-01).
- Con el acceso vencido y sin conexión nadie entra; al volver la conexión, entrar con PIN lo renueva.

Antes de llevarlo a producción: ingreso con código por correo e invitaciones en el servidor. Spec inicial: `.scratch/acceso/spec.md`.

### Lista de trabajo

- [x] Eliminar la vista independiente de turno: centralizar preparación, renovación y gestión de celulares en `/configuracion#dispositivos`. Mantener el ingreso con PIN para personas autorizadas sin darles permisos de administración.

- [ ] Alta de persona en un solo paso: correo o teléfono más permisos, con estado «invitación pendiente».
- [ ] Primer ingreso de una persona (código por correo o teléfono) y registro automático del celular; qué ve si aún no tiene permisos.
- [ ] Celular personal y celular de turno: selector de persona solo cuando hay varias; opción «dejar compartido» y su PIN; sin modo global.
- [x] Mostrar personas autorizadas y permisos con nombres comprensibles y el efecto de cada permiso.
- [ ] Lista secundaria de dispositivos: renovación, autorización vencida y estado sin conexión.
- [ ] Reporte de celular perdido y su resolución con contexto y confirmación.
- [x] Hacer evidente qué persona y celular están activos al volver a la operación (perfil de la barra lateral y estado).
- [ ] Diseñar la recuperación de acceso.

## 9. Herramientas de viabilidad

Estas rutas parecen herramientas técnicas, no módulos de negocio. Mantenerlas fuera de la navegación de operación y revisar su UI por separado.

- [ ] `/viabilidad/local`: conservar el registro de prueba y sus estados para comprobar persistencia local.
- [ ] `/viabilidad/sync`: conservar configuración sintética y escenarios manuales de sincronización.
- [ ] Diferenciar visualmente estas herramientas de las pantallas usadas por el negocio.

## 10. Secuencia de implementación

- [x] **Fase 1:** cerrar mapa de navegación, identidad visual y componentes compartidos.
- [ ] **Fase 2:** rediseñar portada y recorrido de primera configuración.
- [ ] **Fase 3:** rediseñar Ventas, caja y Mesas, priorizando el flujo de turno.
- [x] **Fase 4:** rediseñar Inventario y Gastos, incluidos los vínculos entre ambos.
- [x] **Fase 5:** rediseñar Notas, Recetas y Costos.
- [ ] **Fase 6:** rediseñar Equipo (invitación por correo o teléfono), Catálogo y dispositivos como lista secundaria (ver sección 8).
- [ ] **Fase 7:** revisar móvil, accesibilidad y todos los estados vacíos/error/sin conexión.

## Criterio de cierre

- [ ] Cada tarea frecuente tiene una acción principal visible y un siguiente paso claro.
- [ ] La persona sabe en qué negocio, módulo y dispositivo está trabajando.
- [ ] El mismo flujo funciona con un celular por persona y con un celular compartido por turnos, sin configurar un modo.
- [ ] Permisos, conectividad y sincronización explican qué se puede hacer y qué queda pendiente.
- [ ] Ningún cambio de presentación altera reglas de caja, ventas, inventario, permisos o auditoría.
- [ ] Los flujos principales se pueden completar en móvil y escritorio sin perder contexto.
