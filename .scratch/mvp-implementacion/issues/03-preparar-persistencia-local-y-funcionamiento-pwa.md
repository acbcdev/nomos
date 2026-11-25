# 03: Preparar persistencia local y funcionamiento PWA

**What to build:** Guardar un registro sintético en el celular y recuperarlo al abrir sin conexión, cerrar la aplicación o reiniciar, con una confirmación de guardado que corresponda a persistencia real.

**Blocked by:** [01: Preparar la aplicación y sus verificaciones](01-preparar-la-aplicacion-y-sus-verificaciones.md).

**Status:** ready-for-agent

**Etapa:** 1. Preparación y viabilidad técnica.

## Criterios de aceptación

- [ ] Integrar IndexedDB con Dexie y la propuesta PWA con Workbox para la prueba de viabilidad; registrar las elecciones técnicas como candidatas hasta superar sus puertas.
- [ ] El registro y su operación pendiente se conservan de forma transaccional: no queda el dato sin el pendiente necesario para transmitirlo.
- [ ] Abrir con los recursos previamente preparados sin conexión y consultar el registro guardado.
- [ ] Cerrar, reiniciar y actualizar la aplicación conserva registros y operaciones pendientes; verificar la actualización con pendientes.
- [ ] Un fallo de almacenamiento no muestra guardado exitoso; la interfaz permite entender qué no quedó guardado.
- [ ] Conservar evidencia automatizada de persistencia y una guía reproducible de comprobación física para el ticket 06.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Validación y piloto](../../mvp/issues/09-validacion-y-salida-del-piloto.md).
- [Secuencia de implementación](../../mvp/issues/13-secuencia-de-implementacion.md).
