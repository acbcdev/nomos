# Módulos

- [x] **`use-sales.ts` concentra toda la pantalla de ventas** — `src/sales/use-sales.ts:L1-L1755`
  **Por qué:** 1.755 líneas y 34 `useState` (caja, cuentas, mesas, revisiones, recibo, sincronización) en un solo hook; cualquier cambio toca todo y es difícil probar una parte sola.
  **Para qué:** módulos profundos con una interfaz chica. Propuesta: `useCashRegister`, `useAccounts`, `useSalesReviews` y `useSalesSync`, cada uno con su estado y sus pruebas, y `useSales` solo los compone.
  Resuelto en `9ec2b18`: `use-sales.ts` quedó en 107 líneas y el estado compartido en `src/sales/use-sales-core.ts`.
