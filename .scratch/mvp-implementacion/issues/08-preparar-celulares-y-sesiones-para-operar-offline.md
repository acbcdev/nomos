# 08: Preparar celulares y sesiones para operar offline

**What to build:** Autorizar con conexión los celulares que operarán en un turno y permitir que varias personas usen uno conservando sus permisos, identidad y operaciones pendientes.

**Blocked by:** [07: Configurar negocio, equipo y catálogo](07-configurar-negocio-equipo-y-catalogo.md).

**Status:** resolved

**Etapa:** 2. Venta completa por controles.

## Criterios de aceptación

- [x] Preparar el turno con conexión y entregar a cada celular autorizado cuentas abiertas y la configuración vigente; sin preparación queda en consulta.
- [x] Cada persona entra con su sesión mediante PIN local y sus operaciones registran persona y celular; cambiar o cerrar sesión no borra ni bloquea lo pendiente del dispositivo.
- [x] Separar los permisos de autorizar o renovar, revocar o declarar perdido y revisar operaciones, sin deducirlos de vender, cobrar o configurar módulos.
- [x] La autorización dura el turno más margen con tope duro configurables. Partir de las referencias acordadas de 12 h y 72 h y documentar los valores elegidos.
- [x] Al vencer solo permite consulta y envío de pendientes; renovar exige conexión y permiso y no reasigna cuentas ni cupos.
- [x] Verificar el alcance de autorización por negocio, persona, dispositivo, acciones y recursos y respetar los permisos recibidos durante el aislamiento.
- [x] La configuración de cupos reales aparece al incorporar productos controlados; esta preparación no exige Inventario.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Colaboración y cupos offline](../../mvp/issues/05-autoridad-y-cupos-offline.md).
- [Vigencia, permisos y recuperación](../../mvp/issues/06-vigencia-permisos-y-recuperacion.md).

## Comments

### Estado al 25 de noviembre de 2026

La base de configuración quedó lista para dispositivos. `/turno` autoriza el celular en línea, guarda permisos y configuración en IndexedDB, permite sesiones locales con PIN, conserva persona y celular en cada operación pendiente y bloquea nuevos registros vencidos. La sincronización reenvía esos identificadores; el servidor confirma que la persona estaba autorizada para operar en ese celular. Los permisos de autorizar, revocar y revisar son distintos. Los valores iniciales se fijan en 12 horas de margen y 72 horas de tope duro, editables dentro de los límites documentados por el servidor.

Cada sincronización completa descarga y guarda la revisión vigente de configuración, permisos y catálogo antes de confirmarla. Esto deja desactivar módulos cuando todos los celulares autorizados ya sincronizaron; una modificación posterior vuelve a requerir esa confirmación. Las operaciones locales continúan usando los permisos de su última copia hasta sincronizar; después de que llega la nueva revisión, el servidor acepta reintentos exactos de operaciones ya recibidas, pero rechaza nuevas operaciones con permisos retirados.

En esa fecha, la entrega de cuentas abiertas aún dependía del modelo de cuentas del ticket 09; el criterio se resuelve con la evidencia posterior. La cola «Por revisar» y la decisión humana sobre operaciones de celulares revocados o perdidos corresponden al ticket 12, ya resuelto.

Al sincronizar, el servidor comprueba que la hora declarada por el celular cae entre la preparación y el vencimiento; deja enviar pendientes después del vencimiento y permite que cualquiera de las personas autorizadas en el celular sincronice y reintente. Una PWA no puede probar con confianza el reloj durante el aislamiento: la interfaz bloquea nuevas operaciones al vencer y el servidor descarta horas declaradas fuera de la ventana, pero alguien que altere el almacenamiento local puede falsificarla. Esa hora tampoco sirve como orden global; el ticket 12 debe ofrecer revisión humana para operaciones con hora dudosa. La verificación física y de almacenamiento seguro sigue pendiente del ticket 31.

La validación autorizada usa Chromium con el stack Supabase local. No sustituye la comprobación en Android/iPhone físicos ni una evaluación de la seguridad de PIN en un navegador.

### Resolución — 26 de noviembre de 2026

`prepare_business_device` guarda el snapshot de configuración, permisos por persona, caja abierta, catálogo, mesas y cuentas abiertas con sus líneas. `Sales` usa ese snapshot offline. Las pruebas backend verifican el alcance por negocio, actor, celular, permiso, vigencia y recursos; una operación nueva respeta los permisos de la última revisión sincronizada, mientras un reintento idéntico sigue siendo idempotente después de retirar un permiso.

- `pnpm check`: lint y typecheck pasaron; 25 pruebas unitarias pasaron; build pasó; 65 pruebas E2E pasaron y 13 se omitieron por la matriz configurada.
- `pnpm test:backend`: 19 pruebas pasaron, incluidas snapshot de cuentas abiertas y caja, alcance entre negocios, permisos locales antes y después de sincronizar cambios y rechazo de actor/celular no autorizados.
- La validación de navegador usó Chromium, Chromium móvil y WebKit móvil. Por la sustitución aceptada, esto no se declara prueba en Android/iPhone físicos ni evaluación de almacenamiento seguro.
