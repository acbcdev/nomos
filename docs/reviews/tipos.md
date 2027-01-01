# Tipos

- [ ] **Casts `as X[]` que esconden `database.types`** — `src/sales/use-sales.ts:L259-L260`, `src/sales/use-sales.ts:L275`, `src/sales/use-sales.ts:L296-L303` (26 en este archivo, 65 en `src/`)
  **Por qué:** el cast sobre `data` de Supabase silencia cualquier diferencia entre la consulta y el tipo de la app; si cambia una columna, TypeScript no avisa.
  **Para qué:** que un cambio de esquema rompa en compilación. Propuesta: derivar los tipos de `Tables<"…">` o mapear con una función tipada por tabla.

- [x] **`floor.save` decía que toda mesa tiene área y casilla** — `src/sync/outbox.ts:L23-L35`
  **Por qué:** el tipo pedía `area: string`, `col: number` y `row: number`, pero una mesa sin ubicar manda `null`; por eso `src/business/business-tables.tsx` y `src/sales/use-sales.ts` usaban `as string` y `null as unknown as string`, y TypeScript no avisaba si alguien mandaba `undefined`.
  **Para qué:** que el tipo diga lo que acepta el servidor (la restricción de `public.tables` permite los tres nulos juntos). Resuelto: tipos `string | null` / `number | null` y sin casts.
