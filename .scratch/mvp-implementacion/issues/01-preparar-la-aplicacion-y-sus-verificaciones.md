# 01: Preparar la aplicación y sus verificaciones

**What to build:** Dejar una base de Nomos ejecutable y verificable a partir de la plantilla existente, antes de integrar interfaz, persistencia o backend.

**Blocked by:** None (can start immediately).

**Status:** done

**Responsable:** implementation/mvp-01. Base verificada: e9ed6fd, igual a implementation/mvp.

**Etapa:** 1. Preparación y viabilidad técnica.

## Criterios de aceptación

- [x] Reutilizar la inicialización existente de React, TypeScript y Vite, retirar la demostración y mostrar una pantalla mínima de Nomos.
- [x] Usar pnpm y dejar documentados los comandos de instalación, desarrollo, compilación y lint, con comprobación de tipos.
- [x] Preparar herramientas para pruebas de reglas, integración y navegador; comprobar que pueden ejecutar un caso mínimo sin inventar funcionalidades del negocio.
- [x] Una instalación limpia permite iniciar y compilar la aplicación; registrar los comandos y resultados reproducibles.
- [x] No añadir arquitectura de plugins, módulos genéricos ni abstracciones preventivas.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Secuencia de implementación](../../mvp/issues/13-secuencia-de-implementacion.md).

## Resolución

Pantalla mínima de Nomos en español, demostración retirada y herramientas de verificación listas. Se reutilizan React, TypeScript y Vite existentes; TypeScript estricto también comprueba configuración y pruebas. `pnpm check` ejecuta lint, tipos, integración, compilación y navegador.

[Comandos, versiones, ciclos rojo → verde, instalación limpia, resultados y capturas](../evidence/01/README.md). Verificación completa satisfactoria el 2026-11-25. El navegador se verificó con Chromium de escritorio y emulación de celular; la evidencia física pertenece al ticket 06. El mapa de planificación original permanece intacto.
