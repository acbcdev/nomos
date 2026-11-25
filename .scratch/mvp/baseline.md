# Base de planificación de Nomos

Fecha: 18 de noviembre de 2026.

Este documento resume el contexto del mapa y las confirmaciones posteriores al spec v0.5 aportado en la conversación. No es una copia completa ni una nueva versión cerrada de ese spec. Ante un detalle no resumido, conservar las reglas de v0.5; ante cambios explícitos del usuario, aplicar la instrucción más reciente y registrar las dudas pendientes.

## Confirmado durante esta conversación

- El proyecto correcto es `/Users/acbc/Dev/projects/nomos`, independiente de Bitácora. No trasladar decisiones, dominio o código de ese otro producto.
- El destino actual es dejar el MVP listo para implementar, cerrando sus decisiones; no autoriza su construcción.
- La interfaz usará shadcn/ui. Se conserva mobile first como prioridad.
- La panadería con siete mesas, tres dentro y cuatro fuera, es un ejemplo para validar el producto. No define restricciones universales ni configura por defecto a todos los negocios.
- El producto se piensa para distintos países. Cada negocio elige una moneda operativa. Esto no significa cobros multimoneda dentro de un mismo negocio.
- Nomos será modular: cada negocio podrá habilitar capacidades como Inventario, Pedidos, Mesas, Gastos y Notas según sus necesidades. La lista, dependencias y reglas de desactivación se cerraron en [Módulos iniciales, dependencias y desactivación](issues/01-modulos-y-dependencias.md).
- Los permisos por empleado son distintos de la habilitación de módulos del negocio y siguen siendo obligatorios.
- Pedidos puede funcionar sin Mesas y sin Inventario. Sin Mesas admite mostrador o para llevar; sin Inventario no promete control de existencias. Con Inventario se mantienen las reglas aplicables de reserva, consumo y cupos.
- Notas conserva apuntes generales con autor y fecha y se amplía con Receta como tipo de nota de formato fijo para calcular costos estimados de ingredientes y costos adicionales opcionales; el detalle confirmado vive en [Productos terminados, recetas y alcance de producción](issues/03-productos-recetas-y-produccion.md). Escribir o calcular una receta no registra consumos ni gastos. No se ha autorizado un sistema de tareas o recordatorios.
- Las escrituras asistidas tienen dos modos: Manual para revisar y aprobar cada propuesta, y Auto para ejecutar peticiones explícitas sin aprobación individual adicional. Ambos mantienen permisos, validaciones y aclaración de ambigüedades, según [Navegación y operación por chat y controles](issues/11-navegacion-chat-y-controles.md#modos-de-aprobación-de-escrituras). Esta decisión del 23 de noviembre sustituye la confirmación individual universal del spec.
- El dictado de pedidos por micrófono queda fuera del primer MVP y se pospone a una ampliación posterior. Se conserva la captura manual y por texto, según [Lugar del dictado de pedidos en el alcance](issues/10-prioridad-del-dictado.md).

## Base conservada del spec v0.5

- Un negocio con equipo, con aislamiento de registros, archivos y acciones. El modelo comercial SaaS, las suscripciones y la administración de múltiples negocios no se deducen de la configuración internacional.
- Varios celulares deben poder registrar operaciones habilitadas sin internet ni Wi-Fi entre ellos, después de prepararlos con conexión. No conocen en tiempo real cambios ajenos durante el aislamiento.
- La política de mesas asignadas, autoridad única de cobro y cupos por dispositivo es una propuesta para validar, no una limitación ya aceptada por el equipo del piloto.
- Persistencia local transaccional, cola durable, identificadores idempotentes, sincronización posterior y conservación de incidencias. No usar la hora del teléfono como orden global ni sobrescribir pagos con «gana el último».
- Propuestas offline: autorizaciones limitadas a usuario, negocio, dispositivo, acciones y recursos; sesiones identificables; revocación diferida; prohibición de reasignar recursos solo por caducidad. Duración y recuperación siguen pendientes.
- Pedidos manuales, mesas cuando estén habilitadas, preparación, cobro manual autorizado, recibos internos, gastos y comprobantes, inventario de venta directa y recetas simples cuando esté habilitado.
- Separar estado del servicio, estado del cobro y estado de sincronización. Un pago físico guardado localmente no vuelve a estar pendiente de cobrar por no haberse replicado.
- Gastos y entradas vinculados no duplican el gasto. Confirmar, preparar, cobrar y reimprimir no deben duplicar reservas o consumos.
- IA para análisis verificable, propuestas de pedidos y lectura de comprobantes cuando haya conexión. Escrituras sujetas a permisos, validación y al modo Manual o Auto acordado posteriormente; operación manual disponible si falla la IA. El dictado de pedidos queda excluido del primer MVP por confirmación posterior del usuario.
- La IA no cobra, reembolsa, cambia precios ni compra autónomamente. No se le entregan datos que el usuario no pueda consultar.
- Importes con precisión definida, sin cálculos monetarios en coma flotante; costos y márgenes requieren acceso específico y datos suficientes.
- El recibo interno no equivale a factura fiscal, ni un registro manual de tarjeta o transferencia a verificación bancaria.
- Los datos iniciales reales están vacíos; cualquier demostración se identifica y permanece separada.
- No hay calendario, presupuesto, proveedor de datos, región, modelo de IA o capacidad gratuita garantizados por esta planificación.

## Propuesta técnica inicial, pendiente de validación

React + TypeScript + Vite; Tailwind CSS y shadcn/ui; IndexedDB con Dexie; vite-plugin-pwa y Workbox; Supabase para Postgres, identidad, archivos privados y funciones; contratos con Zod; autorizaciones offline firmadas; OpenAI desde servidor; pruebas apropiadas de reglas, Postgres real, navegador y dispositivos físicos.

El protocolo de sincronización, el reparto de recursos y los permisos offline son trabajo específico del producto. La lista de herramientas no demuestra su viabilidad ni implica dependencias instaladas.
