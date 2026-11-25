# Cantidades y unidades entre compras, recetas y ventas

Labels: wayfinder:grilling
Type: grilling
Status: resolved
Parent: ../map.md
Assignee: acbc
Blocked by: 03

## Question

¿Cómo se relacionan los ingredientes de un comprobante de compra, las cantidades base de una nota de tipo Receta y las cantidades de un producto preparado contra pedido para calcular costos, reservas y consumos sin inventar equivalencias?

Precisar cómo reconocer el mismo ingrediente entre compras y recetas, qué cantidades y unidades contiene la receta y qué dato permite obtener el consumo de una o varias porciones. Contrastar una compra por paquete o saco con una receta por peso, y una receta de varios cafés con la entrega de uno. Definir qué debe completar el negocio cuando falte una relación o una equivalencia, y cómo preservar lo ya reservado o consumido al modificar una receta o su relación con el producto.

Mantener la facilidad de uso: no exigir contar panes, declarar rendimiento ni registrar producción para el pan vendido por importe sin control. Una receta de referencia de costos no debe descontar inventario por sí sola. No reabrir transformación automática por lotes, excluida del primer MVP.

Depende de [Productos terminados, recetas y alcance de producción](03-productos-recetas-y-produccion.md).

## Comments

### Identidad, cantidades, equivalencias e historial — 19 de noviembre de 2026

El usuario aceptó las cuatro recomendaciones de la primera ronda y precisó que debe existir una interfaz para seleccionar el ingrediente:

- Compras y recetas se vinculan con el mismo ingrediente del negocio. La aplicación puede sugerir coincidencias, pero la persona revisa la correspondencia antes de guardarla y dispone de controles para seleccionar o crear el ingrediente. El parecido entre nombres no basta para vincular automáticamente.
- La cantidad resultante de una receta es opcional para consultar costos y obligatoria cuando esa receta controle ingredientes de un producto vendido. Una receta de 100 g de café para 5 cafés permite reservar 20 g por café. La receta del pan vendido por importe sigue como referencia de costos sin exigir contar panes ni declarar cuántos salen.
- Se convierten automáticamente unidades compatibles. Para sacos, paquetes o botellas debe conocerse su contenido; no se deduce peso desde volumen. Los datos incompletos pueden guardarse, pero una receta sin las equivalencias necesarias no puede utilizarse para controlar ingredientes hasta completarla.
- Los pedidos ya registrados conservan las cantidades de ingredientes con las que se aceptaron, aunque cambie la receta. Los nuevos pedidos usan la receta actualizada; las reservas y consumos existentes no se modifican silenciosamente y las cancelaciones liberan lo efectivamente reservado.

El ticket sigue reclamado mientras se concretan los casos restantes de cantidades y equivalencias; todavía no se registra una resolución global.

### Presentaciones, fracciones y cantidades añadidas — 19 de noviembre de 2026

El usuario aceptó las tres recomendaciones de la segunda ronda y recordó expresamente que debe ser configurable:

- Guardar el contenido de las presentaciones de compra para reutilizarlo; revisar los cambios sin modificar compras anteriores. Las unidades ambiguas requieren una equivalencia explícita.
- Admitir cantidades fraccionarias de ingredientes y conservar la proporción durante los cálculos, sin redondear silenciosamente cada consumo a gramos enteros.
- Conservar la receta de las cantidades ya registradas y usar la receta vigente para las cantidades añadidas después, incluso dentro de la misma cuenta.

La configuración se concreta en el control por producto ya acordado, la receta vinculada, sus cantidades y unidades, la cantidad resultante cuando corresponda y las presentaciones y equivalencias de los ingredientes. Se configura al preparar esos datos, sin repetir preguntas en cada venta. La aceptación no impone control de ingredientes a todos los productos ni exige rendimiento al pan vendido por importe sin control.

## Answer

Resolución acordada con el usuario el 19 de noviembre de 2026. Los comentarios conservan las confirmaciones; esta sección consolida las reglas.

### Configuración y selección de ingredientes

- Se conserva el control configurable por producto: sin control, existencias del producto o ingredientes de receta, según [Productos terminados, recetas y alcance de producción](03-productos-recetas-y-produccion.md). Los controles de existencias requieren Inventario habilitado.
- El negocio configura los ingredientes, sus unidades y presentaciones de compra, las cantidades de cada receta y el producto al que corresponde. Una receta usada solo como referencia de costos no obliga a activar consumo de ingredientes.
- Compras y recetas apuntan al mismo ingrediente del negocio. Debe existir una interfaz para buscar y seleccionar un ingrediente existente o crear uno cuando corresponda. Las sugerencias de coincidencias se revisan antes de guardar; el parecido de nombres no autoriza una vinculación automática.
- Las relaciones ya guardadas se reutilizan. La operación diaria no repite la configuración en cada venta. La consulta de costos y las modificaciones siguen sujetas a los permisos acordados.

### Unidades y presentaciones de compra

- Una presentación identifica su contenido: por ejemplo, un paquete de un ingrediente contiene 1 kg. La compra registra cuántas presentaciones se compraron y el contenido que les corresponde, para relacionar su cantidad y precio con la unidad usada por la receta.
- Se convierten automáticamente unidades compatibles, como kilogramos a gramos. No se deduce peso desde volumen ni el contenido de un saco, paquete o botella solo por su nombre. Una unidad ambigua, como «libra», requiere equivalencia explícita.
- Las presentaciones y sus equivalencias se guardan para reutilizarlas. Si un paquete cambia de 1 kg a 2 kg, se revisa el contenido aplicable a la nueva compra; las compras anteriores conservan el suyo. No existe un contenido universal para todos los paquetes o sacos.
- El precio de referencia se relaciona con la cantidad comprada expresada en una unidad compatible antes de calcular el costo de los ingredientes de la receta. Se mantiene la política de último precio de compra sugerido o precio manual identificado acordada en [Productos terminados, recetas y alcance de producción](03-productos-recetas-y-produccion.md).
- Se pueden guardar datos incompletos y mostrar qué falta completar. No se presenta un costo completo cuando falte una relación, cantidad, equivalencia o precio necesario. Una receta sin las relaciones de cantidades necesarias no puede usarse para controlar ingredientes hasta completarlas; un precio faltante no equivale por sí solo a una cantidad desconocida.

### Cantidad resultante y consumo proporcional

- La receta contiene ingredientes, cantidades y unidades. Puede indicar además qué cantidad de preparación resulta de esas cantidades y a qué producto corresponde.
- La cantidad resultante es opcional para consultar el costo de las cantidades escritas en la receta. Es obligatoria cuando esa receta controla ingredientes del producto vendido: debe permitir relacionar inequívocamente las cantidades pedidas con las de la receta.
- Ejemplo: 100 g de café para 5 cafés corresponde a 20 g por café. Pedir 2 reserva 40 g; preparar o entregar 1 consume 20 g en el momento ya acordado y mantiene la reserva del otro. Se aplica la misma proporción a los demás ingredientes.
- Se admiten cantidades fraccionarias de ingredientes y se conserva precisión durante conversiones y cálculos proporcionales. Una receta de 100 g para 3 cafés no descuenta silenciosamente solo 33 g por café: las cantidades parciales deben ser coherentes con el total, sin crear ni perder existencias por redondeos independientes. Esto no convierte un café vendido por unidad en una venta fraccionaria.
- La política monetaria de [Configuración internacional y política monetaria](07-configuracion-internacional.md) sigue aplicando a los costos calculados; su redondeo monetario no define el redondeo de cantidades físicas.
- Para el pan vendido por importe sin control, no se exige contar panes, declarar cantidad resultante ni registrar producción. Su receta puede seguir como referencia del costo estimado para las cantidades indicadas. El importe vendido no permite deducir consumo real de harina.
- Crear, consultar o calcular una receta no reserva ni consume inventario. No se incorpora transformación automática por lotes.

### Cambios y operaciones existentes

- Las cantidades de un pedido conservan los ingredientes, equivalencias y cantidades con los que se registraron. Cambiar una receta o la receta vinculada al producto no modifica silenciosamente reservas ni consumos existentes.
- Las cantidades añadidas después usan la receta vigente, aunque pertenezcan a la misma cuenta. Si había dos cafés registrados antes de un cambio y se añade un tercero después, los dos primeros conservan su relación anterior y el tercero usa la nueva.
- Cancelar cantidades aún no consumidas libera lo efectivamente reservado para ellas. Separar cuentas, cobrar o sincronizar no recalcula ni duplica los movimientos. Los ingredientes ya consumidos conservan su historial.
- Las compras anteriores conservan el contenido registrado de sus presentaciones aunque cambien los datos reutilizados para futuras compras.

### Criterios de aceptación para la planificación posterior

- Vincular una descripción de un comprobante con un ingrediente existente mediante su selector permite usarlo en una receta sin crear otro ingrediente por el mero cambio de nombre.
- Una compra de 2 paquetes de 1 kg aporta una cantidad conocida de 2 kg; una receta que usa gramos puede calcular su costo proporcional con esa compra. Una compra que solo dice «2 paquetes» queda incompleta hasta conocer el contenido.
- Una receta de 100 g para 5 cafés reserva 40 g al registrar 2 cafés y consume solo la cantidad correspondiente al café marcado listo o entregado, según el seguimiento configurado.
- Preparar los 3 cafés de una receta de 100 g conserva el consumo total de 100 g aunque se registren por separado.
- Cambiar la receta entre dos cafés ya registrados y un tercero añadido a la misma cuenta conserva la relación anterior de los dos primeros y aplica la nueva únicamente al tercero.
- Vender «2000 de pan» sin control no pide unidades físicas ni cantidad resultante de la receta, y no descuenta harina.

### Continuidad del mapa

[Autoridad sobre mesas, cobros y cupos sin comunicación](05-autoridad-y-cupos-offline.md) debe aplicar estas cantidades a cupos y dispositivos aislados y concretar cómo hacer efectivos los cambios de receta, equivalencias y control por producto durante el aislamiento. Esa coordinación permanece en su ticket; aquí se fija qué deben conservar las operaciones ya registradas.
