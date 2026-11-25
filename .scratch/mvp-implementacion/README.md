# Nomos — Tickets de implementación del MVP

Desglose aprobado por el usuario en esta conversación el 25 de noviembre de 2026: 32 tickets. Incluye la corrección para empezar por preparar la aplicación y sus frameworks y la identidad visual completa con acento configurable por negocio.

Fuente: [mapa de planificación resuelto](../mvp/map.md), [base conservada](../mvp/baseline.md), [glosario](../../GLOSSARY.md) y decisiones enlazadas en cada ticket. La base es una síntesis del spec v0.5; no se presenta aquí como copia íntegra del original.

Esta publicación crea tareas y conserva referencias. No acredita pruebas ejecutadas, no aprueba todavía el stack para el piloto ni inicia la implementación. El mapa y sus decisiones originales se conservan sin modificaciones.

## Orden y dependencias

Los números ordenan los tickets con sus bloqueadores primero. `ready-for-agent` indica que el ticket está especificado; solo puede iniciarse cuando sus bloqueadores estén terminados y acreditados. La frontera inicial contiene únicamente el ticket 01.

Las siete etapas conservan la secuencia acordada. Los bloqueos al entrar en otra etapa representan su puerta de avance, no nuevas dependencias entre los módulos del producto. Dentro de una etapa pueden avanzar los tickets cuyos bloqueos estén cerrados.

| Ticket | Etapa | Bloqueado por |
| --- | --- | --- |
| [01: Preparar la aplicación y sus verificaciones](issues/01-preparar-la-aplicacion-y-sus-verificaciones.md) | 1 | Ninguno |
| [02: Definir la identidad visual e integrar Tailwind CSS y shadcn/ui](issues/02-definir-la-identidad-visual-e-integrar-tailwind-css-y-shadcn-ui.md) | 1 | 01 |
| [03: Preparar persistencia local y funcionamiento PWA](issues/03-preparar-persistencia-local-y-funcionamiento-pwa.md) | 1 | 01 |
| [04: Preparar backend, identidad y aislamiento](issues/04-preparar-backend-identidad-y-aislamiento.md) | 1 | 01 |
| [05: Construir el recorrido mínimo de sincronización](issues/05-construir-el-recorrido-minimo-de-sincronizacion.md) | 1 | 02, 03, 04 |
| [06: Validar viabilidad en Android e iPhone físicos](issues/06-validar-viabilidad-en-android-e-iphone-fisicos.md) | 1 | 05 |
| [07: Configurar negocio, equipo y catálogo](issues/07-configurar-negocio-equipo-y-catalogo.md) | 2 | 06 |
| [08: Preparar celulares y sesiones para operar offline](issues/08-preparar-celulares-y-sesiones-para-operar-offline.md) | 2 | 07 |
| [09: Completar una venta sin Mesas ni Inventario](issues/09-completar-una-venta-sin-mesas-ni-inventario.md) | 2 | 08 |
| [10: Corregir cobros y registrar reembolsos](issues/10-corregir-cobros-y-registrar-reembolsos.md) | 2 | 09 |
| [11: Registrar movimientos y cerrar caja](issues/11-registrar-movimientos-y-cerrar-caja.md) | 2 | 09 |
| [12: Revocar celulares y resolver «Por revisar»](issues/12-revocar-celulares-y-resolver-por-revisar.md) | 2 | 10, 11 |
| [13: Aplicar cambios sensibles y revisar horas dudosas](issues/13-aplicar-cambios-sensibles-y-revisar-horas-dudosas.md) | 2 | 09 |
| [14: Atender mesas con cuentas separadas](issues/14-atender-mesas-con-cuentas-separadas.md) | 3 | 12, 13 |
| [15: Preparar y entregar cantidades parcialmente](issues/15-preparar-y-entregar-cantidades-parcialmente.md) | 3 | 12, 13 |
| [16: Conciliar cuentas compartidas entre celulares](issues/16-conciliar-cuentas-compartidas-entre-celulares.md) | 3 | 14, 15 |
| [17: Registrar gastos con comprobantes manuales](issues/17-registrar-gastos-con-comprobantes-manuales.md) | 4 | 16 |
| [18: Registrar compras y existencias independientes](issues/18-registrar-compras-y-existencias-independientes.md) | 4 | 16 |
| [19: Vincular gasto y entrada de inventario](issues/19-vincular-gasto-y-entrada-de-inventario.md) | 4 | 17, 18 |
| [20: Crear notas y recetas estructuradas](issues/20-crear-notas-y-recetas-estructuradas.md) | 4 | 18 |
| [21: Calcular costos estimados de recetas](issues/21-calcular-costos-estimados-de-recetas.md) | 4 | 20 |
| [22: Vender productos terminados con control](issues/22-vender-productos-terminados-con-control.md) | 4 | 18 |
| [23: Vender preparaciones con ingredientes de receta](issues/23-vender-preparaciones-con-ingredientes-de-receta.md) | 4 | 21 |
| [24: Completar pérdidas, devoluciones y reactivación de Inventario](issues/24-completar-perdidas-devoluciones-y-reactivacion-de-inventario.md) | 4 | 19, 22, 23 |
| [25: Operar Pedidos, Mesas y Caja por chat en Manual](issues/25-operar-pedidos-mesas-y-caja-por-chat-en-manual.md) | 5 | 24 |
| [26: Operar Inventario, Gastos y Notas por chat en Manual](issues/26-operar-inventario-gastos-y-notas-por-chat-en-manual.md) | 5 | 25 |
| [27: Operar configuración y revisión por chat en Manual](issues/27-operar-configuracion-y-revision-por-chat-en-manual.md) | 5 | 26 |
| [28: Habilitar y evaluar el modo Auto](issues/28-habilitar-y-evaluar-el-modo-auto.md) | 5 | 27 |
| [29: Leer comprobantes con IA](issues/29-leer-comprobantes-con-ia.md) | 5 | 28 |
| [30: Ofrecer análisis verificable con IA](issues/30-ofrecer-analisis-verificable-con-ia.md) | 5 | 29 |
| [31: Superar la validación técnica completa](issues/31-superar-la-validacion-tecnica-completa.md) | 6 | 30 |
| [32: Completar el piloto supervisado](issues/32-completar-el-piloto-supervisado.md) | 7 | 31 |

## Acuerdos de ejecucion y cierre

- Cada ticket funcional entrega interfaz, reglas, persistencia, permisos, sincronización y pruebas aplicables. Los tickets iniciales de preparación y las puertas de validación entregan sus recorridos verificables específicos; no simulan un producto terminado.
- Usar pnpm. React, TypeScript y Vite ya están inicializados como plantilla; aprovecharlos. shadcn/ui está elegido. Tailwind CSS, Dexie, PWA/Workbox, Supabase y Zod siguen la base técnica propuesta y se incorporan para evaluar su viabilidad. Revisar una pieza si falla su evidencia, sin tratar el stack como irrevocable.
- Antes de cerrar, guardar demostración desde la interfaz cuando aplique, pruebas de reglas, permisos y fallos, y regresión de flujos anteriores. Registrar configuración, pasos, esperado, observado, versiones y evidencia suficiente para reproducir el resultado.
- Cero pérdidas de operaciones confirmadas como guardadas, cero duplicaciones del efecto de una misma operación, cero acciones sin permiso, importes exactos e historial conservado. La imposibilidad de completar un flujo obligatorio bloquea el cierre. Dos movimientos físicos distintos durante aislamiento se conservan y revisan como hechos distintos.
- No presentar un fallo de almacenamiento como guardado ni una carga pendiente como disponible en nube. Cerrar, reiniciar o actualizar debe conservar pendientes. Perder o borrar la única copia local puede hacer irrecuperable lo nunca sincronizado; aplicar revisión sin inventar datos.
- Sincronización siempre iniciada por la persona. No usar la hora del celular como orden global ni resolver por «gana el último». Cuenta, pago, servicio y sincronización conservan estados separados.
- Respetar módulos, configuración por negocio y permisos también offline. Las tecnologías no sustituyen la autorización ni la resolución humana de diferencias. Controles directos disponibles para todas las operaciones habilitadas.
- Las operaciones históricas conservan precios, importes, cantidades, equivalencias y referencias de configuración aplicables. No reclasificar jornadas ni recalcular consumos silenciosamente.
- Antes de construir interfaz, consultar las instrucciones aplicables de shadcn/ui y seguir la identidad visual aprobada. El glosario gobierna los términos del dominio; si una decisión nueva fuera necesaria, registrarla explícitamente en vez de inventarla.
- En IA, cada capacidad requiere activación independiente opt-in, evaluación vigente y permiso. Incluir desde su primera entrega invariantes, límites, medición de costo e incidencias. Repetir la suite completa ante cambios de modelo, instrucciones o herramientas. Manual y Auto son modos de escrituras asistidas; ambos conservan permisos y aclaraciones y no implican sincronización automática.
- Un ticket de IA puede cerrar con evaluación concluida y capacidad desactivada por fallo, dejando evidencia y pendiente identificado; no significa aprobar o activar esa capacidad. Auto exige evaluación propia satisfactoria. La validación de controles directos puede continuar con IA desactivada.
- Las comprobaciones automatizadas no sustituyen la evidencia física exigida. La puerta de viabilidad inicial no sustituye la aprobación técnica completa antes del piloto. Defectos menores requieren aceptación técnica y del negocio; nunca clasificar como menor una violación bloqueante.
- Mantener los tickets originales del mapa y su estado. No confundir los estados de investigación `wayfinder:*` con el estado `ready-for-agent` de estos tickets de implementación.

## Identidad visual aprobada

La dirección abarca colores, estructura, tipografía, composición y estilo de los componentes. Debe ser reconocible en el conjunto de la aplicación y se demuestra antes de extenderla a los flujos posteriores.

- Referencia 1: organización operativa de punto de venta, categorías reconocibles y agrupación clara de productos, cuentas y acciones.
- Referencia 2: retícula ordenada, tipografía con presencia, divisiones finas y contraste entre carbón y marfil.
- Referencia 3: paneles redondeados, jerarquía marcada y acentos para selección y acciones principales.
- Paleta base de carbón y grafito, superficies marfil y apoyos pastel menta, lavanda y rosa, combinados de forma coherente con las referencias.
- Acento configurable por negocio, aplicado a acciones principales, selección y foco. Conservar contraste y estados de error, advertencia y éxito distinguibles; no fijar el naranja o verde de una referencia como acento obligatorio.
- Tipografía sans serif limpia, títulos con presencia, importes destacados, espaciado cuidado, iconos consistentes y controles táctiles cómodos.
- Diseñar primero para celular y adaptar a tablet y escritorio. La densidad y las composiciones de las imágenes se adaptan a esa prioridad.
- El ticket 02 demuestra el cambio de acento en la muestra; el ticket 07 lo guarda como configuración del negocio. Los tickets posteriores conservan esta identidad.

[Referencia 1 — Punto de venta](references/01-punto-de-venta.png)

![Referencia 1 — Punto de venta](references/01-punto-de-venta.png)

[Referencia 2 — Identidad editorial](references/02-identidad-editorial.png)

![Referencia 2 — Identidad editorial](references/02-identidad-editorial.png)

[Referencia 3 — Paneles y acento](references/03-paneles-y-acento.png)

![Referencia 3 — Paneles y acento](references/03-paneles-y-acento.png)

## Fuera de alcance

Conservar las exclusiones del mapa: dictado por micrófono, transformación automática por lotes, plugins de terceros, tareas o recordatorios, nómina, contabilidad completa, múltiples sucursales, suscripciones SaaS, reservas, domicilios, fidelización, pasarelas, compras autónomas e inferencia local de IA. El MVP cobra solo en efectivo y por total completo, sin abonos ni otros medios. Los recibos son internos, sin promesa de facturación fiscal universal.

Las pantallas e imágenes de referencia no amplían ese alcance. No se fijan por esta publicación calendario, presupuesto, modelo de IA, proveedor definitivo ni capacidad gratuita garantizada.
