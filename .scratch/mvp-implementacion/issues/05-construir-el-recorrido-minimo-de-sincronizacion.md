# 05: Construir el recorrido mínimo de sincronización

**What to build:** Registrar operaciones sintéticas sin conexión desde la interfaz y enviarlas por iniciativa de la persona, conservando permisos, cupos de prueba y archivos pendientes ante interrupciones.

**Blocked by:** [02: Definir la identidad visual e integrar Tailwind CSS y shadcn/ui](02-definir-la-identidad-visual-e-integrar-tailwind-css-y-shadcn-ui.md); [03: Preparar persistencia local y funcionamiento PWA](03-preparar-persistencia-local-y-funcionamiento-pwa.md); [04: Preparar backend, identidad y aislamiento](04-preparar-backend-identidad-y-aislamiento.md).

**Status:** ready-for-agent

**Etapa:** 1. Preparación y viabilidad técnica.

## Criterios de aceptación

- [ ] Preparar dos celulares con autorización, configuración y cupos sintéticos; un equipo sin preparación queda en consulta y cada equipo usa solo su cupo.
- [ ] Sincronizar requiere acción explícita de la persona; recuperar internet no inicia el envío.
- [ ] Usar identificadores idempotentes para conservar un único efecto al reintentar, incluso perdiendo la respuesta después de que el servidor haya guardado.
- [ ] La interfaz distingue enviado, pendiente y falló; conserva lo recibido y permite reintentar lo pendiente sin sustituir todos los datos.
- [ ] Conservar un archivo local pendiente, interrumpir su carga y reintentar sin anunciar disponibilidad en la nube antes de completarla ni repetir la operación vinculada.
- [ ] Ejercitar permisos y vencimiento, fallos antes y después de guardar, enviar y recibir, y reconexión en ambos órdenes.
- [ ] El recorrido es una prueba mínima con datos sintéticos, no una implementación prematura de todos los flujos del negocio.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Colaboración y cupos offline](../../mvp/issues/05-autoridad-y-cupos-offline.md).
- [Vigencia, permisos y recuperación](../../mvp/issues/06-vigencia-permisos-y-recuperacion.md).
- [Validación y piloto](../../mvp/issues/09-validacion-y-salida-del-piloto.md).
- [Secuencia de implementación](../../mvp/issues/13-secuencia-de-implementacion.md).
