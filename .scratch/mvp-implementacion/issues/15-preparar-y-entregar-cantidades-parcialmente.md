# 15: Preparar y entregar cantidades parcialmente

**What to build:** Preparar y entregar productos por cantidad según la modalidad configurada, con pendientes visibles en cuentas de mesa y ventas sin mesa.

**Blocked by:** [12: Revocar celulares y resolver «Por revisar»](12-revocar-celulares-y-resolver-por-revisar.md); [13: Aplicar cambios sensibles y revisar horas dudosas](13-aplicar-cambios-sensibles-y-revisar-horas-dudosas.md).

**Status:** ready-for-agent

**Etapa:** 3. Atención compartida.

## Criterios de aceptación

- [ ] Configurar seguimiento y registro habitual por tipo de atención; no imponer una secuencia universal.
- [ ] Con seguimiento, mostrar preparación agrupada por cuenta y mesa cuando exista; quien prepara marca cantidades listas y atención marca las entregadas con sus permisos.
- [ ] Distinguir cantidades pendientes, listas y entregadas y admitir entregas parciales sin darlas todas por terminadas.
- [ ] Sin seguimiento no exigir cola ni marca de listo; lo registrado ya entregado no vuelve a preparación.
- [ ] Registrar cada preparación y entrega con identificador único por movimiento y mostrar pendiente de comunicar durante el aislamiento.
- [ ] Reintentar o transmitir de nuevo no repite cantidades; dejar conservados los excesos concurrentes para el comparador del ticket 16.
- [ ] Sin comunicación entre celulares no prometer que cocina recibe cambios ajenos: la coordinación puede ser por voz o papel.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Turno y flujos manuales](../../mvp/issues/02-turno-y-flujos-manuales.md).
- [Colaboración y cupos offline](../../mvp/issues/05-autoridad-y-cupos-offline.md).
- [Navegación, chat y controles](../../mvp/issues/11-navegacion-chat-y-controles.md).
