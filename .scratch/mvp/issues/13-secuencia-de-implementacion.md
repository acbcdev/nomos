# Secuencia de implementación por cortes funcionales

Labels: wayfinder:grilling
Type: grilling
Status: resolved
Parent: ../map.md
Assignee: acbc
Blocked by: 09

## Question

¿Qué orden de cortes funcionales permite implementar y validar el MVP acordado, con qué dependencias y qué criterios de cierre tiene cada corte antes de comenzar el siguiente?

Distinguir la validación técnica del stack, la construcción de flujos completos, la incorporación de capacidades de IA y el piloto supervisado. Aplicar las puertas de [Validación técnica y condiciones de salida del piloto](09-validacion-y-salida-del-piloto.md) y sus dependencias sin reabrir reglas de producto ya resueltas. Conservar la operación mediante controles directos y los modos Manual y Auto de escrituras asistidas. Identificar qué evidencia permite avanzar y qué fallo exige volver atrás.

Esta decisión concreta la secuencia; no construye, instala ni ejecuta pruebas o prototipos, ni crea todavía las tareas de implementación. El stack propuesto no queda aprobado por ordenar el trabajo: su viabilidad se verificará en la etapa técnica definida.

## Comments

### Secuencia y cierre de cortes aceptados — 24 de noviembre de 2026

El usuario respondió «si» a las dos recomendaciones: adoptar los siete pasos propuestos y exigir evidencia reproducible para cerrar cada corte antes de comenzar el siguiente. Se registra la decisión; no se ha construido ni validado el producto.

## Answer

Resolución acordada con el usuario el 24 de noviembre de 2026. La secuencia guía la futura planificación de implementación; no crea todavía sus tareas, no aprueba el stack ni acredita pruebas realizadas.

### Orden, dependencias y evidencia de cierre

Cada paso depende del cierre del anterior. Este orden de construcción no añade dependencias entre los módulos del producto: Inventario, Gastos y Notas conservan su funcionamiento independiente, y Pedidos sigue siendo utilizable sin Mesas ni Inventario.

| Paso | Resultado y evidencia para cerrar |
| --- | --- |
| 1. Viabilidad técnica | Prueba mínima en un Android y un iPhone físicos con datos sintéticos: guardar, reiniciar, sincronizar por iniciativa de la persona, reintentar y recuperar pendientes. Incluir permisos, cupos y archivos representativos, sin construir aún todos sus flujos. Conservar evidencia reproducible de persistencia, idempotencia y recuperación, y de los límites acordados ante pérdida del dispositivo o borrado de su única copia. |
| 2. Venta completa por controles | Desde la interfaz: configurar negocio y permisos, abrir caja, vender sin Mesas ni Inventario, entregar, cobrar, emitir recibo, reembolsar y cerrar. Verificar importes, historial, permisos, operación sin conexión y sincronización correspondientes a ese flujo. |
| 3. Atención compartida | Añadir Mesas, cuentas separadas, preparación configurable, entregas parciales y resolución por cuenta de diferencias entre celulares. Probar aislamiento y reconexión en ambos órdenes, conservando los hechos financieros y separando servicio, pago y liberación de mesa. |
| 4. Existencias y costos | Completar Gastos, Inventario y Notas con recetas: compras, ingredientes, unidades, costos estimados, reservas, consumos y cupos según las reglas acordadas. Demostrar la relación entre gasto y entrada sin duplicaciones, la independencia de los módulos y sus combinaciones habilitadas; escribir una receta no registra consumo. |
| 5. Capacidades de IA | Incorporar primero chat con modos Manual y Auto; después lectura de comprobantes y análisis. Evaluar cada capacidad de forma independiente sobre sus módulos y permisos, manteniendo los controles directos. Aplicar muestras, invariantes, umbrales, latencia, costos y límites de uso ya acordados. Una capacidad fallida queda desactivada y registrada como tal; no bloquea por sí sola la validación de la operación por controles directos. |
| 6. Validación técnica completa | Ejecutar la matriz acordada sobre el producto integrado, con evidencia física, cobertura de configuraciones y fallos, objetivos de fluidez y aceptación técnica y del negocio. Esta puerta determina la aprobación del stack para el piloto; la prueba mínima inicial no la sustituye. |
| 7. Piloto supervisado | Completar tres turnos consecutivos satisfactorios, con los escenarios controlados, evidencia y doble aceptación acordados antes del uso operativo. Un defecto bloqueante exige corrección, repetición de pruebas afectadas y reinicio de los tres turnos. |

Los criterios detallados de las puertas, equipos, invariantes y recuperación permanecen en [Validación técnica y condiciones de salida del piloto](09-validacion-y-salida-del-piloto.md). Los criterios de activación y retiro de cada capacidad permanecen en [Evaluación y límites de la IA del MVP](08-evaluacion-y-limites-ia.md); las escrituras siguen [Navegación y operación por chat y controles](11-navegacion-chat-y-controles.md#modos-de-aprobación-de-escrituras). Esta secuencia no sustituye esas decisiones ni vuelve automática la sincronización.

### Puerta entre cortes y vuelta atrás

- Antes de iniciar el siguiente corte, conservar demostración desde la interfaz, pruebas de sus reglas, permisos y fallos aplicables, y regresión de los flujos anteriores. Registrar configuración, pasos, resultado esperado y observado y evidencia suficiente para reproducirlo.
- Ningún corte cierra con pérdida de operaciones confirmadas como guardadas, duplicación del efecto de una misma operación, importes incorrectos, acciones sin permiso o imposibilidad de completar su flujo obligatorio. Dos cobros físicos distintos durante aislamiento siguen siendo hechos distintos por revisar, no reintentos que deban eliminarse.
- Si falla una pieza técnica fundamental, revisar esa elección y repetir la evidencia afectada antes de seguir construyendo sobre ella. Las tecnologías propuestas siguen pendientes de validación; ordenar los cortes no las vuelve irrevocables.
- Los defectos menores pueden quedar registrados con aceptación explícita técnica y del negocio. No se permite clasificar como menor una violación de los criterios bloqueantes.
- Una capacidad de IA que no apruebe su evaluación permanece desactivada. Aprobar el flujo por controles directos no la aprueba, y el modo Auto requiere su propia evaluación satisfactoria.

### Alternativas consideradas

Empezar por Inventario, Gastos y Notas validaría antes compras y costos, pero retrasaría comprobar atención y cobro completos. Se eligió comenzar por la venta después de despejar los riesgos técnicos básicos.

Avanzar con defectos pendientes permitiría mostrar más funciones antes, pero acumularía trabajo sobre comportamientos dudosos. Se eligió exigir evidencia y cierre de cada corte, con la excepción explícita de defectos menores aceptados y capacidades de IA que permanezcan desactivadas.

### Efecto sobre el mapa

La secuencia no introduce nuevas decisiones bloqueantes ni amplía el alcance. Los hallazgos que aparezcan durante las futuras pruebas y el piloto se registrarán cuando exista una pregunta concreta. El mapa queda listo para planificar la implementación; las tareas de construcción y las validaciones físicas pertenecen al trabajo posterior.
