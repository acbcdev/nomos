# Evidencia — Ticket 17

**Entorno:** Chromium escritorio, Chromium móvil y WebKit móvil de Playwright; backend Supabase local, negocio con solo Gastos habilitado, USD/en-US; cada simulador se desconecta y vuelve a conectar.

**Prueba:** `pnpm exec playwright test e2e/expenses.spec.ts --project=chromium --project=chromium-mobile --project=webkit-mobile --workers=1` crea gasto y PDF sintético offline, lo conserva al recargar y sincroniza manualmente en los tres perfiles. `pnpm test:backend` verifica permiso de dispositivo, módulo activo, día operacional, idempotencia y rechazo de un reintento con datos distintos.

**Resultado observado:** el gasto queda como pendiente hasta completar el RPC; el comprobante solo se muestra en nube tras cargarse; reintentar conserva una fila y una ruta privada.

El recorrido WebKit móvil detectó que este `Blob` no se guardaba en IndexedDB. El borrador ahora conserva metadatos y bytes en `ArrayBuffer`, y la aplicación reconstruye el `Blob` al sincronizar. La prueba cubre la persistencia offline tras recargar y la carga privada; el test unitario verifica los bytes recuperados de Dexie. Un borrador histórico con `Blob` sigue aceptado por la ruta de sincronización.

**Cobro desde caja:** la prueba backend crea un gasto vinculado a la caja abierta, reintenta el mismo identificador y comprueba que el esperado de caja disminuye una sola vez. La interfaz solo ofrece esa opción con caja abierta y permiso `cash.collect`.

![Gasto con comprobante sincronizado](gastos-sincronizados-simulador.png)
