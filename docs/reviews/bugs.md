# Bugs

- [x] **Gasto guardado se muestra como error sin decir que quedó guardado** — `src/expenses/ExpensesPanel.tsx`, `submit`
  **Por qué:** el borrador ya estaba en el celular y el formulario vacío, pero el fallo de `syncDraft` salía como un error cualquiera; quien lo ve vuelve a registrar el gasto y queda duplicado.
  **Para qué:** que el aviso diga que el gasto quedó guardado, que no se registre de nuevo y por qué no sincronizó (sin red, caja cerrada, permiso revocado).

- [x] **Un gasto rechazado bloquea la sincronización de los siguientes** — `src/expenses/expense-views.ts`, `syncDrafts`
  **Por qué:** "Sincronizar ahora" se detenía en el primer fallo, así que los gastos registrados después nunca se intentaban.
  **Para qué:** intentar todos los pendientes e informar cuántos fallaron y el primer motivo.

- [x] **El plano vuelve atrás sin decir por qué cuando el servidor rechaza un cambio** — `src/business/business-tables.tsx:L117-L121`
  **Por qué:** el rechazo (por ejemplo "La mesa tiene cuentas abiertas" al quitar una mesa o eliminar un área) iba al aviso general del final de la página, debajo de Equipo y Catálogo, mientras el plano volvía a lo guardado; parecía que el botón no hizo nada. El aviso "Plano actualizado." del cambio anterior seguía visible.
  **Para qué:** que el motivo salga en la barra del plano, donde está quien lo editó. Resuelto: el rechazo va al mensaje del plano, el aviso anterior se limpia al guardar y una prueba lo cubre.

- [ ] **Cada cambio del plano recarga el negocio entero y reinicia los formularios de Negocio y Cobros** — `src/business/business-setup.tsx:L190-L200`, `src/business/business-setup.tsx:L257`, `src/business/business-setup.tsx:L265`
  **Por qué:** cada toque en el plano es un guardado; `perform` llama `reload()`, que lee todas las tablas del negocio con su historial (`src/sync/read-business.ts:L67-L82`), y `loads` cambia la `key` de `BusinessSettings` y `PaymentSettingsCard`. Sus campos usan `defaultValue`, así que un nombre o una zona horaria escritos sin guardar se pierden al dar forma a un área.
  **Para qué:** que editar el plano no borre lo escrito en otra sección ni descargue todo el historial por casilla. Propuesta: que cada sección refresque solo lo suyo (el plano ya tiene `onTablesChange`/`onAreasChange`, hoy vacíos en `src/business/business-setup.tsx:L281-L282`) y que la `key` cambie solo con los datos de ese formulario.
