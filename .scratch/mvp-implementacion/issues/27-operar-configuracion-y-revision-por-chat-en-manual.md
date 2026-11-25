# 27: Operar configuración y revisión por chat en Manual

**What to build:** Solicitar por chat las acciones ya acordadas de configuración, celulares y revisión con contenido y efecto claros antes de aprobarlas.

**Blocked by:** [26: Operar Inventario, Gastos y Notas por chat en Manual](26-operar-inventario-gastos-y-notas-por-chat-en-manual.md).

**Status:** ready-for-agent

**Etapa:** 5. Capacidades de IA.

## Criterios de aceptación

- [ ] Cubrir las opciones existentes de negocio, módulos, catálogo y precios, permisos y celulares, además de revisión de operaciones y diferencias de cuentas.
- [ ] Exigir los permisos específicos de configurar, autorizar, revocar, declarar perdido y revisar; resolver no concede permiso de reembolso o inventario.
- [ ] Mostrar cambios, destinatarios y efectos exactos en Manual, incluidos motivos y pendientes relevantes; no adivinar decisiones de revisión.
- [ ] Conservar espera por celulares, condiciones de desactivación, vigencia, exclusiones y límites de cierre como en la interfaz propia.
- [ ] Comprobar equivalencia completa entre acciones habilitadas por controles y chat y repetir la evaluación de toda la cobertura Manual.
- [ ] Las escrituras siguen naciendo de peticiones explícitas; una invariante violada desactiva la capacidad y su reactivación requiere decisión humana.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Módulos y dependencias](../../mvp/issues/01-modulos-y-dependencias.md).
- [Colaboración y cupos offline](../../mvp/issues/05-autoridad-y-cupos-offline.md).
- [Vigencia, permisos y recuperación](../../mvp/issues/06-vigencia-permisos-y-recuperacion.md).
- [Evaluación y límites de IA](../../mvp/issues/08-evaluacion-y-limites-ia.md).
- [Navegación, chat y controles](../../mvp/issues/11-navegacion-chat-y-controles.md).
