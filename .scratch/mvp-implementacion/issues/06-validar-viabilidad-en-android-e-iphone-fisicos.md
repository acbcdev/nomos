# 06: Validar viabilidad en Android e iPhone físicos

**What to build:** Determinar con evidencia física si la base técnica permite continuar la construcción del MVP sin perder ni duplicar operaciones confirmadas como guardadas.

**Blocked by:** [05: Construir el recorrido mínimo de sincronización](05-construir-el-recorrido-minimo-de-sincronizacion.md).

**Status:** ready-for-agent

**Etapa:** 1. Preparación y viabilidad técnica.

## Criterios de aceptación

- [ ] Ejecutar la prueba mínima en al menos un Android y un iPhone físicos; registrar modelo, sistema, versión de aplicación y modo de uso.
- [ ] Comprobar aislamiento, persistencia, cierre, reinicio, actualización con pendientes, permisos, cupos sintéticos y archivos representativos.
- [ ] Interrumpir sincronización y carga de archivos, perder respuestas y reconectar en ambos órdenes, conservando los hechos ya guardados.
- [ ] Demostrar los límites ante pérdida física o borrado de la única copia: no prometer recuperación de operaciones nunca transmitidas.
- [ ] Registrar configuración, pasos, esperado, observado y evidencia física separada de resultados automatizados.
- [ ] No avanzar con pérdida de guardados, duplicación del mismo efecto o acciones sin permiso. Revisar la pieza técnica que falle y repetir la evidencia afectada.
- [ ] Superar esta prueba permite seguir construyendo; la aprobación del stack para el piloto depende todavía de la validación completa del ticket 31.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Validación y piloto](../../mvp/issues/09-validacion-y-salida-del-piloto.md).
- [Secuencia de implementación](../../mvp/issues/13-secuencia-de-implementacion.md).
