# Evidencia 10 — Correcciones y reembolsos

## Entorno

- macOS, Node 24.16.0, pnpm 12.16.1
- Vite 8.3.8, Supabase CLI 3.4.0, Playwright 1.65.1
- Chromium de escritorio; Supabase local

## Reproducir

1. Ejecutar `pnpm backend:reset && pnpm test:backend`.
2. Ejecutar `pnpm test:e2e e2e/business-setup.spec.ts --project=chromium`.
3. En configuración, elegir reembolsos totales y por productos/cantidades. Vender una línea por importe, cobrar, devolverla íntegra, corregir el efectivo recibido y cancelar el producto pagado con su motivo.
4. Abrir la copia local de otro cobro pagado, simular desconexión, reembolsarlo y sincronizar. La interfaz advierte que otro celular puede tener un reembolso no sincronizado.

## Resultado esperado y observado

- El backend conserva el pago original. Una corrección agrega una anotación y no genera salida de caja; un reembolso crea una salida vinculada al cobro y a la caja abierta. Reembolso, corrección y cancelación identifican responsable, permiso y celular.
- Reembolsos respetan modo configurado, motivo, permiso, cantidad por cobrar y reintentos idempotentes. «2000 de pan» se devuelve como línea de importe sin inventar unidades. Los reembolsos de varios celulares se marcan para revisión; la resolución humana la implementa el ticket 12.
- Cada corrección, reembolso y cancelación conserva hora registrada al operar y hora de recepción del servidor.
- Un producto pagado no se cancela antes de reembolsar el total correspondiente. La configuración deshabilitada rechaza y explica esa condición.
- Pruebas backend: 9 aprobadas. E2E de escritorio Chromium: venta, reembolso, corrección, cancelación y reembolso offline sincronizado aprobados.

## Captura

- [Corrección, reembolso y cancelación](correccion-reembolso.png)

El aislamiento se simula en Chromium. No se atribuyen resultados a dispositivos físicos.
