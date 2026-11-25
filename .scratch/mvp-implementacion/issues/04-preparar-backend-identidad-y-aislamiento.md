# 04: Preparar backend, identidad y aislamiento

**What to build:** Disponer de un backend mínimo verificable donde una persona autenticada registra y consulta datos y archivos privados de su negocio, sin acceder a los de otro.

**Blocked by:** [01: Preparar la aplicación y sus verificaciones](01-preparar-la-aplicacion-y-sus-verificaciones.md).

**Status:** in-progress

**Claim:** `implementation/mvp-04` sobre `c73f5cf`; worktree `/private/tmp/nomos-mvp-04`.

**Etapa:** 1. Preparación y viabilidad técnica.

## Criterios de aceptación

- [ ] Preparar Supabase como candidato del stack para datos, identidad, archivos privados y operaciones de servidor, con migraciones reproducibles y configuración de entorno documentada.
- [ ] Definir contratos de validación con Zod en el recorrido mínimo, sin diseñar anticipadamente todo el esquema del MVP.
- [ ] Demostrar autenticación y permisos en el servidor, no solo mediante visibilidad de controles.
- [ ] Dos negocios sintéticos conservan aislamiento de registros, archivos y acciones; verificar también intentos directos con identificadores del otro negocio.
- [ ] Una operación de prueba puede guardarse y consultarse, y un archivo privado requiere autorización para cargarse o consultarse.
- [ ] Los secretos de servidor no llegan al cliente ni al repositorio; conservar evidencia reproducible del recorrido y sus denegaciones.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Módulos y dependencias](../../mvp/issues/01-modulos-y-dependencias.md).
- [Validación y piloto](../../mvp/issues/09-validacion-y-salida-del-piloto.md).
- [Secuencia de implementación](../../mvp/issues/13-secuencia-de-implementacion.md).
