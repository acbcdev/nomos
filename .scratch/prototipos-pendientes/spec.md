# Spec: Llevar a la interfaz lo que solo está prototipado

**Status:** done (migraciones sin aplicar)

Decisiones del usuario (2026-12-31): implementar todo lo prototipado que no esté en la interfaz, con Tailwind y `src/components/ui`.

- Primer uso: solo captura manual. La importación queda fuera.
- Encargos: el anticipo y el saldo en efectivo entran a la caja abierta en el momento en que se cobran.
- Pruebas: pantalla con backend falso. Las migraciones se escriben y no se aplican.

## Rebanadas, en orden

- [x] 1. Primer uso: «Para empezar» en Inicio (`prototypes/primer-uso/`).
- [x] 2. Encargos (`prototypes/encargos/`, UI-REDESIGN «Decisiones del prototipo de Encargos»).
- [x] 3. Medios de pago: Nequi, Bre-B, Tarjeta (`prototypes/inicio/Cobro.tsx`).
- [x] 4. Configuración › Mesas: plano de casillas (`prototypes/equipo/`, variante Barra).
- [x] 5. Acceso e invitaciones (`prototypes/acceso/`, `.scratch/acceso/spec.md` con sus recomendaciones).

## Supuestos

- Primer uso: «negocio nuevo» = sin ningún cobro (`list_business_paid_accounts`) y con permisos de catálogo y caja. «Cuando quieras» solo se muestra ahí. La venta directa ahora también vende por importe.
- Primer uso: abrir la caja exige un dispositivo preparado hasta que llegue Acceso.
- Encargos: módulo `encargos` (requiere Pedidos), permiso `scheduled_orders.write`. Anticipo y saldo son movimientos de caja; no cuentan como ventas.
- Encargos: sin cola sin conexión (el prototipo solo mostraba el aviso), sin editar ni cancelar (no se prototiparon). «Frecuentes» sale de los encargos listados (por entregar y entregados hoy).
- Encargos: el catálogo gana categoría opcional para los filtros.
- Medios de pago: se confirman a mano, usan el permiso `cash.collect`, no hay pago mixto y sin conexión solo efectivo. El cierre de caja cuenta solo efectivo.
- Plano: las casillas son posiciones de todo el salón; las mesas colocadas antes reciben un área rectangular al leerlas, y se guarda al primer cambio. Quitar una mesa la oculta (`removed_at`).
- Plano: sin animaciones ni arrastre que siga al puntero; se marca la casilla destino.
- Las cuatro migraciones `20261231*` se ejecutaron en un Postgres 17 local con `auth` y `storage` simulados. No se han probado contra Supabase.
- Ya existía y no se cambió: `set_business_member_permissions` (desde `20261125002600`) no aumenta `configuration_revision` ni impide que quede el negocio sin quien gestione el equipo.
- Ventas directas de Inicio lista los tickets del turno de caja abierto. Las cuentas pagadas de `/ventas` no muestran el medio.
- Plano: si las áreas antiguas no caben en 12×10, las mesas sobrantes quedan sin ubicar.
- Medios de pago: la corrección de un cobro y los reembolsos siguen con los textos de efectivo; el reembolso de un cobro por otro medio no resta del cajón.
