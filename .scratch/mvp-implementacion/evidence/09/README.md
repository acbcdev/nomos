# Evidencia 09 — Venta completa sin Mesas ni Inventario

## Entorno

- macOS, Node 24.16.0, pnpm 12.16.1
- Vite 8.3.8, Supabase CLI 3.4.0, Playwright 1.65.1
- Chromium de escritorio; Supabase local

## Reproducir

1. Ejecutar `pnpm backend:reset` y `pnpm test:backend`.
2. Ejecutar `pnpm test:e2e e2e/business-setup.spec.ts --project=chromium`.
3. La prueba crea un negocio, configura catálogo y una cuenta con pago exacto. Después abre la caja y cobra una venta conectada.
4. Playwright desconecta la red, abre una segunda cuenta, registra un producto por importe y cobra. El recibo debe decir «Cobrado · pendiente de sincronizar» y la cola debe indicar tres operaciones.
5. Recargar la página sin conexión. La PWA debe recuperar el recibo y las tres operaciones desde IndexedDB.
6. Restablecer conexión y pulsar «Sincronizar ahora». Debe terminar la sincronización y cambiar el recibo a «Cobrado».

## Resultado esperado y observado

- El backend permite el cobro exacto, calcula cambio, bloquea pagos insuficientes, conserva el vínculo de cuentas y no duplica un pago al reintentar el mismo ID.
- Para cobro antes de entregar, un producto pendiente no se puede marcar entregado hasta cobrar. Para cobro después de entregar, una cuenta con productos pendientes no se puede cobrar.
- La prueba terminó correctamente: recibo pendiente y tres operaciones sobrevivieron a la recarga offline; la sincronización manual completó cuenta, producto y pago.
- `pnpm check`: lint, tipos, 13 pruebas Vitest, compilación y 27 E2E aprobados; tres pruebas se omiten según la matriz de proyectos.

## Capturas

- [Venta offline pendiente](venta-offline-pendiente.png)
- [Venta sincronizada](venta-sincronizada.png)

La pérdida de red es simulada en Chromium. No se atribuyen resultados a dispositivos físicos.
