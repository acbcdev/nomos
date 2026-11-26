# Evidencia — Ticket 16

**Resultado:** dos cobros conservados como eventos distintos; la segunda operación offline queda en revisión y la persona puede registrar la segunda entrada de caja sin reembolso automático.

**Entorno:** Playwright Chromium; dos contextos aislados que representan Simulador A y Simulador B; backend Supabase local; USD, formato `en-US`, cobro exacto.

**Pasos reproducibles:** ejecutar `pnpm test:e2e --project=chromium e2e/account-payment-conflicts.spec.ts`. El primer celular cobra conectado; el segundo conserva cuenta y productos, registra el segundo cobro sin conexión y sincroniza manualmente. La persona confirma que recibió ambos importes.

**Resultado observado:** el conflicto aparece en «Conflictos de cobro por cuenta». Resolverlo como dos cobros físicos añade una única entrada de USD 1.00 a caja y conserva ambos registros. La prueba backend cubre además el bloqueo del reembolso durante la revisión, la deduplicación y la resolución como reintento.

**Límite:** los navegadores simulan conectividad y celulares; no sustituyen validación física.

![Conciliación de dos cobros en simuladores](conciliacion-de-dos-cobros-simuladores.png)
