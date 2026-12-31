# Principios y patrones

- [ ] **Bloque `setWorking` / `attempt` / `setError` repetido 16 veces** — `src/sales/use-sales.ts:L592-L632`, `src/sales/use-sales.ts:L666-L698`, `src/sales/use-sales.ts:L744-L802` (y 13 más)
  **Por qué:** cada acción repite encender `working`, limpiar el error, envolver en `attempt`, armar el mensaje y apagar `working`; olvidar una rama deja el botón trabado.
  **Para qué:** un solo `runAction(label, fn)` como el `run` de `src/expenses/Expenses.tsx:L298-L305`, así cada acción solo dice qué hace.
