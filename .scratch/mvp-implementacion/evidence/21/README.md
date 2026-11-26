# Evidencia — Ticket 21

**Entorno:** Chromium de Playwright y Supabase local; negocio en USD, con Inventario y Notas habilitados y Pedidos apagado.

**Pruebas:** `pnpm exec vitest run src/notes/recipe-costs.test.ts` cubre compra compatible, unidad incompatible, datos ausentes, precio manual y precisión de importes grandes. `pnpm test:backend` valida la consulta autorizada de precios de compra. `pnpm exec playwright test e2e/recipe-costs.spec.ts --project=chromium` registra compra de 2 kg de harina por 3.500 unidades menores y estima el costo de 100 g.

**Resultado:** El costo estimado de ingrediente es 175 unidades menores (USD 1,75); precios restringidos requieren el permiso «Consultar costos». Los cálculos conservan fracciones enteras y solo redondean el total; un precio manual puede reemplazar el precio reciente aunque el ingrediente esté vinculado. Prueba con simulador, no sustituye validación física.

![Costo estimado por compra reciente](costo-estimado-compra-reciente.png)
