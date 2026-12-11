# Spec: Resolver los avisos de mantenibilidad de React Doctor

**Status:** ready-for-agent

## Problem Statement

Quien desarrolla Nomos tiene que cambiar con frecuencia las pantallas de Ventas, Inventario y Configuración del negocio, pero sus componentes principales concentran casi toda la lógica de cada pantalla en una sola función. React Doctor reporta 8 avisos de mantenibilidad (antes 9):

- `no-high-complexity-react-function` en `Sales` (complejidad ciclomática 194, cognitiva 146), `Inventory` (52 / 86, anidamiento 8), `BusinessSetup` (28 / 22), `HomeContent` (24 / 29) y `SalesPanel` (19 / 26).
- `no-giant-component` en `Sales` (unas 5 000 líneas, 70 `useState`, 10 `useEffect`), `Inventory` (unas 1 400 líneas, 49 `useState`) y `BusinessSetup` (unas 950 líneas, 28 `useState`).

Con este tamaño, cualquier cambio en una sección (Movimiento de caja, Cuenta seleccionada, Catálogo, Mermas…) obliga a leer y entender estado que no le corresponde. Eso sube el riesgo de regresiones justo en los flujos donde hay dinero y existencias, y deja al React Compiler sin margen para optimizar.

## Solution

Partir cada componente señalado en componentes de sección y hooks enfocados, sin cambiar el comportamiento visible. Cada pantalla queda como un componente contenedor delgado que compone secciones con nombre. Cada sección es dueña de su propio estado de formulario y recibe solo los datos y acciones que necesita. Al terminar, React Doctor no reporta ningún aviso de mantenibilidad, y todas las pruebas existentes (unitarias y e2e) pasan sin modificar sus aserciones.

## User Stories

1. Como desarrollador, quiero que React Doctor no reporte avisos de mantenibilidad, para que el puntaje refleje problemas reales y no deuda conocida.
2. Como desarrollador, quiero que la pantalla de Ventas sea un contenedor que compone secciones con nombre, para encontrar el código de una sección sin recorrer 5 000 líneas.
3. Como desarrollador, quiero que Movimiento de caja sea su propio componente con su propio estado de formulario, para cambiarlo sin tocar el estado de la Cuenta seleccionada.
4. Como desarrollador, quiero que Cerrar turno de caja sea su propio componente, para razonar sobre el cierre aislado del resto de Ventas.
5. Como desarrollador, quiero que Traslados entre cuentas sea su propio componente, para modificar traslados sin riesgo de romper la apertura de ventas.
6. Como desarrollador, quiero que Abrir una venta (mesa, tipo de atención, productos) sea su propio componente, para iterar sobre la toma de pedidos de forma independiente.
7. Como desarrollador, quiero que la Cuenta seleccionada sea su propio componente, para concentrar ahí la lógica de líneas, estado de servicio y cobro.
8. Como desarrollador, quiero que Por revisar (operaciones no verificadas y sus correcciones) sea su propio componente, para mantener la revisión separada del flujo de venta.
9. Como desarrollador, quiero que Conflictos de cobro por cuenta sea su propio componente, para tratar conflictos de sincronización sin leer el resto de la pantalla.
10. Como desarrollador, quiero que el recibo, los reembolsos y la cancelación de líneas cobradas vivan en su propio componente, para cambiar reglas de reembolso con un diff acotado.
11. Como desarrollador, quiero que la carga y sincronización de datos de Ventas viva en un hook enfocado, para que los componentes de sección no repitan efectos ni carguen estado que no usan.
12. Como desarrollador, quiero que el estado que solo se usa en manejadores deje de ser `useState`, para evitar renders innecesarios.
13. Como desarrollador, quiero que Inventario sea un contenedor que compone secciones con nombre, para bajar su anidamiento de 8 niveles a algo legible.
14. Como desarrollador, quiero que Registrar compra o entrada manual sea su propio componente, para cambiar presentaciones de compra sin tocar el catálogo.
15. Como desarrollador, quiero que Entradas pendientes y Conteo físico para reactivar sean sus propios componentes, para razonar sobre la sincronización de existencias por separado.
16. Como desarrollador, quiero que Catálogo con control de existencias sea su propio componente, para editar artículos sin cargar con el estado de ajustes.
17. Como desarrollador, quiero que Recetas para productos preparados sea su propio componente, para cambiar vínculos de receta de forma aislada.
18. Como desarrollador, quiero que Cupos por celular sea su propio componente, para modificar cupos sin leer el resto de la administración.
19. Como desarrollador, quiero que Mermas, sobrantes y devoluciones físicas sea su propio componente, para cambiar ajustes de existencias con un diff acotado.
20. Como desarrollador, quiero que Vincular compra y gasto sea su propio componente, para mantener el vínculo Inventario–Gastos en un solo lugar.
21. Como desarrollador, quiero que Configuración del negocio separe Identidad y operación, Equipo, Catálogo y Acceso de consulta en componentes, para cambiar una sección sin releer las demás.
22. Como desarrollador, quiero que el inicio de sesión y la creación del negocio sean ramas tempranas con componentes propios, para que el componente principal no mezcle estados previos y posteriores a tener un negocio.
23. Como desarrollador, quiero que `HomeContent` y `SalesPanel` en Inicio expresen sus ramas con componentes o funciones con retornos tempranos en lugar de ternarios anidados, para leer cada estado de la pantalla de forma lineal.
24. Como desarrollador, quiero que los textos derivados de varios estados (títulos, mensajes vacíos) salgan de funciones puras con retornos tempranos, para que cada caso sea explícito.
25. Como persona del equipo del negocio, quiero que Ventas, Inventario, Configuración e Inicio se comporten exactamente igual después del refactor, para no reaprender nada ni perder registros.
26. Como persona del equipo del negocio, quiero que los textos, etiquetas y el orden de las secciones no cambien, para que el uso diario no se vea afectado.
27. Como persona del equipo del negocio, quiero que la operación sin conexión y la sincronización posterior sigan funcionando igual, para no perder ventas, gastos ni movimientos de inventario.
28. Como persona del equipo del negocio, quiero que los permisos y los módulos habilitados sigan controlando qué secciones veo, para que el refactor no exponga acciones que no me corresponden.
29. Como revisor, quiero que cada pantalla se refactorice en un cambio separado, para revisar diffs acotados y revertir uno sin afectar a los demás.
30. Como revisor, quiero que cada cambio sea solo un movimiento de código que preserva el comportamiento, sin funcionalidades nuevas mezcladas, para validar el refactor por equivalencia.

## Implementation Decisions

- **Receta validada:** ya se aplicó en `InventoryStock`, que salió del reporte de complejidad. La receta: extraer cada rama de render independiente a un componente de sección con props explícitas, y convertir ternarios anidados de texto en funciones puras con retornos tempranos. Las demás pantallas siguen la misma receta.
- **Un componente por sección visible.** El límite de cada componente coincide con una sección que ya tiene encabezado propio en la UI (por ejemplo «Movimiento de caja», «Mermas, sobrantes y devoluciones físicas»). Nombrar los componentes con el vocabulario de `GLOSSARY.md` (Cuenta, Catálogo, Receta, Presentación de compra, Módulo, Permiso).
- **El estado de formulario baja a la sección que lo usa.** Los `useState` que solo alimentan los campos de una sección se mueven a esa sección. El contenedor conserva solo el estado compartido entre secciones (negocio, turno, cuentas, recibos, conectividad, sesión).
- **Hooks solo para estado compartido con efectos.** La carga, sincronización y suscripción de datos de cada pantalla se extrae a un hook por pantalla. No se crean hooks de un solo uso para estado local trivial.
- **Las acciones se pasan como funciones con intención de dominio**, no como setters crudos. Por ejemplo, la sección recibe «registrar movimiento de caja», no `setMovementDirection`.
- **Sin cambios de comportamiento ni de interfaz pública.** Las rutas, los textos, las etiquetas accesibles, los `id` de campos y anclas (`#catalogo-inventario`, `#entradas-pendientes`, `#business-team`, `#business-catalog`) y el orden de render se mantienen idénticos. Las funciones de almacenamiento y sincronización (`storage`, `sync`) no cambian.
- **Los archivos nuevos viven junto a la pantalla** (en el mismo directorio de feature). No se crean capas ni directorios genéricos de «components».
- **Orden de trabajo, un cambio por pantalla:** Inicio (`HomeContent`, `SalesPanel`) → Configuración del negocio → Inventario → Ventas. Ventas va al final y en su propia rama por su tamaño y su riesgo.
- **Criterio de terminado por pantalla:** React Doctor ya no reporta `no-high-complexity-react-function` ni `no-giant-component` para esa pantalla, y no aparecen avisos nuevos en otras categorías.
- **Avisos de rendimiento y bugs vecinos** (`rerender-state-only-in-handlers`, `set-state-in-effect`, `js-hoist-intl`) se corrigen solo si el código afectado se mueve de todas formas como parte de la extracción.

## Testing Decisions

- **Una buena prueba verifica comportamiento externo:** lo que la persona ve y hace en pantalla (roles, etiquetas accesibles, textos y resultados persistidos). Nunca nombres de componentes internos, hooks ni estructura del DOM.
- **Seam principal: las pruebas e2e de Playwright por pantalla, que ya existen.** Recorren la app real como usuario y no dependen de cómo se partan los componentes. Es el seam más alto posible y no se crean seams nuevos. Las suites relevantes:
  - Ventas: cuentas de mesa, conflictos de cobro, movimientos de servicio, revisión de reembolsos, operaciones no verificadas.
  - Inventario: inventario, inventario controlado, excepciones, órdenes de reconexión, vínculo gasto–inventario, consumo de recetas.
  - Configuración: configuración del negocio, navegación del negocio.
  - Inicio: arranque, identidad visual.
- **Seam secundario: las pruebas de componente con Testing Library que ya existen**, como las de existencias de inventario y vistas de mesas. Sirven como prior art si una sección extraída necesita una prueba de componente propia. Esas pruebas se escriben solo si hay un comportamiento que el e2e no cubre.
- **Las aserciones de las pruebas existentes no se modifican.** Si un refactor obliga a cambiar una aserción, eso indica que cambió el comportamiento y hay que revisarlo, no corregir la prueba.
- **Validación por cambio:** typecheck, pruebas unitarias, pruebas e2e de la pantalla afectada y React Doctor antes y después.

## Out of Scope

- Funcionalidades nuevas, cambios de UX, de textos o de diseño visual.
- Cambios en almacenamiento local, sincronización, esquema de Supabase o contratos del backend.
- Los avisos de accesibilidad `control-has-associated-label`: son falsos positivos, porque `FieldLabel` renderiza un `<label htmlFor>` nativo, y ya se desactivaron en `doctor.config.json`.
- Los avisos de rendimiento y bugs que no se tocan como efecto de la extracción (`async-await-in-loop`, `js-set-map-lookups`, `no-array-index-as-key` fuera de las secciones movidas).
- Introducir una librería de manejo de estado o de formularios.

## Further Notes

- Línea base al escribir este spec: React Doctor 72/100 con 30 avisos (Mantenibilidad 8, Rendimiento 18, Bugs 4).
- Al escribir este spec había cambios sin commitear en `Home`, `HomePanels`, `BusinessSetup`, `Inventory` y `Sales`. Antes de empezar cada pantalla hay que commitearlos o integrarlos, para que el diff del refactor quede limpio.
- Si una sección de Ventas resulta demasiado acoplada para extraerla sin cambiar comportamiento, documentar el acoplamiento como comentario en este archivo y pedir una decisión antes de rediseñar.

<!--
Acoplamiento en Ventas (rama refactor/sales-sections), resuelto con la opción 2:
useSales expone acciones con parámetros (createAccount({name, serviceMode}), createTable(name),
addItem({product, quantity, amount, lineServiceStatus}), markServiceMovement(item, movement, quantity),
moveItem(item, destinationId, quantity), pay(received), cancelEmptyAccount(reason), chooseTable,
continueFromReceipt, showTimeReviews, showRefundReviews, toggleParticipant) y devuelven éxito para que
cada sección limpie su formulario. Estado compartido que queda en el hook: selectedTableId (mapa de
mesas, creación de mesa, recibo) y linkedFrom (ref). Diferencias menores aceptadas:
- "Estado del producto" se inicializa según el cobro de la cuenta al cambiar de cuenta (antes solo al
  abrirla) y cambiar "Tipo de atención" ya no lo modifica.
- Producto elegido, cantidad, importe y cantidad de servicio se reinician al quedar sin cuenta
  seleccionada; cantidad e importe también al cambiar de cuenta.
- Sin cuenta seleccionada, paymentTiming cae a "Mostrador" en vez del tipo elegido en el formulario.
-->
