# 08: Preparar celulares y sesiones para operar offline

**What to build:** Autorizar con conexión los celulares que operarán en un turno y permitir que varias personas usen uno conservando sus permisos, identidad y operaciones pendientes.

**Blocked by:** [07: Configurar negocio, equipo y catálogo](07-configurar-negocio-equipo-y-catalogo.md).

**Status:** claimed

**Etapa:** 2. Venta completa por controles.

## Criterios de aceptación

- [ ] Preparar el turno con conexión y entregar a cada celular autorizado cuentas abiertas y la configuración vigente; sin preparación queda en consulta.
- [ ] Preparar el turno con conexión y entregar a cada celular autorizado cuentas abiertas y la configuración vigente; sin preparación queda en consulta.
- [x] Cada persona entra con su sesión mediante PIN local y sus operaciones registran persona y celular; cambiar o cerrar sesión no borra ni bloquea lo pendiente del dispositivo.
- [x] Separar los permisos de autorizar o renovar, revocar o declarar perdido y revisar operaciones, sin deducirlos de vender, cobrar o configurar módulos.
- [x] La autorización dura el turno más margen con tope duro configurables. Partir de las referencias acordadas de 12 h y 72 h y documentar los valores elegidos.
- [x] Al vencer solo permite consulta y envío de pendientes; renovar exige conexión y permiso y no reasigna cuentas ni cupos.
- [ ] Verificar el alcance de autorización por negocio, persona, dispositivo, acciones y recursos y respetar los permisos recibidos durante el aislamiento.
- [x] La configuración de cupos reales aparece al incorporar productos controlados; esta preparación no exige Inventario.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Colaboración y cupos offline](../../mvp/issues/05-autoridad-y-cupos-offline.md).
- [Vigencia, permisos y recuperación](../../mvp/issues/06-vigencia-permisos-y-recuperacion.md).

## Comments

### Implementación conectada pendiente de cuentas de venta — 25 de noviembre de 2026

La base de configuración quedó lista para dispositivos. `/turno` autoriza el celular en línea, guarda permisos y configuración en IndexedDB, permite sesiones locales con PIN, conserva persona y celular en cada operación pendiente y bloquea nuevos registros vencidos. La sincronización reenvía esos identificadores; el servidor confirma que la persona estaba autorizada para operar en ese celular. Los permisos de autorizar, revocar y revisar son distintos. Los valores iniciales se fijan en 12 horas de margen y 72 horas de tope duro, editables dentro de los límites documentados por el servidor.

Cada sincronización completa descarga y guarda la revisión vigente de configuración, permisos y catálogo antes de confirmarla. Esto deja desactivar módulos cuando todos los celulares autorizados ya sincronizaron; una modificación posterior vuelve a requerir esa confirmación. Las operaciones locales continúan usando los permisos de su última copia hasta sincronizar; después de que llega la nueva revisión, el servidor acepta reintentos exactos de operaciones ya recibidas, pero rechaza nuevas operaciones con permisos retirados.

El alcance de autorización ya limita negocio, persona, celular y permiso de Pedidos. La entrega de cuentas abiertas y recursos configurados aún depende del modelo de cuentas del ticket 09; la cola «Por revisar» y la decisión humana sobre operaciones de celulares revocados o perdidos dependen del ticket 12. Estos criterios permanecen abiertos para completar el recorrido, no se simulan como resueltos aquí.

Al sincronizar, el servidor comprueba que la hora declarada por el celular cae entre la preparación y el vencimiento; deja enviar pendientes después del vencimiento y permite que cualquiera de las personas autorizadas en el celular sincronice y reintente. Una PWA no puede probar con confianza el reloj durante el aislamiento: la interfaz bloquea nuevas operaciones al vencer y el servidor descarta horas declaradas fuera de la ventana, pero alguien que altere el almacenamiento local puede falsificarla. Esa hora tampoco sirve como orden global; el ticket 12 debe ofrecer revisión humana para operaciones con hora dudosa. La verificación física y de almacenamiento seguro sigue pendiente del ticket 31.

La validación autorizada usa Chromium con el stack Supabase local. No sustituye la comprobación en Android/iPhone físicos ni una evaluación de la seguridad de PIN en un navegador.
