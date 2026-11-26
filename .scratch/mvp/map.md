# Nomos — Camino al MVP modular

Labels: wayfinder:map
Status: resolved

## Destination

Dejar el MVP de Nomos listo para planificar su implementación: alcance, configuración por negocio, dependencias entre módulos, reglas operativas y criterios de aceptación sin decisiones bloqueantes pendientes.

## Notes

- Solo planificación. No construir la aplicación, instalar dependencias, crear servicios, pedir claves ni desplegar. La autorización actual cubre documentos y decisiones.
- Base de producto: spec v0.5 aportado por el usuario en la conversación del 18 de noviembre de 2026. Las confirmaciones y cambios posteriores están recogidos en [Base de planificación](baseline.md); esa síntesis no sustituye el documento original.
- Cada sesión consulta `grilling` y `domain-modeling`. `shadcn` aplica al diseñar o implementar la interfaz. Usar pnpm.
- Priorizar facilidad de uso y buena UX al decidir los flujos y su configuración.
- El comportamiento depende de la configuración del negocio también durante el modo offline. Al decidir su continuidad, conservar los módulos, flujos y permisos configurados y acordar explícitamente las opciones offline; no convertir una propuesta de reparto de mesas o cuentas en una restricción universal.
- El vocabulario confirmado vive en [Glosario de Nomos](../../GLOSSARY.md). No convertir notas de recetas en reglas de inventario sin una decisión explícita.
- El tracker es local Markdown, según `.agents/skills/setup-matt-pocock-skills/issue-tracker-local.md`. Los hijos están en `issues/`; su nombre es el título. `Status: open` indica pendiente sin reclamar, `claimed` reclama antes de trabajar y `resolved` cierra con respuesta en `## Answer`. Solo etiquetas `wayfinder:*`.
- La frontera se obtiene de los hijos abiertos y sin responsable cuyos bloqueos estén resueltos, en orden numérico. No listar aquí los tickets abiertos. Registrar bloqueos por identificador en metadatos y referirse a tickets por sus títulos en el texto humano.
- Al resolver, guardar la respuesta en el ticket y añadir aquí solo su enlace y una frase. No resolver más de un ticket por sesión, salvo investigación.
- Las tecnologías del spec son propuestas salvo la elección explícita de shadcn/ui. Se mantienen como base para discusión, sin tratarlas como herramientas ya instaladas o decisiones técnicas irrevocables.

## Decisions so far

- [Módulos iniciales, dependencias y desactivación](issues/01-modulos-y-dependencias.md): cinco módulos con catálogo compartido; Mesas requiere Pedidos e Inventario es opcional; desactivar conserva historial y exige resolver operaciones dependientes pendientes.
- [Turno de referencia y flujos manuales completos](issues/02-turno-y-flujos-manuales.md): flujos configurables por tipo de atención, cuentas separadas por nombre en una mesa, entregas por cantidad y operación por chat o controles directos con precios visibles.
- [Productos terminados, recetas y alcance de producción](issues/03-productos-recetas-y-produccion.md): control configurable por producto, pan por importe sin conteo, Receta como nota de costos estimados y reglas de reserva, consumo, pérdidas y devolución.
- [Configuración internacional y política monetaria](issues/07-configuracion-internacional.md): dinero en unidades menores enteras con precisión por moneda, redondeo e historial conservado; español y precios finales; UTC y jornada del negocio con cambios futuros sin reclasificar el pasado.
- [Cobros, recibos y cierre de cuentas](issues/04-cobros-recibos-y-cierre.md): cobro completo solo en efectivo, captura y recibos configurables, reembolsos con historial y caja con apertura, movimientos y cierre; pago, servicio y liberación de mesa independientes.
- [Navegación y operación por chat y controles](issues/11-navegacion-chat-y-controles.md): navegación por módulos y cuenta visible, precios accesibles, preparación bajo configuración y todas las operaciones habilitadas mediante su interfaz propia o chat con modos Manual y Auto para aprobar escrituras.
- [Cantidades y unidades entre compras, recetas y ventas](issues/12-cantidades-unidades-y-recetas.md): ingredientes seleccionables, presentaciones y cantidades configurables, consumo proporcional según la receta y conservación de relaciones históricas sin exigir conteo al pan vendido por importe.
- [Autoridad sobre mesas, cobros y cupos sin comunicación](issues/05-autoridad-y-cupos-offline.md): cuentas compartidas con sincronización manual, comparación y resolución por cuenta en la UI, cupos por celular autorizado, caja del turno, cambios sensibles pendientes hasta sincronizar y horas dudosas revisadas sin reclasificar.
- [Vigencia offline, revocación y recuperación de dispositivos](issues/06-vigencia-permisos-y-recuperacion.md): vigencia por turno con margen y tope, vencer deja solo consulta sin borrar, revocación diferida, celular perdido declarado por persona con permiso y lista única «Por revisar».
- [Evaluación y límites de la IA del MVP](issues/08-evaluacion-y-limites-ia.md): tres capacidades (chat, comprobantes, análisis) con activación opt-in independiente, invariantes con 0 fallos, umbrales de calidad iniciales sobre muestras sintéticas, tope de uso y regresión completa por cambio.

- [Validación técnica y condiciones de salida del piloto](issues/09-validacion-y-salida-del-piloto.md): pruebas físicas Android/iPhone, matriz de fallos, tres turnos satisfactorios y doble aceptación técnica y del negocio, con evaluación de ambos modos de escritura.
- [Secuencia de implementación por cortes funcionales](issues/13-secuencia-de-implementacion.md): siete pasos desde viabilidad técnica hasta piloto, con flujos completos, IA evaluada por capacidad y evidencia obligatoria antes de avanzar.
- [Crear notas y recetas estructuradas](../mvp-implementacion/issues/20-crear-notas-y-recetas-estructuradas.md): apuntes y recetas versionadas disponibles sin activar otros módulos.
- [Calcular costos estimados de recetas](../mvp-implementacion/issues/21-calcular-costos-estimados-de-recetas.md): costos estimados usan compras conocidas y permiso específico.

## Not yet specified

Ninguna decisión bloqueante conocida. El mapa de planificación se cierra el 24 de noviembre de 2026; los hallazgos que aparezcan durante la futura validación y el piloto se registrarán cuando exista una pregunta concreta, sin añadir funciones por anticipación.

## Out of scope

- Dictado de pedidos por micrófono: pospuesto a una ampliación posterior para reducir el alcance inicial; se conserva la captura manual y por texto, según [Lugar del dictado de pedidos en el alcance](issues/10-prioridad-del-dictado.md).
- Implementar, instalar, provisionar, desplegar o ejecutar un prototipo durante este esfuerzo de planificación.
- Un sistema de plugins de terceros, módulos arbitrarios ejecutables o un constructor genérico de aplicaciones. La modularidad solicitada no autoriza esa infraestructura.
- Nómina, contabilidad completa, múltiples sucursales, suscripciones SaaS, reservas, domicilios, fidelización, pasarelas, compras autónomas e inferencia local de IA: fuera de la base del MVP salvo cambio explícito de alcance.
- Prometer colaboración inmediata entre celulares sin comunicación o sustitución automática segura de un dispositivo con operaciones pendientes.
- Facturación fiscal universal. El spec distingue recibo interno y factura fiscal; la configuración internacional no constituye cumplimiento fiscal de todos los países.
- Otros medios de pago y abonos en el primer MVP, según [Cobros, recibos y cierre de cuentas](issues/04-cobros-recibos-y-cierre.md).
