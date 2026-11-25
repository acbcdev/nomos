# 28: Habilitar y evaluar el modo Auto

**What to build:** Elegir entre Manual y Auto y ejecutar en Auto las escrituras explícitas válidas del MVP sin aprobación individual adicional, mostrando lo registrado.

**Blocked by:** [27: Operar configuración y revisión por chat en Manual](27-operar-configuracion-y-revision-por-chat-en-manual.md).

**Status:** ready-for-agent

**Etapa:** 5. Capacidades de IA.

## Criterios de aceptación

- [ ] Hacer visible el modo activo y permitir cambiarlo; Manual conserva aprobación del contenido exacto y los controles directos conservan sus confirmaciones.
- [ ] Auto cubre las operaciones habilitadas del MVP, incluidos cobros, reembolsos y configuración solicitados; no limitarlo implícitamente a productos o notas.
- [ ] Exigir petición explícita y aclarar ambigüedades antes de escribir; conservar permisos, bloqueos, validación e historial.
- [ ] No permitir iniciativa propia de IA ni interpretar sin conexión; Auto no significa sincronización automática ni movimiento físico de dinero.
- [ ] Evaluar por separado Manual y Auto y el cambio entre ambos con muestras sintéticas versionadas y los umbrales de chat acordados; cero violaciones de invariantes.
- [ ] Activar Auto solo con evaluación satisfactoria y permiso; una capacidad fallida permanece desactivada y conserva su incidencia.
- [ ] Aplicar topes de uso, progreso y alternativa directa sin interrumpir la finalización de una operación ya autorizada.
- [ ] Todo cambio de modelo, instrucciones o herramientas exige repetir la suite completa antes de ofrecerse a negocios.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Evaluación y límites de IA](../../mvp/issues/08-evaluacion-y-limites-ia.md).
- [Validación y piloto](../../mvp/issues/09-validacion-y-salida-del-piloto.md).
- [Navegación, chat y controles](../../mvp/issues/11-navegacion-chat-y-controles.md).
