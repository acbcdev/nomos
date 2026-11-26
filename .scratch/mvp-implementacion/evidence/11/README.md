# Evidencia 11 — Movimientos y cierre de caja

## Entorno

- macOS, Node 24.16.0, pnpm 12.16.1
- Vite 8.3.8, Supabase CLI 3.4.0, Playwright 1.65.1
- Chromium de escritorio como simulador; Supabase local

## Reproducir

1. Ejecutar `pnpm backend:reset`, `pnpm test:backend` y `pnpm check`.
2. Ejecutar `pnpm test:e2e e2e/business-setup.spec.ts --project=chromium`.
3. Abrir caja con fondo de $10.00, cobrar y reembolsar una venta, y conservar una cuenta pendiente.
4. Simular desconexión, registrar una entrada de $2.00 y sincronizar manualmente. Registrar después una salida de $1.00.
5. Terminar el registro de este celular y cerrar contando $11.00. Abrir la caja siguiente con fondo cero y cobrar la cuenta pendiente.

## Resultado esperado y observado

- El esperado suma fondo inicial, pagos netos de cambio y entradas, y resta reembolsos y salidas; los reintentos conservan un movimiento.
- La caja muestra el estado parcial mientras un celular puede operar. El cierre espera que todos terminen y sincronicen, y registra esperado, contado y diferencia. Otro celular autorizado puede cerrar.
- El historial muestra responsable, dispositivo y permiso (`cash.collect`) de cada movimiento. Un celular que terminó no puede volver a registrarlos.
- Cerrar conserva cuentas sin cobrar; el pago posterior queda asociado a la caja nueva. No se usa el cierre para ajustar ventas.
- La revisión temporal se activa cuando la hora informada difiere en más de cinco minutos de la hora recibida por servidor, o antecede la apertura por más de cinco minutos. El cierre queda bloqueado hasta revisión; el ticket 12 gestiona esa revisión.
- `pnpm test:backend`: 9 pruebas aprobadas. `pnpm check`: 13 pruebas Vitest y 27 E2E aprobadas; tres E2E omitidas por configuración. La E2E de caja aprobó en Chromium.

## Captura

- [Caja cerrada y cuenta pendiente en el siguiente turno](cierre-con-movimientos.png)

La desconexión y los tamaños móviles se simulan en Chromium; no se atribuyen resultados a dispositivos físicos.
