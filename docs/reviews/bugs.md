# Bugs

- [x] **Gasto guardado se muestra como error sin decir que quedó guardado** — `src/expenses/ExpensesPanel.tsx`, `submit`
  **Por qué:** el borrador ya estaba en el celular y el formulario vacío, pero el fallo de `syncDraft` salía como un error cualquiera; quien lo ve vuelve a registrar el gasto y queda duplicado.
  **Para qué:** que el aviso diga que el gasto quedó guardado, que no se registre de nuevo y por qué no sincronizó (sin red, caja cerrada, permiso revocado).

- [x] **Un gasto rechazado bloquea la sincronización de los siguientes** — `src/expenses/expense-views.ts`, `syncDrafts`
  **Por qué:** "Sincronizar ahora" se detenía en el primer fallo, así que los gastos registrados después nunca se intentaban.
  **Para qué:** intentar todos los pendientes e informar cuántos fallaron y el primer motivo.
