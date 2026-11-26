# Evidencia — Ticket 19

**Entorno:** Chromium de Playwright y Supabase local; negocio con Inventario y Gastos habilitados y Pedidos apagado.

**Prueba:** `pnpm test:e2e --project=chromium e2e/expense-inventory-link.spec.ts` crea una entrada de harina y un gasto, luego los vincula desde la pantalla de Gastos. El flujo de Inventario también ofrece la misma acción. `pnpm test:backend` reintenta el vínculo por RPC y confirma que queda una sola relación con cantidad e importe originales.

**Resultado:** el gasto sigue siendo un gasto y la entrada sigue siendo una entrada. El enlace no altera existencias ni caja. Vincular requiere los dos permisos y ambos módulos activos.

![Gasto y entrada vinculados](gasto-entrada-vinculados.png)
