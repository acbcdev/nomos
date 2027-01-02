# UI

- [x] **Clases de alto en el diálogo de inventario sin efecto** — `src/inventory/Inventory.tsx:L296`
  **Por qué:** `src/index.css:L614-L619` define `max-height` y `overflow-y` para todos los diálogos fuera de `@layer`, así que gana sobre `max-h-[85vh] overflow-y-auto` de Tailwind; las clases sugieren un alto que nunca se aplica.
  **Para qué:** un solo lugar que decida el alto de los diálogos. Propuesta: quitar las dos clases.
  Resuelto: la pantalla pasó a `src/inventory/` en kebab-case y ningún diálogo usa ya `max-h-[85vh]`.
