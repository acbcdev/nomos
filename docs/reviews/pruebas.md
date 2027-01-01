# Pruebas

- [x] **La lógica del plano no tenía pruebas propias** — `src/business/floor-model.ts:L68-L187`
  **Por qué:** `readFloor` (áreas antiguas), `shiftArea`, `paint`, `anchor` y los nombres repetidos solo se probaban de paso desde la pantalla; un error en las casillas o en el desplazamiento de mesas no señalaba la función culpable.
  **Para qué:** poder cambiar el modelo del plano con confianza. Resuelto: `src/business/floor-model.test.ts` con 8 casos.
