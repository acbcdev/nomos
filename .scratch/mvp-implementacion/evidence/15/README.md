# Ticket 15 — Preparación y entrega parcial

## Recorrido reproducible

- Configuración: negocio `Preparación parcial`, USD / `en-US`, seguimiento de Mostrador activado, un producto `Pan` por cantidad a USD 1.25.
- Plataforma: Playwright 1.65.1, navegador Chromium del proyecto local, backend Supabase local y Node 24.16.0.
- Abrir caja, registrar una cuenta y añadir tres unidades de Pan como pendientes.
- Marcar dos listas y entregar una. La cuenta muestra pendientes 1, listas 1, entregadas 1.
- Desconectar el navegador. Marcar una unidad adicional como lista y luego entregada. La cuenta conserva pendientes 0, listas 1, entregadas 2 y muestra dos operaciones pendientes de sincronizar.
- Reconectar y sincronizar manualmente. La misma cuenta conserva pendientes 0, listas 1, entregadas 2; no se añaden cantidades en el reintento.

## Resultado

- Playwright: 1 prueba aprobada en Chromium.
- Backend: 11/11 pruebas aprobadas, incluida repetición del mismo ID de preparación y entrega y una entrega parcial que deja el resto pendiente.
- Typecheck: aprobado.
- La migración conserva hora operativa, dispositivo y autoría en cada movimiento. La interfaz indica que cambios offline están pendientes de comunicar; no simula coordinación con otro celular aislado.

## Evidencia

[Captura del estado sincronizado](preparacion-entregas-parciales-simulador.png). La captura proviene del simulador Chromium y no representa validación en hardware.
