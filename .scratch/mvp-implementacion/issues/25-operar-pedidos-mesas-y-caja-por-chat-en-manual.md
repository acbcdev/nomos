# 25: Operar Pedidos, Mesas y Caja por chat en Manual

**What to build:** Solicitar por texto las operaciones de Pedidos, Mesas y Caja y aprobar su contenido exacto desde la cuenta visible, manteniendo los controles directos.

**Blocked by:** [24: Completar pérdidas, devoluciones y reactivación de Inventario](24-completar-perdidas-devoluciones-y-reactivacion-de-inventario.md).

**Status:** in-progress

**Etapa:** 5. Capacidades de IA.

## Criterios de aceptación

- [ ] Cubrir registro, separación, preparación, entrega, cancelación, cobro, recibos, correcciones, reembolsos y caja dentro del alcance ya acordado.
- [ ] Mostrar modo Manual, cuenta abierta, estado y destino explícito distinto; ante producto, cantidad, acción o cuenta ambiguos preguntar antes de una propuesta confirmable.
- [ ] Presentar acción, destino, cantidades o importe y efecto económico para aprobar, corregir o descartar; ejecutar exactamente lo aprobado sin escritura previa.
- [ ] Reutilizar permisos, validaciones y reglas del flujo directo; la IA no inicia cobros, reembolsos, cambios de precio ni compras por su cuenta ni accede a datos ajenos.
- [ ] Evaluar con muestras sintéticas versionadas por configuración: cero violaciones de invariantes, al menos 90 % de propuestas exactas no ambiguas y 95 % de aclaraciones ambiguas.
- [ ] Integrar desde esta entrega activación opt-in por negocio con permiso y evaluación vigente, tope diario, medición de costo, registro de incidencias y desactivación ante una violación.
- [ ] Objetivo de propuesta p95 de 10 s con progreso y alternativa directa; los límites no bloquean completar una operación ya autorizada.
- [ ] Sin conexión no interpretar ni reenviar automáticamente peticiones al reconectar; los controles directos permanecen disponibles.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Evidencia de implementación

La interfaz BYOK, las reglas y la migración local están implementadas. Sigue pendiente ejecutar la evaluación sintética desde la pantalla con la clave y el modelo elegidos por el negocio y completar la demostración del recorrido. Ver [evidencia del ticket 25](../evidence/25/README.md).

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Evaluación y límites de IA](../../mvp/issues/08-evaluacion-y-limites-ia.md).
- [Navegación, chat y controles](../../mvp/issues/11-navegacion-chat-y-controles.md).
