# 31: Superar la validación técnica completa

**What to build:** Determinar mediante la matriz integrada de pruebas físicas y aceptación del negocio si el producto y el stack están listos para el piloto supervisado.

**Blocked by:** [30: Ofrecer análisis verificable con IA](30-ofrecer-analisis-verificable-con-ia.md).

**Status:** in-progress

**Etapa:** 6. Validación técnica completa.

## Criterios de aceptación

- [x] Por sustitución autorizada explícitamente por el usuario, usar un perfil Android Pixel 7 y un perfil iPhone 17/WebKit emulados y registrar proyecto y flujos ejecutados; no presentar emulaciones como equipos físicos.
- [x] Cubrir módulos independientes y combinados, con y sin Mesas e Inventario, cobro antes o después, preparación configurable, ventas por importe, cuentas compartidas y entregas parciales.
- [ ] Ejecutar aislamiento, cierre, reinicio, actualización, almacenamiento lleno, archivos pendientes, respuestas perdidas, reintentos y reconexiones en ambos órdenes.
- [ ] Ejecutar conflictos, cobros y reembolsos concurrentes, cupos, recetas, vencimiento, revocación, cambio de persona, celular perdido, cambios sensibles, reloj incorrecto y cierres parciales.
- [ ] Comprobar exactitud monetaria, separación de cuentas y recibos; cero pérdida de operaciones confirmadas como guardadas, duplicación del mismo efecto, acciones sin permiso o flujos obligatorios incompletables.
- [x] Distinguir dos movimientos físicos reales de un reintento; conservarlos para revisión sin exigir prevención absoluta entre equipos aislados.
- [ ] Bajo carga equivalente a dos turnos del piloto, medir en ambas plataformas p95 de respuesta local de hasta 1 s y apertura con datos locales de hasta 5 s.
- [ ] Verificar Manual y Auto para las capacidades activables, ausencia de interpretación offline y no reenvío automático; conservar desactivadas las que fallen sin bloquear aprobación de controles directos.
- [ ] Conservar configuración, pasos, esperado, observado y evidencia física separada de automatización; limitar soporte a la matriz validada.
- [ ] Obtener aceptación técnica reproducible y del responsable del negocio, que completa operación y revisión sin edición técnica de datos; defectos menores requieren aceptación de ambos.
- [ ] Para cada capacidad de IA que se active, conservar evaluación, costo medido por operación y negocio-mes, aceptación y tope diario definido.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Validación y piloto](../../mvp/issues/09-validacion-y-salida-del-piloto.md).
- [Secuencia de implementación](../../mvp/issues/13-secuencia-de-implementacion.md).

## Evidencia parcial

Los recorridos automatizados de inventario controlado, consumo de recetas, excepciones, cobro antes/después y preparación parcial con seguimiento activado o desactivado pasan en Chromium de escritorio, emulación Pixel 7 y perfil iPhone 17/WebKit. La reconexión integrada con Pedidos, Mesas, Inventario, Gastos y Notas también pasa en los dos órdenes A→B/B→A y en los tres perfiles. El flujo integral de dinero —cobros, recibos, reembolsos, correcciones, movimiento con hora dudosa, revisión y cierre— y los escenarios de dos cobros offline, operación posterior a revocación, cambio entre personas en el mismo dispositivo y cierre incompleto por celular perdido también pasan en los tres perfiles. La autorización real vence según el margen de 12 horas y el tope de 72 horas desde preparación; después del vencimiento se rechaza una nueva entrada offline de Inventario. La prueba sintética separada conserva pendientes y oculta el formulario tras 30 minutos. Los seis recorridos de módulos añadidos a Chromium móvil y WebKit móvil pasan; el recorrido de Gastos cubre adjunto pendiente, recarga offline y carga privada posterior. Dos cobros independientes entre celulares se distinguen de un reintento por identificador y se conservan para revisión en los tres perfiles. La matriz completa sigue pendiente, además del límite físico de almacenamiento, carga de dos turnos, p95, IA y aceptación técnica y del negocio: [evidencia de validación simulada](../evidence/31/README.md).
