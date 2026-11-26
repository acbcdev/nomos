# Evidencia — Ticket 20

**Entorno:** Chromium de Playwright y Supabase local; negocio con Notas habilitado y Pedidos, Gastos e Inventario desactivados.

**Pruebas:** `pnpm test:backend` valida apuntes idempotentes, autor, recetas versionadas y que no se requiere Inventario. La suite E2E de Playwright ejecutó el recorrido de Notas: apunte, receta sin rendimiento y edición conservada como v2.

**Resultado:** Los apuntes guardan autor y fecha; las recetas guardan cantidades y unidades. Editar crea otra versión. La UI declara que la receta no crea producción, gasto, reserva ni consumo. Evidencia generada con simulador; no sustituye pruebas de hardware.

![Notas y receta versionada](notas-y-receta-versionada.png)
