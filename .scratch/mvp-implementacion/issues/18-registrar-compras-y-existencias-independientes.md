# 18: Registrar compras y existencias independientes

**What to build:** Registrar compras, ingredientes y entradas de productos terminados desde Inventario, con cantidades comprensibles y equivalencias explícitas, sin exigir Pedidos ni Gastos.

**Blocked by:** [16: Conciliar cuentas compartidas entre celulares](16-conciliar-cuentas-compartidas-entre-celulares.md).

**Status:** resolved

**Etapa:** 4. Existencias y costos.

## Criterios de aceptación

- [ ] Crear, buscar y seleccionar ingredientes del negocio y productos terminados; el catálogo compartido no convierte todo producto en controlado.
- [ ] Registrar entradas manuales de producto terminado sin transformación automática de ingredientes en hornadas.
- [ ] Registrar compras con cantidades y presentaciones reutilizables; dos paquetes de un kilogramo corresponden a dos kilogramos y conservan su precio y contenido originales.
- [ ] Convertir automáticamente unidades compatibles; pedir contenido de paquete o saco y equivalencia de unidad ambigua. No deducir peso desde volumen.
- [ ] Guardar información incompleta mostrando qué falta; una compra de «dos paquetes» sin contenido no inventa cantidad física ni costo unitario.
- [ ] Conservar compras anteriores si cambia una presentación y distinguir precio de compra de precio de venta.
- [ ] Demostrar entradas offline con permiso, persistencia, transmisión manual e idempotencia, usando Inventario sin Pedidos ni Gastos.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Módulos y dependencias](../../mvp/issues/01-modulos-y-dependencias.md).
- [Productos, recetas y producción](../../mvp/issues/03-productos-recetas-y-produccion.md).
- [Cantidades, unidades y recetas](../../mvp/issues/12-cantidades-unidades-y-recetas.md).

## Answer

Inventario controla de forma explícita ingredientes y productos terminados, registra compras y entradas manuales, conserva presentaciones, cantidades y precios originales, convierte unidades compatibles y persiste entradas offline para sincronización manual. Un paquete sin contenido conocido queda incompleto sin cambiar saldo ni inventar costo unitario. La prueba usa Inventario sin Pedidos ni Gastos; evidencia y reproducción: [ticket 18](../evidence/18/README.md).
