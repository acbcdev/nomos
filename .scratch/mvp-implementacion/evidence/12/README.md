# Evidencia 12: conciliar reembolsos entre celulares

## Configuración y pasos

- Dos contextos Chromium con el mismo negocio, dos celulares autorizados y una caja compartida.
- Crear una cuenta con tres unidades, cobrarla y abrir el mismo recibo desde ambos celulares.
- En aislamiento, registrar una unidad devuelta en cada celular; reconectar y sincronizar manualmente ambos.
- En Ventas, comparar actor, celular, importe y horas de operación y recepción; marcar uno de los registros como duplicado.
- Repetir el caso en backend con la decisión «dos devoluciones físicas».
- Dejar un retiro sin sincronizar en el segundo celular; declararlo perdido, terminar el primero y cerrar la caja con motivo. Consultar el cierre pendiente y declarar las operaciones irrecuperables con motivo.

## Esperado y observado

- Ambos reembolsos originales permanecen en recibo e historial; la decisión queda asociada al cobro con responsable, permiso y motivo.
- El duplicado elegido aparece en el historial como excluido del saldo esperado; dos devoluciones físicas conservan ambos importes.
- No se puede resolver solo con `operations.review`: la persona necesita también `cash.collect`.
- Sin conciliar un conflicto entre celulares, el servidor bloquea el cierre de caja.
- El cierre ignora al participante declarado perdido solo si quedan terminados los celulares vigentes y la persona registra un motivo; lo marca incompleto y conserva la diferencia y el dispositivo pendiente.
- Resolver como irrecuperable exige `operations.review`, conserva historial y no reconstruye el movimiento offline que quedó en el almacenamiento del celular. Si el mismo identificador de celular vuelve a autorizarse, la caja reabre su revisión y ya no admite otra declaración irrecuperable hasta revisar las operaciones recuperadas.

Observado en simulación Chromium y Supabase local. Capturas: [revisión de reembolso duplicado](revision-reembolso-duplicado.png), [cierre incompleto por celular perdido](cierre-pendiente-celular-perdido.png). No se usaron teléfonos físicos.

## Verificación

- `pnpm backend:reset && pnpm test:backend`: 9/9 pruebas backend aprobadas, incluida la reapertura tras reautorizar el celular perdido.
- `pnpm typecheck`: aprobado.
- `pnpm exec playwright test e2e/refund-review.spec.ts e2e/business-setup.spec.ts --project=chromium`: 2/2 recorridos aprobados.

La suite completa de regresión queda para el cierre del conjunto pendiente.
