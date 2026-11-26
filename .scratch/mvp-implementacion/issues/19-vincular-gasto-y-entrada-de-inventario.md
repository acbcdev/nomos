# 19: Vincular gasto y entrada de inventario

**What to build:** Relacionar una compra con su gasto y entrada de inventario, sin repetir el gasto, las existencias o el movimiento de caja.

**Blocked by:** [17: Registrar gastos con comprobantes manuales](17-registrar-gastos-con-comprobantes-manuales.md); [18: Registrar compras y existencias independientes](18-registrar-compras-y-existencias-independientes.md).

**Status:** resolved

**Etapa:** 4. Existencias y costos.

## Criterios de aceptación

- [ ] Desde las interfaces correspondientes, vincular gasto y entrada existentes o completar la operación relacionada sin crear duplicados.
- [ ] Conservar cantidades, importes, comprobante y referencias necesarias para consultar la relación con permisos.
- [ ] Contabilizar una vez el gasto, una vez la entrada y, si hubo efectivo, una vez su salida vinculada.
- [ ] Reintentar confirmación, sincronización o carga de comprobante conserva los vínculos y un solo efecto de cada operación.
- [ ] La independencia de Gastos e Inventario sigue disponible cuando el otro módulo esté deshabilitado; no crear registros ocultos del módulo inactivo.
- [ ] Comprobar interrupciones antes y después de guardar o recibir respuesta y conservar los pendientes visibles.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Módulos y dependencias](../../mvp/issues/01-modulos-y-dependencias.md).
- [Cobros, recibos y cierre](../../mvp/issues/04-cobros-recibos-y-cierre.md).
- [Validación y piloto](../../mvp/issues/09-validacion-y-salida-del-piloto.md).

## Answer

Gastos e Inventario pueden vincular registros ya existentes desde cualquiera de sus interfaces. El backend exige ambos permisos y módulos, conserva vínculo uno a uno, rechaza mezclar registros de otro negocio y trata un reintento como el mismo enlace. El vínculo no crea gastos, existencias ni salidas de caja. Pruebas backend y simulador: [evidencia del ticket 19](../evidence/19/README.md).
