# Bugs

- [x] **Gasto guardado se muestra como error si falla la sincronización** — `src/expenses/ExpensesPanel.tsx:L154-L166`
  **Por qué:** el borrador ya estaba en el celular y el formulario vacío, pero el error de `syncDraft` subía a `run` y salía como fallo; quien lo ve vuelve a registrar el gasto y queda duplicado.
  **Para qué:** que un fallo de red después de guardar diga "Pendiente de sincronizar", igual que sin conexión, y el gasto se suba después con su mismo `operationId`.
