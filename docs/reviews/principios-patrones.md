# Principios y patrones

- [x] **Bloque `setWorking` / `attempt` / `setError` repetido 16 veces** — `src/sales/use-sales.ts:L592-L632`, `src/sales/use-sales.ts:L666-L698`, `src/sales/use-sales.ts:L744-L802` (y 13 más)
  **Por qué:** cada acción repite encender `working`, limpiar el error, envolver en `attempt`, armar el mensaje y apagar `working`; olvidar una rama deja el botón trabado.
  **Para qué:** un solo `runAction(label, fn)` como el `run` de `src/expenses/Expenses.tsx:L298-L305`, así cada acción solo dice qué hace.
  Resuelto: un solo `perform` en `src/sales/use-sales-core.ts:L51-L60`.

- [x] **Tres clientes de Supabase en la misma página** — `src/backend/client.ts:L11-L39` (llamado en `src/sync/use-business.ts:L18`, `src/business/business-setup.tsx:L27`, `src/access/access-page.tsx:L7`)
  **Por qué:** `main.tsx` importa todas las pantallas, así que cada página creaba tres clientes sobre la misma sesión guardada: Supabase avisa "Multiple GoTrueClient instances detected", los tres renuevan el token por su cuenta y cada uno registra su propio `online` que cambia o cierra la sesión pendiente al mismo tiempo.
  **Para qué:** una sola sesión que se renueva y se cambia una vez. Resuelto: `createBackendClient` devuelve el mismo cliente para el mismo proyecto. Prueba en `src/backend/client.test.ts`.
