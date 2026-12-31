# Tipos

- [ ] **Casts `as X[]` que esconden `database.types`** — `src/sales/use-sales.ts:L259-L260`, `src/sales/use-sales.ts:L275`, `src/sales/use-sales.ts:L296-L303` (26 en este archivo, 62 en `src/`)
  **Por qué:** el cast sobre `data` de Supabase silencia cualquier diferencia entre la consulta y el tipo de la app; si cambia una columna, TypeScript no avisa.
  **Para qué:** que un cambio de esquema rompa en compilación. Propuesta: derivar los tipos de `Tables<"…">` o mapear con una función tipada por tabla.
