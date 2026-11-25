# 03: Preparar persistencia local y funcionamiento PWA

**What to build:** Guardar un registro sintético en el celular y recuperarlo al abrir sin conexión, cerrar la aplicación o reiniciar, con una confirmación de guardado que corresponda a persistencia real.

**Blocked by:** [01: Preparar la aplicación y sus verificaciones](01-preparar-la-aplicacion-y-sus-verificaciones.md).

**Status:** resolved

**Etapa:** 1. Preparación y viabilidad técnica.

## Criterios de aceptación

- [x] Integrar IndexedDB con Dexie y la propuesta PWA con Workbox para la prueba de viabilidad; registrar las elecciones técnicas como candidatas hasta superar sus puertas.
- [x] El registro y su operación pendiente se conservan de forma transaccional: no queda el dato sin el pendiente necesario para transmitirlo.
- [x] Abrir con los recursos previamente preparados sin conexión y consultar el registro guardado.
- [x] Cerrar, reiniciar y actualizar la aplicación conserva registros y operaciones pendientes; verificar la actualización con pendientes.
- [x] Un fallo de almacenamiento no muestra guardado exitoso; la interfaz permite entender qué no quedó guardado.
- [x] Conservar evidencia automatizada de persistencia y una guía reproducible de comprobación física para el ticket 06.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Validación y piloto](../../mvp/issues/09-validacion-y-salida-del-piloto.md).
- [Secuencia de implementación](../../mvp/issues/13-secuencia-de-implementacion.md).

## Answer

Implementado en `/viabilidad/local`, con la identidad y componentes de 02. `src/local/storage.ts` publica `createLocalStore(name?)`, `save({id, operationId, label})`, `read()` y `close()`: guarda registro y pendiente en una transacción Dexie y rechaza si falla cualquiera de las escrituras. La interfaz solo confirma después del commit y conserva el texto al fallar. Workbox prepara el shell y la actualización se activa mediante una acción de la persona.

Evidencia: [recorridos, API, versiones, rojo → verde y límites](../evidence/03/README.md). Tras integrar 02, el check completo pasó con cuatro pruebas Vitest y trece de navegador; la ejecución móvil duplicada de actualización se omite explícitamente. Se verificaron offline, cierre/reapertura de pestaña, reinicio real del proceso Chromium con perfil persistente, segunda compilación/actualización con registros y pendientes, y fallo de la segunda escritura IndexedDB con rollback y reintento. Una revisión visual encontró un indicador offline incorrecto al reabrir; su regresión roja y cuatro comprobaciones focalizadas verdes quedan conservadas.

Dexie y PWA/Workbox continúan como candidatos. [Guía física para 06](../evidence/03/physical-check.md) preparada, NO ejecutada: no acredita Android, iPhone, reinicio del SO ni instalación física. Requiere un origen HTTPS confiado por los teléfonos; localhost del ordenador no lo sustituye. El mapa original permanece sin cambios. No se añadió backend, autorización ni sincronización (05).
