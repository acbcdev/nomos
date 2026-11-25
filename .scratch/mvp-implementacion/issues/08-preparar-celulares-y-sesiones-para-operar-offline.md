# 08: Preparar celulares y sesiones para operar offline

**What to build:** Autorizar con conexión los celulares que operarán en un turno y permitir que varias personas usen uno conservando sus permisos, identidad y operaciones pendientes.

**Blocked by:** [07: Configurar negocio, equipo y catálogo](07-configurar-negocio-equipo-y-catalogo.md).

**Status:** ready-for-agent

**Etapa:** 2. Venta completa por controles.

## Criterios de aceptación

- [ ] Preparar el turno con conexión y entregar a cada celular autorizado cuentas abiertas y la configuración vigente; sin preparación queda en consulta.
- [ ] Cada persona entra con su sesión mediante PIN local y sus operaciones registran persona y celular; cambiar o cerrar sesión no borra ni bloquea lo pendiente del dispositivo.
- [ ] Separar los permisos de autorizar o renovar, revocar o declarar perdido y revisar operaciones, sin deducirlos de vender, cobrar o configurar módulos.
- [ ] La autorización dura el turno más margen con tope duro configurables. Partir de las referencias acordadas de 12 h y 72 h y documentar los valores elegidos.
- [ ] Al vencer solo permite consulta y envío de pendientes; renovar exige conexión y permiso y no reasigna cuentas ni cupos.
- [ ] Verificar el alcance de autorización por negocio, persona, dispositivo, acciones y recursos y respetar los permisos recibidos durante el aislamiento.
- [ ] La configuración de cupos reales aparece al incorporar productos controlados; esta preparación no exige Inventario.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Colaboración y cupos offline](../../mvp/issues/05-autoridad-y-cupos-offline.md).
- [Vigencia, permisos y recuperación](../../mvp/issues/06-vigencia-permisos-y-recuperacion.md).
