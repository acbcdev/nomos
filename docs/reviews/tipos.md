# Tipos

- [x] **Casts `as X[]` que esconden `database.types`** — `src/sales/use-sales.ts:L259-L260`, `src/sales/use-sales.ts:L275`, `src/sales/use-sales.ts:L296-L303` (26 en este archivo, 65 en `src/`)
  **Por qué:** el cast sobre `data` de Supabase silencia cualquier diferencia entre la consulta y el tipo de la app; si cambia una columna, TypeScript no avisa.
  **Para qué:** que un cambio de esquema rompa en compilación. Propuesta: derivar los tipos de `Tables<"…">` o mapear con una función tipada por tabla.
  Resuelto: la copia del negocio viene tipada por tabla (`src/sync/read-business.ts:L41-L43`) y `use-sales.ts` ya no castea filas; quedan casts de columnas JSON (`areas`, `payment_methods`).

- [ ] **`PendingOperation` no liga `type` con `data`** — `src/sync/outbox.ts:L128-L142`
  **Por qué:** `data` es la unión de todos los datos posibles, así que revisar `type` no dice nada de `data` y cada lector castea: `src/sales/apply-operation.ts` (8 casts), `src/expenses/expense-views.ts:L147`, `L209`, `L211`, y el mismo ayudante `operation.data as Operations[Type]` copiado en `src/notes/notes-view.ts:L7`, `src/scheduled-orders/orders-view.ts:L12` y `src/inventory/inventory-view.ts:L8`. Un campo renombrado en `Operations` no rompe la compilación en esos lectores.
  **Para qué:** que `if (op.type === "item.add")` ya dé `op.data` tipado. Propuesta: definirla como unión discriminada, igual que `NewOperation`, y quitar los casts módulo por módulo; obliga a tocar 4 pruebas de otros módulos que arman operaciones separando `type` y `data`, por eso no se hizo aquí.
