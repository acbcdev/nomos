# Evidencia — Ticket 18

**Entorno:** Chromium de Playwright y Supabase local. Solo Inventario está habilitado; Pedidos y Gastos están apagados.

**Prueba:** `pnpm test:e2e --project=chromium e2e/inventory.spec.ts` crea un ingrediente, registra dos paquetes de 1 kg a un precio total y luego guarda otra compra offline con contenido desconocido, recarga y sincroniza manualmente.

**Backend:** `pnpm test:backend` comprueba conversión, idempotencia, rechazo de unidades incompatibles y que «dos paquetes» sin contenido no altera el saldo.

**Resultado observado:** 2000 g se convierten desde 2 kg; los paquetes sin contenido guardan el importe de compra, quedan explícitamente incompletos y no alteran saldo ni calculan costo unitario.

**Presentaciones:** guardar «Saco de 1 kg» en el negocio y reutilizarlo en la compra siguiente. Backend verifica que un nombre repetido actualiza el contenido explícito, no crea otro preset, y rechaza conversiones incompatibles.

![Compra con contenido explícito](compra-con-contenido-explicito.png)
