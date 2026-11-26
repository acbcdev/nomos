# Evidencia — Ticket 23

**Entorno:** Supabase local, Chromium/Playwright como simulador, negocio USD con Pedidos, Mesas, Inventario y Notas configurables.

**Recorridos de interfaz:** `pnpm check` ejecutó los recorridos de receta en Chromium, Pixel 7 y WebKit móvil. En cada perfil se creó una receta de 100 g para tres cafés, se vinculó al producto, se desactivó Notas, se sincronizó la configuración y se confirmó que el pedido aún reserva y consume la receta al prepararlo. Captura: [receta consumida en el simulador](receta-consumida-en-simulador.png).

**Reglas backend:** `pnpm test:backend` incluye `recipe sales keep their accepted recipe version and consume exact ingredient totals`. El mismo ensayo desactiva Notas y conserva el consumo de una receta existente; luego crea una versión nueva, agrega otra cantidad a la misma cuenta, separa una unidad a otra cuenta y comprueba que el total consumido sigue exactamente las proporciones históricas.

**Resultado:** cada línea conserva la receta y versión aceptadas; cambios posteriores no recalculan pedidos anteriores. Las reservas de recetas se trasladan con la separación de cuentas sin duplicar cupos. Los tres perfiles son emulaciones de navegador, no dispositivos físicos.
