# 02: Definir la identidad visual e integrar Tailwind CSS y shadcn/ui

**What to build:** Disponer de una base visual coherente para Nomos que incorpore los colores, estructura, tipografía y estilo de las tres referencias aprobadas, demostrada en una pantalla móvil de muestra.

**Blocked by:** [01: Preparar la aplicación y sus verificaciones](01-preparar-la-aplicacion-y-sus-verificaciones.md).

**Status:** resolved

**Responsable:** implementation/mvp-02. Base verificada: c73f5cf, igual a implementation/mvp.

**Seams confirmados:** controles públicos accesibles de la muestra e inspección visual/capturas responsive.

**Etapa:** 1. Preparación y viabilidad técnica.

## Criterios de aceptación

- [x] Integrar Tailwind CSS y shadcn/ui y retirar los estilos de demostración que compitan con la identidad aprobada.
- [x] Tomar de la referencia 1 la organización de punto de venta, categorías reconocibles y relación clara entre productos, cuentas y acciones.
- [x] Tomar de la referencia 2 la retícula ordenada, tipografía con presencia, divisiones finas y contraste entre carbón y marfil.
- [x] Tomar de la referencia 3 la jerarquía de paneles, superficies redondeadas y acentos claros de selección y acción principal.
- [x] Definir una paleta coherente de carbón, grafito y marfil, con apoyos pastel menta, lavanda y rosa; la identidad incluye colores, composición y estilo de componentes.
- [x] El acento es configurable y se aplica consistentemente a botones principales, selección y foco. Demostrar el cambio de acento en la muestra; su configuración persistente por negocio se incorpora en el ticket 07.
- [x] Mantener contraste legible con el acento elegido y distinguir error, advertencia y éxito sin depender solo del color.
- [x] Usar tipografía sans serif legible, importes destacados, iconos coherentes y estados de foco, selección, carga, error y bloqueo.
- [x] Demostrar formularios, diálogos, avisos y controles táctiles cómodos en celular, con adaptación a tablet y escritorio; no copiar la densidad de escritorio al celular.
- [x] La muestra representa la identidad completa de las tres imágenes. Las imágenes inspiran el diseño, sin añadir pagos, reservas u otras funciones fuera del MVP.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Navegación, chat y controles](../../mvp/issues/11-navegacion-chat-y-controles.md).

## Referencias visuales aprobadas

- [Referencia 1 — Punto de venta](../references/01-punto-de-venta.png).
- [Referencia 2 — Identidad editorial](../references/02-identidad-editorial.png).
- [Referencia 3 — Paneles y acento](../references/03-paneles-y-acento.png).

Las tres referencias cubren colores, estructura, composición, tipografía y estilo de componentes. El acento es configurable por negocio. Consultar también la [dirección visual compartida](../README.md#identidad-visual-aprobada).

## Answer

Identidad visual completa en la muestra pública de Nomos: composición carbón/marfil/grafito, tipografía Manrope local, retícula y divisores editoriales, paneles redondeados y apoyos menta/lavanda/rosa. Tailwind CSS v4 y componentes del registro oficial `@shadcn` integrados. Tres presets cambian en memoria acciones, selección y foco con contraste legible.

Categorías y selección, formulario con validación/confirmación, diálogo accesible y estados normal/carga/error/bloqueo son verificables desde la interfaz. Datos sintéticos explícitos, sin operaciones ni promesas de guardado o sincronización. La persistencia del acento continúa en ticket 07.

[Configuración, versiones, ciclos rojo → verde, comandos, resultados, contraste y capturas](../evidence/02/README.md). `PLAYWRIGHT_PORT=4182 pnpm check`: lint sin errores, tipos, 2 pruebas de integración, compilación y 8 casos de navegador correctos. Inspeccionados visualmente 320/390/820/1440 px y diálogo con foco; controles táctiles comprobados. La evidencia física se mantiene en ticket 06. El mapa de planificación original permanece intacto.
