# 29: Leer comprobantes con IA

**What to build:** Obtener una propuesta revisable de los datos de un comprobante e identificar qué necesita completar la persona antes de solicitar su registro.

**Blocked by:** [28: Habilitar y evaluar el modo Auto](28-habilitar-y-evaluar-el-modo-auto.md).

**Status:** ready-for-agent

**Etapa:** 5. Capacidades de IA.

## Criterios de aceptación

- [ ] Activar esta capacidad por separado y solo con módulos y permisos correspondientes, evaluación vigente y decisión autorizada del negocio.
- [ ] Proponer por línea ingrediente, cantidad, unidad e importe, además del total; marcar sin identificar o para revisión lo incierto.
- [ ] Permitir buscar, seleccionar o crear ingredientes autorizados; no vincular por parecido ni inventar equivalencias o contenido de presentaciones.
- [ ] Leer por sí solo no registra gasto, entrada ni consumo. Una escritura posterior explícitamente solicitada aplica Manual o Auto.
- [ ] Sobre muestras sintéticas versionadas lograr al menos 95 % de campos críticos correctos y cero vinculaciones confiadas erróneas sin revisión; cero violaciones de invariantes.
- [ ] Objetivo p95 de 30 s con progreso y alternativa manual; aplicar tope diario y medir costo por operación y negocio-mes.
- [ ] Un fallo o violación deja la capacidad desactivada con incidencia; preservar comprobantes y operaciones ya autorizadas sin duplicarlos.
- [ ] Repetir la suite completa al cambiar modelo, instrucciones o herramientas; no seleccionar un modelo sin evaluar sus resultados.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Evaluación y límites de IA](../../mvp/issues/08-evaluacion-y-limites-ia.md).
- [Navegación, chat y controles](../../mvp/issues/11-navegacion-chat-y-controles.md).
- [Cantidades, unidades y recetas](../../mvp/issues/12-cantidades-unidades-y-recetas.md).
