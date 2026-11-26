# Evidencia — Ticket 17 (parcial)

**Entorno:** Chromium de Playwright, backend Supabase local, negocio con solo Gastos habilitado, USD/en-US; el simulador se desconecta y vuelve a conectar.

**Prueba:** `pnpm test:e2e --project=chromium e2e/expenses.spec.ts` crea gasto y PDF sintético offline, lo conserva al recargar ya conectado y sincroniza manualmente. `pnpm test:backend` verifica permiso de dispositivo, módulo activo, día operacional, idempotencia y rechazo de un reintento con datos distintos.

**Resultado observado:** el gasto queda como pendiente hasta completar el RPC; el comprobante solo se muestra en nube tras cargarse; reintentar conserva una fila y una ruta privada.

**Cobro desde caja:** la prueba backend crea un gasto vinculado a la caja abierta, reintenta el mismo identificador y comprueba que el esperado de caja disminuye una sola vez. La interfaz solo ofrece esa opción con caja abierta y permiso `cash.collect`.

![Gasto con comprobante sincronizado](gastos-sincronizados-simulador.png)
