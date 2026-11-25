# 01: Preparar la aplicación y sus verificaciones

**What to build:** Dejar una base de Nomos ejecutable y verificable a partir de la plantilla existente, antes de integrar interfaz, persistencia o backend.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

**Etapa:** 1. Preparación y viabilidad técnica.

## Criterios de aceptación

- [ ] Reutilizar la inicialización existente de React, TypeScript y Vite, retirar la demostración y mostrar una pantalla mínima de Nomos.
- [ ] Usar pnpm y dejar documentados los comandos de instalación, desarrollo, compilación y lint, con comprobación de tipos.
- [ ] Preparar herramientas para pruebas de reglas, integración y navegador; comprobar que pueden ejecutar un caso mínimo sin inventar funcionalidades del negocio.
- [ ] Una instalación limpia permite iniciar y compilar la aplicación; registrar los comandos y resultados reproducibles.
- [ ] No añadir arquitectura de plugins, módulos genéricos ni abstracciones preventivas.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Secuencia de implementación](../../mvp/issues/13-secuencia-de-implementacion.md).
