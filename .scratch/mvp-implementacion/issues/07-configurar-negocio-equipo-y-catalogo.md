# 07: Configurar negocio, equipo y catálogo

**What to build:** Configurar un negocio y su equipo desde la interfaz, elegir sus módulos y reglas iniciales y preparar un catálogo con precios visibles para empezar a vender.

**Blocked by:** [06: Validar viabilidad en Android e iPhone físicos](06-validar-viabilidad-en-android-e-iphone-fisicos.md).

**Status:** resolved

**Etapa:** 2. Venta completa por controles.

## Criterios de aceptación

- [x] Configurar Pedidos, Mesas, Inventario, Gastos y Notas con sus permisos separados; Mesas requiere Pedidos y los demás mantienen las independencias acordadas.
- [x] Gestionar las personas y permisos necesarios para los flujos del MVP; habilitar un módulo no concede automáticamente permisos de operación.
- [x] Elegir moneda operativa, formato regional, zona horaria y comienzo del día operativo; interfaz inicial en español y precios finales sin desglose de impuestos.
- [x] Dinero se representa y calcula exactamente en unidades menores según la precisión de la moneda; una entrada con decimales de más requiere corrección y los cálculos aplican el redondeo acordado.
- [x] Conectar `first_amount_at` a la primera operación monetaria real y verificar que cambios de formato o precios no recalculen operaciones anteriores. El primer cobro lo fija; las operaciones conservan importes menores, fecha y configuración histórica.
- [x] Crear productos y consultar sus precios de venta antes de añadirlos; distinguir venta por cantidad de venta por importe sin exigir existencias.
- [x] Guardar y recuperar el acento configurado por negocio y aplicarlo con la identidad del ticket 02.
- [x] Extender la navegación a las operaciones e historial de cada módulo según configuración y permisos; los enlaces muestran solo módulos habilitados y permisos concedidos.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Módulos y dependencias](../../mvp/issues/01-modulos-y-dependencias.md).
- [Configuración internacional](../../mvp/issues/07-configuracion-internacional.md).
- [Navegación, chat y controles](../../mvp/issues/11-navegacion-chat-y-controles.md).

## Comments

### Estado al 25 de noviembre de 2026

La configuración activa módulos y muestra permisos por separado. Desactivar queda bloqueado hasta que los dispositivos autorizados confirmen la revisión de configuración después de sincronizar, o se revoquen con confirmación o declaren perdidos. El ticket 08 incorpora el registro de dispositivos y esa confirmación; la operación se acredita en el recorrido de venta y queda conectada a la sincronización manual.

La moneda queda protegida por `first_amount_at`; el ticket 09 establecerá ese campo al guardar la primera operación monetaria. En esta etapa, la suite backend fijó el campo con un fixture administrativo y comprobó que un cambio posterior de moneda se rechaza. Los precios se almacenan como cadenas de enteros menores validadas en PostgreSQL para que PostgREST no los convierta a `number` y pierda precisión.

En esa fecha quedaban pendientes el bloqueo conectado a la primera venta real y la navegación/historial. La evidencia posterior registrada abajo reemplaza este estado.

## Answer

La pantalla `/configuracion` persiste el perfil del negocio, los módulos, la zona y el corte operativo; administra miembros existentes por correo y asigna permisos explícitos; guarda productos con precio y modo de venta. El acento se aplica a la identidad aprobada. Los formatos regionales están limitados a español de Colombia, México y España e inglés de Estados Unidos; el selector de moneda usa los códigos admitidos por `Intl` y deriva de ahí la precisión.

La navegación compartida enlaza Pedidos, Mesas, Inventario, Gastos, Notas y Configuración según módulos habilitados y permisos de la persona. Mesas abre su sección dentro de Ventas; cada vista conserva su historial. Quien solo gestiona equipo llega a Configuración, mientras una persona que solo opera Pedidos no recibe enlaces de administración. Las vistas operativas siguen aplicando su propia autorización.

### Verificación

- `PLAYWRIGHT_PORT=4184 pnpm check`: lint, typecheck, 11 pruebas unitarias, build y E2E; 27 pasaron y 3 variantes se omitieron por matriz de proyectos.
- `pnpm backend:reset && pnpm test:backend`: 9 pruebas backend pasaron, incluidas dependencia Mesas/Pedidos, asignación explícita, denegación al desactivar antes de poder verificar dispositivos, conservación exacta de `9007199254740993` unidades menores y rechazo de cambio de moneda bloqueada.
- `pnpm exec playwright test e2e/business-setup.spec.ts --project=chromium`: recorrido de cuenta, configuración, acento, módulos, producto por importe y bloqueo de desactivación.
- `pnpm test`: 25 pruebas unitarias pasaron, incluidas reglas de visibilidad por módulo y permiso.
- `pnpm exec playwright test e2e/business-setup.spec.ts --project=chromium --workers=1`: configuración, visibilidad al habilitar y deshabilitar Gastos, y recorrido operativo; pasó.
- `pnpm test:backend`: 19 pruebas backend pasaron; incluye la primera venta monetaria, fijación de `first_amount_at`, rechazo de cambio de moneda y conservación de la hora/configuración de operaciones pasadas.
- `pnpm check`: lint y typecheck pasaron; 25 pruebas unitarias pasaron; build pasó; 65 pruebas E2E pasaron y 13 se omitieron según la matriz configurada.
- Entorno: Node 24.16.0, pnpm 12.16.1, Vite 8.3.8, Supabase CLI 3.4.0 y Playwright 1.65.1.
- Captura del flujo: [configuracion-catalogo.png](../evidence/07/configuracion-catalogo.png).

Persisten advertencias de lint anteriores en tres componentes shadcn/ui y el bundle de producción supera 500 kB; no fallaron las verificaciones.

### Resolución — 26 de noviembre de 2026

La primera venta real fija `first_amount_at`; las pruebas backend conservan el importe, la hora y la configuración de operaciones anteriores, y rechazan cambiar la moneda. La navegación compartida enlaza únicamente módulos habilitados y permisos concedidos. Mesas lleva a su sección y actualiza el indicador de navegación al cambiar el hash; el recorrido automatizado lo verifica.

La validación de interfaz usó simuladores Chromium, Chromium móvil y WebKit móvil conforme a la sustitución aceptada para los dispositivos físicos no disponibles. No se declara validación física.
