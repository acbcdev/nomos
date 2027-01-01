# Spec: Base de datos desde cero

**Status:** ready-for-agent

Decisiones acordadas con el usuario el 31 de diciembre de 2026. Vocabulario: `GLOSSARY.md`.

Este spec reemplaza, para la base de datos, lo decidido antes sobre celulares autorizados, cupos, vigencia, celular perdido, hora dudosa y chat (`.scratch/mvp/issues/05` y `06`), y las tablas de dispositivos e invitaciones de `.scratch/acceso/spec.md`.

## Problem Statement

Quien desarrolla Nomos no puede cambiar la base de datos con confianza:

- El esquema se reparte en 36 migraciones. La misma función aparece escrita hasta siete veces y solo cuenta la última.
- Hay 47 tablas para un producto que todavía no tiene piloto.
- Varias tablas de historial guardan lo mismo: decisión, motivo, quién y cuándo.
- La tabla del negocio se llama `test_businesses`, el dinero se guarda como texto y un mismo permiso vive en dos columnas.
- El servidor administra celulares, cupos y vencimientos para operar sin conexión, aunque lo pendiente ya se guarda en el propio celular.

## Solution

Una sola migración, `00_initial.sql`, con 18 tablas y una nomenclatura única. El miembro trabaja sin conexión, lo pendiente queda en local y, al sincronizar, el servidor aplica cada operación una sola vez. El servidor conoce miembros, no celulares.

Los datos actuales se descartan.

## User Stories

### Operar y sincronizar

1. Como miembro, quiero registrar operaciones sin conexión, para seguir atendiendo cuando falle internet.
2. Como miembro, quiero que lo no enviado quede guardado en local, para no perderlo.
3. Como miembro, quiero sincronizar cuando yo lo decida, para controlar cuándo se envía.
4. Como miembro, quiero reintentar un envío interrumpido sin duplicar nada, para no cobrar dos veces por un fallo de red.
5. Como miembro, quiero que mis operaciones queden a mi nombre, para que se sepa quién hizo qué.
6. Como miembro, quiero ver por qué se rechazó una operación, para corregirla sin perderla.
7. Como miembro, quiero usar cualquier celular con mi sesión, para no depender de que alguien lo autorice.
8. Como dueño, quiero consultar qué hizo cada miembro y cuándo, para aclarar diferencias.

### Negocio y equipo

9. Como dueño, quiero crear mi negocio y quedar con todos los permisos, para empezar a operar.
10. Como dueño, quiero configurar moneda, zona horaria, día operativo, módulos y medios de pago, para adaptar Nomos a mi negocio.
11. Como dueño, quiero que la moneda quede fija después del primer cobro, para no mezclar importes.
12. Como dueño, quiero invitar a alguien con nombre, correo y permisos, para que entre sin pasos previos.
13. Como dueño, quiero cancelar una invitación pendiente, para corregir un correo equivocado.
14. Como miembro invitado, quiero entrar con un código enviado a mi correo, para activar mi acceso.
15. Como dueño, quiero cambiar los permisos de un miembro, para ajustar lo que puede hacer.
16. Como dueño, quiero que siempre quede alguien que pueda gestionar el equipo, para no perder el control del negocio.
17. Como dueño, quiero que otro negocio no pueda leer ni modificar mis datos, para proteger mi información.

### Ventas y mesas

18. Como miembro, quiero vender por cantidad o por importe, para registrar tanto tortas como «2000 de pan».
19. Como miembro, quiero que una venta conserve el nombre y el precio del producto de ese momento, para que un cambio posterior no altere el recibo.
20. Como miembro, quiero abrir varias cuentas en una mesa, para cobrar por separado.
21. Como miembro, quiero mover productos o parte de ellos entre cuentas de la misma mesa, para separar cuentas.
22. Como miembro, quiero continuar una cuenta que abrió otro miembro, para relevarlo.
23. Como miembro, quiero marcar cantidades listas y entregadas, para saber qué falta.
24. Como miembro, quiero cancelar productos con un motivo, para dejar constancia.
25. Como dueño, quiero organizar mesas por área y casilla, para representar mi local.
26. Como dueño, quiero quitar una mesa sin borrar sus cuentas, para conservar el historial.

### Cobros y caja

27. Como miembro, quiero cobrar en efectivo, Nequi, Bre-B o tarjeta, para aceptar lo que use el cliente.
28. Como miembro, quiero que dos cobros de la misma cuenta se conserven, para no esconder dinero recibido.
29. Como miembro con permiso, quiero resolver un cobro por revisar como duplicado o como dinero recibido, para cerrar la diferencia.
30. Como miembro con permiso, quiero corregir el efectivo recibido de un cobro con un motivo, para arreglar un error de digitación.
31. Como miembro con permiso, quiero reembolsar todo o un producto, para devolver dinero según la configuración.
32. Como miembro con permiso, quiero abrir la caja con un fondo inicial, para empezar el turno.
33. Como miembro con permiso, quiero registrar entradas y retiros de efectivo, para explicar el dinero de la caja.
34. Como miembro con permiso, quiero cerrar la caja con el efectivo contado, para conocer la diferencia.
35. Como dueño, quiero que un cobro tardío entre en su turno original, para que la diferencia refleje lo que pasó.
36. Como dueño, quiero que los pagos que no son en efectivo no alteren el efectivo esperado, para que la caja cuadre.

### Encargos y gastos

37. Como miembro, quiero registrar un encargo con cliente, fecha y productos, para prepararlo a tiempo.
38. Como miembro, quiero recibir un anticipo y cobrar el saldo al entregar, para asegurar el encargo.
39. Como miembro, quiero registrar un gasto con su comprobante, para justificarlo.
40. Como miembro, quiero indicar que un gasto salió de la caja, para no registrarlo dos veces.

### Inventario y recetas

41. Como miembro, quiero registrar compras por unidad o por paquete, para aumentar existencias.
42. Como miembro, quiero que entregar descuente el producto o los ingredientes de su receta, para no descontarlos a mano.
43. Como miembro, quiero poder vender aunque las existencias lleguen a cero, para no frenar la atención por un conteo desactualizado.
44. Como dueño, quiero ver existencias negativas, para saber qué debo contar.
45. Como miembro, quiero registrar mermas, devoluciones y conteos con un motivo, para explicar cada ajuste.
46. Como miembro, quiero vincular un gasto con la compra de inventario que pagó, para conocer el costo.
47. Como miembro, quiero guardar notas y recetas, para conservar el conocimiento del negocio.
48. Como dueño, quiero comparar versiones de una receta, para ver qué ingredientes aumentaron o se redujeron.
49. Como dueño, quiero que editar una receta no cambie consumos anteriores, para conservar los datos reales.
50. Como dueño, quiero calcular el costo estimado con precios de compra, para saber si subió.

### Desarrollo

51. Como desarrollador, quiero leer todo el esquema en un archivo, para entenderlo sin reconstruir su historia.
52. Como desarrollador, quiero una sola forma de escribir datos, para no repetir permisos ni control de duplicados.
53. Como desarrollador, quiero nombres iguales para conceptos iguales, para no traducir entre tablas.

## Implementation Decisions

### Migración

- Se reemplazan todas las migraciones por `00_initial.sql`. Las siguientes serán `01_…`, `02_…`. No se usa `supabase migration new`, que genera nombres con fecha.
- El trabajo se hace en la rama `db-baseline`. Las migraciones anteriores quedan en el historial de git.
- Antes de escribirla se revisa si hay migraciones nuevas en `main`, porque otras sesiones trabajan en el repositorio.

### Nomenclatura

- Tablas en plural y sin prefijo `business_` ni `test_`. Las hijas llevan delante el nombre de su padre.
- Siempre `name`, `reason`, `quantity`, `unit`, `amount`, `price` y `<tabla>_id`. Única excepción: `orders` conserva `customer_name`.
- Dinero en `bigint`, en unidades menores. Cantidades físicas en `numeric`.
- Cada permiso lleva el nombre de lo que protege.

| Permiso anterior | Permiso nuevo |
|---|---|
| `business.configure` | `businesses.write` |
| `team.manage` | `members.write` |
| `catalog.manage` | `products.write` |
| `orders.write` (vender) | `accounts.write` |
| `scheduled_orders.write` | `orders.write` (encargos) |
| `cash.open` | `cash_registers.write` |
| `cash.collect` | `payments.write` |
| `operations.review` | `payments.review` |
| `tables.write`, `inventory.write`, `inventory.adjust`, `expenses.write`, `notes.write`, `costs.read` | Sin cambio |
| `devices.authorize`, `devices.revoke` | Se eliminan |

### Las 18 tablas

| Tabla | Contenido |
|---|---|
| `businesses` | Configuración, módulos, medios de pago y forma de las áreas |
| `members` | `user_id` vacío hasta el primer ingreso, correo, nombre y permisos |
| `operations` | Miembro, tipo, datos, hora registrada, hora recibida y día operativo |
| `products` | Nombre, precio, modo de venta, categoría, activo y versión de receta opcional |
| `tables` | Nombre, forma, área, casilla y fecha en que se quitó |
| `accounts` | Nombre, mesa opcional, modo, estado y reglas de cobro vigentes al abrir |
| `account_items` | Producto, nombre y precio conservados; cantidad, lista, entregada y cancelada |
| `orders` | Número, `customer_name`, teléfono, fecha, hora, nota, productos, total y estado |
| `payments` | Cuenta **o** encargo, turno de caja, medio, importe, recibido, referencia y estado |
| `refunds` | Cobro, turno de caja, producto y cantidad opcionales, importe, motivo y estado |
| `cash_registers` | Fondo inicial, efectivo contado, apertura y cierre |
| `cash_movements` | Entradas y retiros manuales, con motivo |
| `expenses` | Importe, descripción, comprobante y turno de caja opcional |
| `inventory_items` | Nombre, tipo, unidad base, producto opcional y activo |
| `inventory_movements` | Artículo, tipo, cantidad con signo, costo, paquete, gasto y línea de cuenta opcionales |
| `notes` | Nombre y texto |
| `recipes` | Clave `(id, version)`, nombre, descripción y rendimiento |
| `recipe_ingredients` | Clave `(recipe_id, version, position)`, nombre, cantidad, unidad y artículo opcional |

- Autor y horas viven solo en `operations`. Las demás tablas guardan `operation_id`.
- Toda relación entre tablas de un negocio impide apuntar a datos de otro negocio.

### Interfaz de escritura

Hay tres funciones públicas. Nadie escribe directamente en las tablas.

- **`create_business`:** crea el negocio y a su primer miembro con todos los permisos.
- **`enter_business`:** enlaza al usuario con su invitación pendiente. Conserva las protecciones actuales: correo verificado, sesión abierta con código, invalidar la contraseña previa y cerrar las demás sesiones. Un usuario pertenece a un solo negocio por ahora.
- **`apply_operation`:** recibe identificador, negocio, tipo, datos y hora registrada. Comprueba membresía, permiso, módulo y datos; anota la operación y aplica su efecto en una sola transacción.

Reglas de `apply_operation`:

- El miembro sale de la sesión, nunca de los datos enviados. Cada miembro sincroniza lo suyo.
- El mismo identificador con el mismo contenido devuelve éxito sin repetir el efecto. Con contenido distinto, falla.
- Si se rechaza, no queda nada escrito. La operación sigue en local con su error.
- El permiso se comprueba al sincronizar. Haberlo tenido al operar no basta.
- Cada tipo de operación tiene su propia función interna, sin acceso público.

### Lectura

- Las tablas se leen directamente con RLS, según negocio y permiso. Se eliminan las funciones `list_*`.
- Los costos de compra requieren `costs.read` o `inventory.write`.
- Los archivos siguen en un espacio privado, con una ruta por negocio y operación.

### Cobros y caja

- Un segundo cobro de una cuenta ya pagada se guarda como cobro por revisar. Se resuelve como duplicado, que deja de contar, o como dinero recibido, que se conserva y puede reembolsarse.
- Un encargo admite anticipo y saldo sin superar su total. No cuentan como ventas.
- El efectivo esperado se calcula y no se guarda: fondo inicial + cobros en efectivo − reembolsos en efectivo + entradas − retiros − gastos pagados con esa caja.
- Un cobro por revisar cuenta en el esperado hasta que se declare duplicado.
- Cada cobro indica su turno de caja. Si llega después del cierre, entra en ese turno y el efectivo contado no cambia.
- Solo hay un turno de caja abierto por negocio.
- Cerrar la caja no espera a otros miembros: el servidor no puede saber si alguien tiene operaciones sin enviar.

### Inventario y recetas

- Las existencias son la suma de los movimientos y pueden ser negativas. No hay cupos ni reservas.
- El consumo ocurre al entregar, por la cantidad entregada. Cobrar o separar cuentas no consume.
- Un producto controla sus propias existencias o las de los ingredientes de su receta, nunca ambas. La venta por importe no descuenta.
- Guardar una receta agrega una versión y nunca modifica la anterior. La actual es la de número más alto.
- `products` apunta a una versión concreta. Al guardar otra versión, el puntero avanza en la misma transacción.
- Los cambios de precio de venta se consultan en `operations`.

## Testing Decisions

- **Un solo punto de prueba:** la interfaz pública de la base. Se escribe con las tres funciones y se comprueba leyendo las tablas como lo haría un miembro. No se prueban funciones internas.
- **Sin suite permanente**, por decisión del usuario. La comprobación es desechable, fuera del repositorio, en un Postgres temporal con `auth` y `storage` simulados. Es el mismo método usado con las migraciones del 31 de diciembre de 2026.
- La migración se acepta cuando pasan estas comprobaciones:
  1. Se aplica completa sobre una base vacía.
  2. Un miembro de otro negocio no lee ni escribe nada.
  3. Un usuario autenticado no puede escribir directamente en ninguna tabla.
  4. Sin el permiso, cada tipo de operación se rechaza y no deja rastro.
  5. Repetir una operación no duplica su efecto; reutilizar su identificador con otros datos falla.
  6. Dos cobros de una cuenta se conservan y el segundo queda por revisar.
  7. Un cobro tardío cambia el esperado y la diferencia, no el contado.
  8. Un cobro por otro medio no cambia el efectivo esperado.
  9. Anticipo y saldo no superan el total del encargo.
  10. Mover parte de una línea conserva el importe total y las cantidades.
  11. Entregar descuenta una vez, incluso hasta dejar existencias negativas.
  12. Una versión nueva de una receta no altera la anterior ni los consumos registrados.
  13. La invitación solo la acepta su correo verificado, con un código.
- La simulación no demuestra compatibilidad con Supabase. Antes de reiniciar el remoto se aplica en un Supabase real, y ahí se confirma que la CLI acepta el prefijo `00`.

## Out of Scope

- Adaptar `src/` o regenerar sus tipos. En la rama `db-baseline`, la aplicación no funcionará contra el esquema nuevo hasta hacerlo.
- Reiniciar el proyecto remoto. Requiere aprobación aparte, respaldo y conteo exacto de filas.
- Migrar datos existentes.
- Chat y cualquier capacidad de IA.
- Administrar, autorizar o revocar celulares.
- Cupos y reservas de inventario.
- Editar o cancelar encargos.
- Retirar miembros que ya entraron y pertenecer a varios negocios.
- Cambios de diseño en pantallas.

## Further Notes

### Consecuencias aceptadas

- Dos miembros sin conexión pueden cobrar la misma cuenta o vender la última unidad. Se detecta al sincronizar; no se previene.
- En un celular compartido, nadie puede enviar las operaciones de otro miembro.
- No se puede bloquear un celular perdido. Se cambian los permisos del miembro, pero lo guardado en ese celular sigue ahí.

### Supuestos por confirmar

No se hablaron de forma explícita. Son el valor por defecto de este spec:

1. **Reembolsos repetidos:** si dos miembros reembolsan el mismo cobro sin conexión y se supera lo cobrado, el exceso se guarda por revisar, igual que un segundo cobro.
2. **Presentaciones de compra:** no tienen tabla. El contenido del paquete queda en cada compra y la interfaz puede sugerir el último usado.
3. **Reactivar Inventario:** no exige un conteo previo. Se cuenta después, como cualquier ajuste.
4. **Leer `operations`:** cada miembro ve las suyas; las de venta (cuentas, cobros, reembolsos y caja) las ve quien puede leer la fila que crearon; quien tiene `businesses.write` o `payments.review` ve todas. La vista `member_names` muestra a cualquier miembro solo el id y el nombre de los demás.

### Estado al publicar

- El proyecto remoto figura como `production`. El 31 de diciembre de 2026 sus estadísticas estimaban un negocio, un miembro y ninguna fila en las demás tablas.
- `GLOSSARY.md` ya refleja estas decisiones, con cambios sin commit.
