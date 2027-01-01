# UI

- [ ] **Clases de alto en el diálogo de inventario sin efecto** — `src/inventory/Inventory.tsx:L296`
  **Por qué:** `src/index.css:L614-L619` define `max-height` y `overflow-y` para todos los diálogos fuera de `@layer`, así que gana sobre `max-h-[85vh] overflow-y-auto` de Tailwind; las clases sugieren un alto que nunca se aplica.
  **Para qué:** un solo lugar que decida el alto de los diálogos. Propuesta: quitar las dos clases.

- [ ] **Mover un área solo se puede arrastrando** — `src/business/business-tables.tsx:L195-L239`
  **Por qué:** `shiftArea` solo se alcanza desde el arrastre con puntero; con teclado, lector de pantalla o un dedo que no puede arrastrar no hay forma de mover un área, aunque las mesas sí se mueven tocando una casilla.
  **Para qué:** que todo lo del plano se pueda hacer tocando (WCAG 2.5.7). Propuesta: con un área seleccionada en "Mover", flechas en pantalla y de teclado que llamen `shiftArea` de a una casilla.
