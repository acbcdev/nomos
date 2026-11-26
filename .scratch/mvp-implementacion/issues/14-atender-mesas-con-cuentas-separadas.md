# 14: Atender mesas con cuentas separadas

**What to build:** Atender varias cuentas con nombre en una misma mesa, separar cantidades antes de cobrar y liberar la mesa explícitamente cuando corresponda.

**Blocked by:** [12: Revocar celulares y resolver «Por revisar»](12-revocar-celulares-y-resolver-por-revisar.md); [13: Aplicar cambios sensibles y revisar horas dudosas](13-aplicar-cambios-sensibles-y-revisar-horas-dudosas.md).

**Status:** resolved

**Etapa:** 3. Atención compartida.

## Criterios de aceptación

- [x] Habilitar Mesas solo con Pedidos; con Mesas desactivado se conservan ventas sin mesa e historial autorizado.
- [x] Elegir explícitamente mesa y cuenta, crear varias cuentas con nombre y mantener visibles identidad, total, estado de pago y entregas pendientes.
- [x] Separar productos y cantidades no cobrados mostrando origen, destino y ambos totales; no mover productos pagados ni dividir solo dinero.
- [x] Conservar exactamente importes registrados: de una línea de tres por 10,00, trasladar una mueve 3,33 y deja 6,67; trasladar el resto mueve todo su importe restante.
- [x] Una venta por importe sin cantidad física se traslada como línea completa; la separación no registra otro cobro, preparación o entrega.
- [x] Una cuenta pagada puede conservar entregas pendientes; nuevos productos van a otra cuenta vinculada al nombre y mesa.
- [x] Terminar una cuenta no termina las demás; liberar la mesa exige acción explícita y todas sus cuentas terminadas, incluidas canceladas.
- [x] Verificar el flujo offline y su transmisión manual conservando el historial y los estados separados.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Turno y flujos manuales](../../mvp/issues/02-turno-y-flujos-manuales.md).
- [Cobros, recibos y cierre](../../mvp/issues/04-cobros-recibos-y-cierre.md).
- [Configuración internacional](../../mvp/issues/07-configuracion-internacional.md).
- [Navegación, chat y controles](../../mvp/issues/11-navegacion-chat-y-controles.md).

## Progreso

Completado. Se añadieron mesas con estado y liberación explícita, cuentas vinculadas a una mesa y traslados auditables de líneas o cantidades. El reparto usa unidades menores enteras: el primer traslado toma la parte proporcional truncada y el último toma el saldo completo. La venta por importe solo se mueve como línea completa. Los traslados offline conservan el mismo identificador al sincronizar.

La revisión de las pruebas confirma el ejemplo de 10,00 → 3,33 + 6,67 y el flujo integrado en Chromium. La captura y los comandos reproducibles están en [evidencia 14](../evidence/14/README.md). No se hicieron pruebas con dispositivos físicos.
