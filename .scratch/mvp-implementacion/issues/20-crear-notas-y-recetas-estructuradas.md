# 20: Crear notas y recetas estructuradas

**What to build:** Escribir apuntes y recetas en Notas mediante controles directos, reutilizando ingredientes conocidos sin convertir el contenido en producción o movimientos de existencias.

**Blocked by:** [18: Registrar compras y existencias independientes](18-registrar-compras-y-existencias-independientes.md).

**Status:** resolved

**Etapa:** 4. Existencias y costos.

## Criterios de aceptación

- [ ] Crear y consultar apuntes generales con autor y fecha; no añadir tareas ni recordatorios.
- [ ] Crear Receta con formato fijo de ingredientes, cantidades y unidades; buscar, seleccionar o crear ingredientes con permiso.
- [ ] Una descripción distinta o nombre parecido no vincula ingredientes automáticamente; las sugerencias requieren revisión.
- [ ] Permitir cantidad resultante opcional para referencia y costos; exigirla solo al vincular la receta al control de ingredientes del producto.
- [ ] Guardar recetas incompletas mostrando los datos ausentes; no exigir rendimiento ni conteo al pan vendido por importe sin control.
- [ ] Crear, editar, consultar o calcular una receta no registra producción, gasto, reserva ni consumo.
- [ ] Notas funciona sin Pedidos, Gastos o Inventario habilitados; reutiliza los ingredientes conocidos y no exige registrar existencias.
- [ ] Crear o editar recetas exige Notas habilitado y los permisos aplicables; conservar acceso permitido a historial.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Módulos y dependencias](../../mvp/issues/01-modulos-y-dependencias.md).
- [Productos, recetas y producción](../../mvp/issues/03-productos-recetas-y-produccion.md).
- [Cantidades, unidades y recetas](../../mvp/issues/12-cantidades-unidades-y-recetas.md).

## Answer

Notas permite guardar apuntes con autor y fecha y recetas con ingredientes explícitos, cantidades, unidades y versiones históricas. La ruta funciona con Pedidos, Gastos e Inventario desactivados; las recetas son referencia y no crean producción ni movimientos. Backend y E2E en Chromium: [evidencia del ticket 20](../evidence/20/README.md). La simulación no acredita dispositivos físicos.
