# UI

- [x] **Historial de inventario sin alto máximo ni scroll** — `src/inventory/InventoryHistory.tsx:L60`
  **Por qué:** con muchos movimientos el diálogo crecía más que la pantalla y el final (y el botón de cerrar en móvil) quedaba fuera de vista.
  **Para qué:** poder recorrer todo el historial; mismo `max-h-[85vh] overflow-y-auto` que el diálogo de `src/inventory/Inventory.tsx:L296`.
