# Módulos iniciales, dependencias y desactivación

Labels: wayfinder:grilling
Type: grilling
Status: resolved
Parent: ../map.md
Assignee: acbc
Blocked by:

## Question

¿Cuál es el catálogo exacto de módulos del primer MVP, qué capacidades son base compartida y qué dependencias mínimas existen entre los módulos?

Conservar las decisiones de entrada: Pedidos puede funcionar sin Mesas y sin Inventario; Notas es texto simple y admite recetas escritas. Determinar dónde viven catálogo, caja y recibos, cómo se habilita cada módulo y qué ocurre con datos y operaciones activas al desactivarlo. Habilitar un módulo no sustituye permisos individuales. No diseñar una plataforma de plugins.

## Comments

### Ronda inicial — 18 de noviembre de 2026

El usuario aceptó las cuatro recomendaciones:

- Módulos iniciales: Pedidos, Mesas, Inventario, Gastos y Notas. La IA es una capacidad contextual configurable del negocio, no un módulo independiente.
- Catálogo como base compartida para Pedidos e Inventario, sin obligar a habilitar ambos. El usuario preguntó si «precio» significa compra o venta; esa distinción se aclara en la siguiente ronda y todavía no define cómo registrar costos.
- Registro de cobros y recibos internos dentro de Pedidos. La necesidad de apertura, arqueo y cierre de caja sigue pendiente en [Cobros, recibos y cierre de cuentas](04-cobros-recibos-y-cierre.md).
- Habilitar o deshabilitar módulos requiere un permiso específico de configuración del negocio, distinto de los permisos de operación.

El ticket sigue reclamado: faltan acordar las dependencias restantes y las reglas de desactivación.

### Dependencias y desactivación — 18 de noviembre de 2026

El usuario aceptó las recomendaciones sobre dependencias, conservación de datos y bloqueo de la desactivación. Precisó que quiere poder conectar o desconectar módulos, por ejemplo para seguir usando Pedidos cuando el negocio no lleva bien el inventario.

Se aclaró que el precio mencionado para vender desde el catálogo es el precio de venta. El precio de compra y el costo de elaboración son conceptos distintos; no se eligió todavía su mecanismo de registro o cálculo.

## Answer

### Catálogo de módulos y dependencias

| Módulo | Dependencias de otros módulos | Relación acordada |
| --- | --- | --- |
| Pedidos | Ninguna | Funciona sin Mesas y sin Inventario; incluye registrar cobros y emitir recibos internos. |
| Mesas | Pedidos | Añade atención por mesa a los pedidos. |
| Inventario | Ninguna | Puede usarse sin Pedidos; cuando ambos están habilitados, se aplican las reglas de existencias que se definan. |
| Gastos | Ninguna | Puede usarse sin Pedidos ni Inventario. |
| Notas | Ninguna | Apuntes de texto con autor y fecha; una receta escrita no se convierte automáticamente en control de inventario. |

El catálogo de productos es base compartida de Pedidos e Inventario, no un sexto módulo. Un producto en el catálogo no implica control de existencias. El precio usado al vender es el precio de venta; no equivale al precio de compra ni al costo de elaboración. La forma de registrar y calcular costos queda para [Productos terminados, recetas y alcance de producción](03-productos-recetas-y-produccion.md).

La configuración del negocio, el equipo y sus permisos son base compartida. La IA es una capacidad contextual configurable del negocio, no un módulo independiente; su alcance concreto sigue en [Evaluación y límites de la IA del MVP](08-evaluacion-y-limites-ia.md).

Los controles de caja —apertura, arqueo y cierre— siguen pendientes en [Cobros, recibos y cierre de cuentas](04-cobros-recibos-y-cierre.md). Incluir cobros y recibos dentro de Pedidos no resuelve esos controles ni convierte el recibo interno en factura fiscal.

### Habilitación y desactivación

- Los módulos se configuran por negocio. Habilitarlos o desactivarlos exige un permiso específico de configuración; no concede permisos de operación a los empleados.
- Las combinaciones deben respetar sus dependencias: Mesas no puede quedar habilitado con Pedidos desactivado. Inventario es opcional para Pedidos.
- Desactivar Inventario permite seguir usando Pedidos, sin prometer disponibilidad controlada ni existencias fiables mientras no haya control de inventario.
- Desactivar un módulo conserva sus datos y su historial. El historial sigue consultable con los permisos correspondientes, pero no se crean operaciones nuevas del módulo desactivado.
- La desactivación se bloquea mientras existan operaciones activas que dependan del módulo o no pueda comprobarse si hay operaciones pendientes en dispositivos desconectados. Primero se terminan y sincronizan las operaciones dependientes.
- Reactivar conserva los datos previos. Cómo volver a establecer existencias fiables tras ventas sin Inventario se decide en [Productos terminados, recetas y alcance de producción](03-productos-recetas-y-produccion.md); conservar datos no demuestra que las existencias sigan vigentes.

La coordinación de cambios con dispositivos aislados y su recuperación se concretará en [Autoridad sobre mesas, cobros y cupos sin comunicación](05-autoridad-y-cupos-offline.md) y [Vigencia offline, revocación y recuperación de dispositivos](06-vigencia-permisos-y-recuperacion.md). Esta decisión fija la condición para desactivar, no un protocolo de sincronización ni una excepción para forzarla.
