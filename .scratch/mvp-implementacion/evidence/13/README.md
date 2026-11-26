# Evidencia 13: reglas sensibles y revisión de horas

## Configuración y pasos

- Preparar un celular autorizado; intentar cambiar módulos antes de que confirme la revisión actual.
- Revisar la lista de celulares pendientes, aceptar una operación de caja con hora diez minutos anterior a la recepción y consultar su historial.
- En backend, comprobar marcas de zona horaria/jornada en la operación, el bloqueo de cierre mientras haya horas dudosas, el cambio de zona futura sin reclasificar hechos anteriores y la barrera compartida de configuración con la autorización de celulares serializada.

## Esperado y observado

- La interfaz identifica el celular pendiente por nombre y no activa la nueva configuración.
- Desactivar Pedidos requiere terminar caja y cuentas abiertas; tras el cambio, la interfaz deja el historial consultable y el backend bloquea nuevas escrituras.
- Diferencias superiores a cinco minutos o una operación recibida después del cierre real de su jornada requieren aceptar o corregir con motivo y permiso `operations.review`; el historial conserva ambos instantes. La prueba de backend cubre una operación recibida un minuto después del cierre, aunque su desviación sea menor a cinco minutos.
- El cierre sigue bloqueado hasta resolver las horas dudosas. La operación histórica conserva zona y comienzo de jornada capturados al registrarse.

Capturas: [cambio sensible pendiente](cambio-sensible-pendiente.png) y [hora revisada](hora-revisada.png). Validación automatizada en Chromium; no se usaron teléfonos físicos.

## Verificación

- `pnpm backend:reset && pnpm test:backend`: 10/10 pruebas backend aprobadas, incluida la operación recibida tras el cierre real y el bloqueo de escrituras con Pedidos desactivado.
- `pnpm typecheck`: aprobado.
- `pnpm exec playwright test e2e/refund-review.spec.ts e2e/business-setup.spec.ts --project=chromium`: 2/2 recorridos aprobados.

La suite completa de regresión queda para el cierre del conjunto pendiente.
