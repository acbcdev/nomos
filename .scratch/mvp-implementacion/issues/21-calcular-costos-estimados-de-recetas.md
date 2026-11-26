# 21: Calcular costos estimados de recetas

**What to build:** Consultar costos estimados de recetas a partir de cantidades y precios conocidos, dejando explícitos los conceptos y datos que faltan.

**Blocked by:** [20: Crear notas y recetas estructuradas](20-crear-notas-y-recetas-estructuradas.md).

**Status:** resolved

**Etapa:** 4. Existencias y costos.

## Criterios de aceptación

- [ ] Relacionar precio de compra y cantidad comprada mediante unidades compatibles antes de calcular costo de ingredientes.
- [ ] Sugerir último precio de compra conocido y permitir precio manual identificado; mostrar incompleto cuando falte precio, cantidad, relación o equivalencia necesaria.
- [ ] Separar costo estimado de ingredientes, costos adicionales opcionales con concepto e importe y suma como costo estimado de elaboración.
- [ ] Conservar precisión intermedia y aplicar el redondeo monetario acordado al resultado, sin redondear prematuramente cada paso.
- [ ] Un costo adicional estimado no genera otro gasto ni reparte automáticamente un comprobante entre recetas.
- [ ] Exigir permiso de acceso a costos; mostrar precios de venta no concede ese acceso.
- [ ] No presentar estos cálculos como costo real de lo vendido o ganancia del día, ni deducir harina usada o existencias de pan desde ventas por importe.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Productos, recetas y producción](../../mvp/issues/03-productos-recetas-y-produccion.md).
- [Configuración internacional](../../mvp/issues/07-configuracion-internacional.md).
- [Cantidades, unidades y recetas](../../mvp/issues/12-cantidades-unidades-y-recetas.md).

## Answer

Notas calcula costos estimados desde compras con precio y cantidad conocidos, equivalencias compatibles, o precio manual identificado. «Consultar costos» es un permiso separado. Se acumulan líneas y adicionales opcionales, y el resultado se redondea al final; la estimación incompleta identifica lo que falta. Pruebas de reglas, backend y simulador: [evidencia del ticket 21](../evidence/21/README.md).
