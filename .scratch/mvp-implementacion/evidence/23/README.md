# Evidencia — Ticket 23

**Entorno:** Supabase local, Chromium/Playwright como simulador, negocio USD con Pedidos, Mesas, Inventario y Notas configurables.

**Recorridos de interfaz:** `pnpm exec playwright test e2e/controlled-inventory.spec.ts e2e/recipe-consumption.spec.ts e2e/inventory-exceptions.spec.ts --project=chromium --project=chromium-mobile --project=webkit-mobile` — 9 de 9 recorridos pasaron. En cada perfil se creó una receta de 100 g para tres cafés, se vinculó al producto, se asignó harina al celular simulado, se reservaron tres cafés y se consumió la receta al prepararlos. Captura: [receta consumida en el simulador](receta-consumida-en-simulador.png).

**Reglas backend:** `pnpm test:backend` incluye `recipe sales keep their accepted recipe version and consume exact ingredient totals`. El mismo ensayo desactiva Notas y conserva el consumo de una receta existente; luego crea una versión nueva, agrega otra cantidad a la misma cuenta, separa una unidad a otra cuenta y comprueba que el total consumido sigue exactamente las proporciones históricas.

**Resultado:** cada línea conserva la receta y versión aceptadas; cambios posteriores no recalculan pedidos anteriores. Las reservas de recetas se trasladan con la separación de cuentas sin duplicar cupos. Los tres perfiles son emulaciones de navegador, no dispositivos físicos.
