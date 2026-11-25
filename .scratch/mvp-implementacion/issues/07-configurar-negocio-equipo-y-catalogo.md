# 07: Configurar negocio, equipo y catálogo

**What to build:** Configurar un negocio y su equipo desde la interfaz, elegir sus módulos y reglas iniciales y preparar un catálogo con precios visibles para empezar a vender.

**Blocked by:** [06: Validar viabilidad en Android e iPhone físicos](06-validar-viabilidad-en-android-e-iphone-fisicos.md).

**Status:** claimed

**Etapa:** 2. Venta completa por controles.

## Criterios de aceptación

- [x] Configurar Pedidos, Mesas, Inventario, Gastos y Notas con sus permisos separados; Mesas requiere Pedidos y los demás mantienen las independencias acordadas.
- [x] Gestionar las personas y permisos necesarios para los flujos del MVP; habilitar un módulo no concede automáticamente permisos de operación.
- [x] Elegir moneda operativa, formato regional, zona horaria y comienzo del día operativo; interfaz inicial en español y precios finales sin desglose de impuestos.
- [x] Dinero se representa y calcula exactamente en unidades menores según la precisión de la moneda; una entrada con decimales de más requiere corrección y los cálculos aplican el redondeo acordado.
- [ ] Conectar `first_amount_at` a la primera operación monetaria real y verificar que cambios de formato o precios no recalculen operaciones anteriores. El bloqueo de configuración ya existe; el flujo de venta llega en el ticket 09.
- [x] Crear productos y consultar sus precios de venta antes de añadirlos; distinguir venta por cantidad de venta por importe sin exigir existencias.
- [x] Guardar y recuperar el acento configurado por negocio y aplicarlo con la identidad del ticket 02.
- [ ] Extender la navegación a las operaciones e historial de cada módulo según configuración y permisos; las secciones de configuración ya se filtran por permisos. Los flujos operativos llegan en los tickets siguientes.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Módulos y dependencias](../../mvp/issues/01-modulos-y-dependencias.md).
- [Configuración internacional](../../mvp/issues/07-configuracion-internacional.md).
- [Navegación, chat y controles](../../mvp/issues/11-navegacion-chat-y-controles.md).

## Comments

### Reglas de desactivación y bloqueo de moneda — 25 de noviembre de 2026

La configuración activa módulos y muestra permisos por separado. Desactivar queda bloqueado hasta que los dispositivos autorizados confirmen la revisión de configuración después de sincronizar, o se revoquen con confirmación o declaren perdidos. El ticket 08 incorpora el registro de dispositivos y esa confirmación; la operación se acredita en el recorrido de venta y queda conectada a la sincronización manual.

La moneda queda protegida por `first_amount_at`; el ticket 09 establecerá ese campo al guardar la primera operación monetaria. En esta etapa, la suite backend fijó el campo con un fixture administrativo y comprobó que un cambio posterior de moneda se rechaza. Los precios se almacenan como cadenas de enteros menores validadas en PostgreSQL para que PostgREST no los convierta a `number` y pierda precisión.

El ticket permanece reclamado porque conectar el bloqueo con la primera venta real y completar la navegación/historial requiere las interfaces operativas de tickets posteriores. No se declara cerrada esa evidencia con fixtures ni enlaces a pantallas aún inexistentes.

## Answer

La pantalla `/configuracion` persiste el perfil del negocio, los módulos, la zona y el corte operativo; administra miembros existentes por correo y asigna permisos explícitos; guarda productos con precio y modo de venta. El acento se aplica a la identidad aprobada. Los formatos regionales están limitados a español de Colombia, México y España e inglés de Estados Unidos; el selector de moneda usa los códigos admitidos por `Intl` y deriva de ahí la precisión.

La navegación de las secciones implementadas solo muestra Negocio, Equipo y Catálogo a quien tenga el permiso correspondiente. El acceso sin esos permisos queda en consulta con una explicación. Las vistas operativas de cada módulo se construirán en sus tickets funcionales posteriores.

### Verificación

- `PLAYWRIGHT_PORT=4184 pnpm check`: lint, typecheck, 11 pruebas unitarias, build y E2E; 27 pasaron y 3 variantes se omitieron por matriz de proyectos.
- `pnpm backend:reset && pnpm test:backend`: 9 pruebas backend pasaron, incluidas dependencia Mesas/Pedidos, asignación explícita, denegación al desactivar antes de poder verificar dispositivos, conservación exacta de `9007199254740993` unidades menores y rechazo de cambio de moneda bloqueada.
- `pnpm exec playwright test e2e/business-setup.spec.ts --project=chromium`: recorrido de cuenta, configuración, acento, módulos, producto por importe y bloqueo de desactivación.
- Entorno: Node 24.16.0, pnpm 12.16.1, Vite 8.3.8, Supabase CLI 3.4.0 y Playwright 1.65.1.
- Captura del flujo: [configuracion-catalogo.png](../evidence/07/configuracion-catalogo.png).

Persisten advertencias de lint anteriores en tres componentes shadcn/ui y el bundle de producción supera 500 kB; no fallaron las verificaciones.
