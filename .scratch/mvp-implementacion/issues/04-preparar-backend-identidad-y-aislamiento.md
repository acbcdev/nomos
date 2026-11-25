# 04: Preparar backend, identidad y aislamiento

**What to build:** Disponer de un backend mínimo verificable donde una persona autenticada registra y consulta datos y archivos privados de su negocio, sin acceder a los de otro.

**Blocked by:** [01: Preparar la aplicación y sus verificaciones](01-preparar-la-aplicacion-y-sus-verificaciones.md).

**Status:** resolved

**Claim:** `implementation/mvp-04` sobre `c73f5cf`; worktree `/private/tmp/nomos-mvp-04`.

**Etapa:** 1. Preparación y viabilidad técnica.

## Criterios de aceptación

- [x] Preparar Supabase como candidato del stack para datos, identidad, archivos privados y operaciones de servidor, con migraciones reproducibles y configuración de entorno documentada.
- [x] Definir contratos de validación con Zod en el recorrido mínimo, sin diseñar anticipadamente todo el esquema del MVP.
- [x] Demostrar autenticación y permisos en el servidor, no solo mediante visibilidad de controles.
- [x] Dos negocios sintéticos conservan aislamiento de registros, archivos y acciones; verificar también intentos directos con identificadores del otro negocio.
- [x] Una operación de prueba puede guardarse y consultarse, y un archivo privado requiere autorización para cargarse o consultarse.
- [x] Los secretos de servidor no llegan al cliente ni al repositorio; conservar evidencia reproducible del recorrido y sus denegaciones.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Módulos y dependencias](../../mvp/issues/01-modulos-y-dependencias.md).
- [Validación y piloto](../../mvp/issues/09-validacion-y-salida-del-piloto.md).
- [Secuencia de implementación](../../mvp/issues/13-secuencia-de-implementacion.md).

## Answer

Backend candidato implementado y verificado con Supabase local real: Auth, Postgres/RLS, bucket privado y acciones SQL con migraciones reproducibles. El contrato Zod compartido valida la operación sintética y SQL vuelve a validar peticiones directas. Dos negocios y una tercera identidad de solo lectura demuestran aislamiento por ID, permisos, archivos privados y denegaciones sin sesión, sin usar service key para verificar autorización.

Evidencia: [recorrido, rojos, versiones y matriz completa](../evidence/04/README.md), [recreación desde migraciones](../evidence/04/reproduce.txt), [backend real: siete pruebas pasan](../evidence/04/backend-green.txt) y [regresión integrada](../evidence/04/check.txt): cuatro pruebas Vitest y trece de navegador pasan, con una repetición móvil de actualización omitida previamente por 03. Configuración, contratos y uso de entorno: [backend/README.md](../../../backend/README.md).

La rama incorpora la integración `ae6f16a` con 02 y 03; el mapa original no cambia. El runtime queda disponible en `127.0.0.1:55321`. No se adelantan sincronización, equipo completo ni validación física de los tickets siguientes.
