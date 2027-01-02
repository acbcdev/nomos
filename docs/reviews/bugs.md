# Bugs

- [x] **Gasto guardado se muestra como error sin decir que quedó guardado** — `src/expenses/ExpensesPanel.tsx`, `submit`
  **Por qué:** el borrador ya estaba en el celular y el formulario vacío, pero el fallo de `syncDraft` salía como un error cualquiera; quien lo ve vuelve a registrar el gasto y queda duplicado.
  **Para qué:** que el aviso diga que el gasto quedó guardado, que no se registre de nuevo y por qué no sincronizó (sin red, caja cerrada, permiso revocado).

- [x] **Un gasto rechazado bloquea la sincronización de los siguientes** — `src/expenses/expense-views.ts`, `syncDrafts`
  **Por qué:** "Sincronizar ahora" se detenía en el primer fallo, así que los gastos registrados después nunca se intentaban.
  **Para qué:** intentar todos los pendientes e informar cuántos fallaron y el primer motivo.

- [x] **Sin red, la persona lee "TypeError: Failed to fetch"** — `src/sync/outbox.ts:L167`, `src/sync/outbox.ts:L211`, `src/sync/outbox.ts:L226`, `src/sync/read-business.ts:L67`
  **Por qué:** cuando la petición no llega al servidor, Supabase no lanza: devuelve `status: 0` con el mensaje del navegador ("TypeError: Failed to fetch" en Chrome, "Load failed" en Safari). Ese texto salía tal cual en Inicio ("Guardado en este celular, sin enviar: TypeError: Failed to fetch") y en cada guardado de Configuración que usa `applyNow`.
  **Para qué:** que diga "Sin conexión con el servidor." y la persona sepa que es la red y no su dato. Resuelto con `reasonOf` en `src/sync/failure.ts:L1-L7`, con pruebas en `outbox.test.ts` y `read-business.test.ts`.

- [x] **Una fila agregada desde otro celular durante la lectura aparece dos veces en la copia** — `src/sync/read-business.ts:L52-L72`
  **Por qué:** `readAll` pide páginas de 1.000 por posición y ordena por `id`, que es un UUID al azar. Si otro celular registra algo mientras se lee una tabla de más de 1.000 filas (ventas, líneas, pagos y `operations` pasan ese tamaño pronto) y su id cae antes del corte, la página siguiente empieza con una fila ya leída: un pago o una línea contados dos veces en los totales hasta la próxima lectura.
  **Para qué:** que la copia tenga cada fila una sola vez. Resuelto guardando las filas por su clave (las columnas de `tables`); la fila nueva llega en la lectura siguiente. Prueba que falla sin el arreglo en `read-business.test.ts`.

- [ ] **Lo rechazado se reenvía solo en cada sincronización, aunque la pantalla lo da por perdido** — `src/sync/outbox.ts:L215-L227`, `src/sales/sales-pending.tsx:L28-L41`
  **Por qué:** `send` filtra solo `!item.sent`, así que una operación con `error` vuelve a intentarse cada vez, con su hora original, mientras "Por resolver" dice "No se pudo guardar en el negocio" y solo ofrece Descartar. Si el motivo desaparece (le dan el permiso, se cierra la caja que estaba abierta), entra sola horas después; si la persona ya la registró de nuevo a mano, queda duplicada (por ejemplo un cobro).
  **Para qué:** que lo rechazado espere a la persona. Propuesta: que `send` salte lo que tiene `error` y "Por resolver" ofrezca Reintentar (borra el `error`) junto a Descartar. Cambia el comportamiento, por eso no se tocó.
