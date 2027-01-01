# Nomos

Gestión modular de la operación de un negocio y su equipo. Las capacidades utilizadas dependen de los módulos habilitados y de los permisos de cada persona.

## Language

**Negocio**:
Unidad de operación con configuración, equipo y registros propios. El tipo de negocio y su moneda no son constantes del producto.
_Avoid_: Usar «panadería» como nombre de la entidad universal.

**Miembro**:
Quien trabaja en un negocio y opera con sus propios permisos, incluido quien es dueño. Las operaciones se atribuyen al miembro, no al aparato que usa.
_Avoid_: «Persona», «usuario», «empleado», «colaborador», o nombrar a alguien por su aparato («celular», «teléfono»).

**Módulo**:
Conjunto de capacidades relacionadas que un negocio puede habilitar según sus necesidades, sujeto a las dependencias acordadas.
_Avoid_: Usar «rol» o «plugin de terceros» como sinónimos.

**Permiso**:
Concesión de una acción con un alcance determinado para un miembro del equipo. Habilitar un módulo no concede automáticamente todos sus permisos.
_Avoid_: Usar visibilidad de pantalla como sinónimo de autorización.

**Catálogo**:
Conjunto de productos del negocio compartido por Pedidos e Inventario. La existencia de un producto en el catálogo no implica que se controlen sus existencias.
_Avoid_: Usar «inventario» como sinónimo del listado de productos.

**Nota**:
Registro del negocio con autor y fecha, que puede ser un apunte general o una receta. Su contenido no representa por sí mismo producción ni consumo de existencias.
_Avoid_: Usar «tarea» o «movimiento de inventario» como equivalentes.

**Receta**:
Tipo de nota con formato fijo que describe una preparación con ingredientes, cantidades y unidades. Conserva sus versiones para comparar aumentos y reducciones. Puede incluir costos adicionales estimados para calcular su costo estimado de elaboración.
_Avoid_: Confundirla con una preparación efectivamente realizada o una venta.

**Ingrediente**:
Insumo identificado dentro del negocio al que se vinculan sus compras y su uso en recetas, aunque los comprobantes lo describan con nombres o presentaciones diferentes.
_Avoid_: Tratar cada descripción de un comprobante como un ingrediente distinto o equiparar ingredientes solo por nombres parecidos.

**Cantidad resultante de una receta**:
Cantidad de preparación que corresponde a los ingredientes y cantidades indicados en una receta. Permite relacionar esa receta con las cantidades de un producto vendido cuando se controlan sus ingredientes.
_Avoid_: Confundirla con una producción efectivamente realizada o exigirla al pan vendido por importe sin control.

**Presentación de compra**:
Forma en que se compra un ingrediente, como un paquete o saco, con una cantidad de contenido determinada. Un mismo ingrediente puede comprarse en presentaciones de distinto contenido.
_Avoid_: Suponer que todos los paquetes o sacos contienen lo mismo o confundir la presentación con otro ingrediente.

**Costo estimado de ingredientes**:
Valor calculado de los ingredientes y cantidades de una receta a partir de precios de compra conocidos.
_Avoid_: Usarlo como equivalente de costo total de elaboración, costo real de lo vendido o ganancia.

**Costo adicional estimado**:
Importe que el negocio atribuye a preparar las cantidades de una receta por conceptos distintos de sus ingredientes, como gas o energía.
_Avoid_: Confundirlo con un gasto efectivamente registrado o un reparto automático de un comprobante.

**Costo estimado de elaboración**:
Suma del costo estimado de ingredientes y los costos adicionales estimados incluidos para las cantidades de una receta.
_Avoid_: Presentarlo como costo real de lo vendido, ganancia o costo completo si faltan conceptos.

**Encargo**:
Pedido de un cliente para preparar y entregar productos en un momento posterior, como tres tortas para el sábado. Puede recibir un anticipo; el saldo se cobra al entregar.
_Avoid_: Usar «pedido programado», o el término para una comanda de mesa o una venta de entrega inmediata.

**Anticipo**:
Dinero recibido al tomar un encargo, antes de entregarlo. En efectivo entra a la caja abierta en ese momento.
_Avoid_: Confundirlo con un pago parcial de una cuenta.

**Cuenta**:
Conjunto de productos registrados cuyo importe y cobro se llevan por separado. Una mesa puede tener varias cuentas, identificadas por nombres como «Luis», y una venta sin mesa también tiene su propia cuenta.
_Avoid_: Usar «mesa» como sinónimo de cuenta o confundir cuentas separadas con pagos parciales de una misma cuenta.

**Cuenta compartida**:
Cuenta cuya atención puede continuar otro miembro autorizado, conservando los productos y hechos ya registrados.
_Avoid_: Confundirla con varias cuentas separadas que comparten una mesa o con un permiso general para cobrar o reembolsar.

**Mesa**:
Lugar físico de atención que puede compartirse entre personas con cuentas separadas.
_Avoid_: Suponer que compartir mesa implica compartir cuenta.

**Separación de cuentas**:
Reparto de productos y cantidades aún no cobrados entre cuentas distintas, aunque compartan una mesa.
_Avoid_: Usar «pago parcial» o «división del importe» como equivalentes.

**Entrega parcial**:
Entrega de una parte de los productos o cantidades de una cuenta mientras el resto sigue pendiente de entrega.
_Avoid_: Confundirla con un pago parcial o dar por entregada toda la cuenta.

**Cuenta pagada**:
Cuenta cuyo importe se ha cobrado. Puede conservar productos pendientes de entrega.
_Avoid_: Usarla como equivalente de servicio terminado o mesa disponible.

**Cuenta cancelada**:
Cuenta cuyos productos se han cancelado por completo sin haberse cobrado. Termina conservando su historial y motivo, sin requerir un cobro de cero.
_Avoid_: Usarla como equivalente de un cobro anulado o reembolsado.

**Servicio terminado**:
Atención de una cuenta sin productos pendientes de entregar o cancelar. No demuestra por sí misma que la cuenta esté pagada.
_Avoid_: Usarlo como sinónimo de cobro o liberación de la mesa.

**Reembolso**:
Devolución de dinero de un cobro previamente registrado.
_Avoid_: Confundirlo con una devolución física de productos o una reposición de existencias.

**Recibo interno**:
Comprobante de un cobro registrado por el negocio, con sus productos e importes. Puede consultarse o emitirse de nuevo sin representar otra venta.
_Avoid_: Confundirlo con una factura fiscal o una verificación bancaria.

**Turno de caja**:
Período de control del efectivo entre una apertura con fondo inicial y un cierre con efectivo esperado, efectivo contado y diferencia.
_Avoid_: Confundirlo con el día operativo o el cierre de cuentas de clientes.

**Movimiento de caja**:
Entrada o salida efectiva de dinero de caja, identificada por su concepto y responsable. Puede corresponder a un cobro, reembolso, gasto u otro ingreso o retiro de efectivo.
_Avoid_: Contarlo como otra venta o duplicar el gasto al que está vinculado.

**Moneda operativa**:
Moneda elegida por el negocio para registrar sus importes en el MVP. Negocios distintos pueden elegir monedas diferentes.
_Avoid_: Usar «multimoneda» para describir esta elección por negocio.

**Día operativo**:
Jornada a la que se agrupan las operaciones del negocio según su zona horaria y su hora configurada de inicio. Puede comenzar a una hora distinta de medianoche.
_Avoid_: Confundirlo con el día calendario del celular, un turno de caja o el cierre automático de cuentas.

**Conteo de existencias**:
Verificación física de las cantidades de productos e ingredientes que tiene el negocio en un momento determinado.
_Avoid_: Confundirlo con una reconstrucción de existencias a partir del historial de movimientos.

**Producto terminado**:
Producto listo para entregar o vender, cuyas existencias pueden controlarse directamente sin volver a consumir sus ingredientes al entregarlo.
_Avoid_: Confundirlo con ingredientes o con una preparación pendiente.

**Consumo de inventario**:
Salida registrada de productos o ingredientes al entregar, según el control elegido para el producto. Puede dejar existencias negativas, señal de que falta un conteo.
_Avoid_: Volver a registrarlo al cobrar o separar cuentas.

**Merma**:
Pérdida de productos o ingredientes que dejan de estar disponibles por descarte, deterioro u otro motivo registrado.
_Avoid_: Confundirla con cancelar una venta o descontar de nuevo ingredientes ya consumidos.

**Devolución de producto**:
Retorno físico de un producto entregado. Solo repone existencias cuando vuelve a estar disponible para vender.
_Avoid_: Usarla como sinónimo de reembolso o de reposición automática de ingredientes.

**Venta por importe**:
Venta de un producto por un monto acordado, como «2000 de pan», sin que ese importe determine por sí solo una cantidad física exacta.
_Avoid_: Confundirla con un pago parcial de una cuenta o suponer un número fijo de unidades entregadas.

**Sincronizar**:
Acción iniciada por un miembro que envía sus operaciones pendientes y recibe las ajenas. Recuperar internet no la inicia por sí solo.
_Avoid_: Describirla como automática o como reemplazo de una copia por otra.

**Copia posiblemente incompleta**:
Aviso de que lo que ve un miembro puede no incluir operaciones de otros miembros que aún no se sincronizaron.
_Avoid_: Confundirla con un cobro por revisar o con un error.

**Cobro tardío**:
Cobro sincronizado después de cerrar su turno de caja. Pertenece a ese turno y actualiza su efectivo esperado y su diferencia, sin cambiar el efectivo contado.
_Avoid_: Moverlo al turno abierto o modificar el conteo.

**Cobro por revisar**:
Segundo cobro recibido de una cuenta que ya estaba pagada. Un miembro con permiso decide si fue un registro duplicado o dinero realmente recibido.
_Avoid_: Borrarlo, rechazarlo al sincronizar o resolverlo por la fecha más reciente.
