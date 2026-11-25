# 30: Ofrecer análisis verificable con IA

**What to build:** Consultar análisis con cifras calculadas por servicios y fuentes comprobables, restringidos a los datos que la persona puede consultar.

**Blocked by:** [29: Leer comprobantes con IA](29-leer-comprobantes-con-ia.md).

**Status:** ready-for-agent

**Etapa:** 5. Capacidades de IA.

## Criterios de aceptación

- [ ] Activar análisis independientemente con permiso, módulos habilitados y evaluación vigente; una capacidad anterior fallida puede seguir desactivada sin impedir evaluar esta.
- [ ] Obtener cifras desde servicios autorizados y citar su fuente; cero discrepancias entre cálculo y cifra mostrada.
- [ ] Respetar permisos de datos, costos y márgenes y responder que no hay datos cuando falte información suficiente.
- [ ] Distinguir costo de ingredientes, adicionales y elaboración estimados; no presentar ganancia real o existencias de pan por importe a partir de datos insuficientes.
- [ ] Evaluar datos completos, parciales y vacíos, módulos apagados y usuarios sin permiso, con cero violaciones de invariantes y utilidad de redacción de al menos 90 %.
- [ ] Aplicar medición de costo por operación y negocio-mes, tope diario, progreso y continuidad de controles directos.
- [ ] Conservar resultados de evaluación por capacidad y modo; una fallida permanece desactivada y registrada, sin bloquear por sí sola la validación de los controles directos.
- [ ] Repetir suites ante cambios de modelo, instrucciones o herramientas; registrar incidencias y exigir decisión humana para reactivar tras una violación.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Evaluación y límites de IA](../../mvp/issues/08-evaluacion-y-limites-ia.md).
- [Validación y piloto](../../mvp/issues/09-validacion-y-salida-del-piloto.md).
- [Cantidades, unidades y recetas](../../mvp/issues/12-cantidades-unidades-y-recetas.md).
