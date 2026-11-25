# 32: Completar el piloto supervisado

**What to build:** Completar tres turnos consecutivos satisfactorios y obtener aceptación técnica y del negocio antes del uso operativo.

**Blocked by:** [31: Superar la validación técnica completa](31-superar-la-validacion-tecnica-completa.md).

**Status:** ready-for-agent

**Etapa:** 7. Piloto supervisado.

## Criterios de aceptación

- [ ] Realizar tres turnos completos consecutivos con apertura, atención, cobro, gastos y cierre según módulos habilitados y las modalidades configuradas.
- [ ] Incluir escenarios controlados de aislamiento, conflictos, reconexión en ambos órdenes, permisos, archivos pendientes y recuperación; no dejarlos al azar.
- [ ] El equipo opera, sincroniza y resuelve pendientes desde la interfaz sin intervención técnica ni edición directa de datos.
- [ ] Conservar datos reales iniciales vacíos y demostraciones sintéticas separadas; registrar equipos, configuración, versiones, resultados y evidencia de cada turno.
- [ ] Una pérdida de guardado, duplicación del mismo efecto, acción sin permiso, importe erróneo o imposibilidad de flujo obligatorio bloquea salida.
- [ ] Ante defecto bloqueante, corregir, repetir las pruebas afectadas y reiniciar el conteo de tres turnos satisfactorios.
- [ ] Defectos menores solo quedan pendientes con aceptación explícita técnica y del negocio; obtener ambas aprobaciones finales.
- [ ] Medir y aceptar costos y topes de cada capacidad de IA activada; las fallidas permanecen desactivadas y usar datos reales anonimizados solo para recalibrar sus muestras.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Evaluación y límites de IA](../../mvp/issues/08-evaluacion-y-limites-ia.md).
- [Validación y piloto](../../mvp/issues/09-validacion-y-salida-del-piloto.md).
- [Secuencia de implementación](../../mvp/issues/13-secuencia-de-implementacion.md).
