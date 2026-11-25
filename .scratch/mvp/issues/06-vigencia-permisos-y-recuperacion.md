# Vigencia offline, revocación y recuperación de dispositivos

Labels: wayfinder:grilling
Type: grilling
Status: resolved
Parent: ../map.md
Assignee: acbc
Blocked by: 05

## Question

¿Qué duración y límites tendrá la autorización offline y qué procedimiento se seguirá cuando venza, sea revocada o se pierda un celular con recursos y operaciones pendientes?

Definir responsables, sesión por empleado en equipos compartidos, operaciones permitidas, turnos prolongados y revisión central de operaciones no demostrablemente válidas. No reasignar automáticamente mesas o cupos por caducidad, ni borrar cobros o archivos pendientes al cerrar sesión. Especificar el camino de conciliación, conservación y recuperación que el equipo realmente pueda ejecutar.

Incluir el caso de un dispositivo perdido que impide comprobar operaciones pendientes y bloquea la desactivación de un módulo según [Módulos iniciales, dependencias y desactivación](01-modulos-y-dependencias.md). Concretar su conciliación sin suponer que caducar una autorización elimina esas operaciones.

Depende de [Autoridad sobre mesas, cobros y cupos sin comunicación](05-autoridad-y-cupos-offline.md).

## Answer

Resolución acordada con el usuario el 20 de noviembre de 2026. Todo se rige por [Autoridad sobre mesas, cobros y cupos sin comunicación](05-autoridad-y-cupos-offline.md): vencer, revocar o perder un celular nunca reasigna cuentas ni cupos por sí solo ni borra cobros o archivos pendientes.

### Vigencia y vencimiento

- La autorización del celular dura el turno más un margen configurable por negocio (por defecto 12 h), con un tope duro configurable (por defecto 72 h) para turnos olvidados abiertos. Los valores definitivos se afinan en el diseño de implementación.
- Al vencer, el celular pasa a solo consulta: no admite operaciones nuevas, conserva lo pendiente y puede sincronizarlo. Para volver a operar necesita conexión y que alguien con permiso lo autorice de nuevo.
- Extender la vigencia exige conexión y el permiso de autorizar, desde otro celular conectado o desde el propio al reconectar. Un celular vencido y aislado no se reactiva a distancia. Ante un turno largo sin internet, el negocio ajusta margen y tope al abrir el turno.

### Sesiones y permisos

- Varias personas pueden compartir un celular; cada una entra con su sesión (PIN local) y cada operación registra persona y celular. Cambiar o cerrar sesión no borra ni bloquea lo pendiente: las operaciones pertenecen al celular y se sincronizan sin importar quién tenga sesión. Aplican los permisos de quien opera, según su última sincronización.
- Tres permisos separados, que cada negocio asigna a quien decida: (1) autorizar y renovar celulares; (2) revocar o declarar un celular perdido; (3) revisar operaciones por revisar. Ninguno viene de administrar módulos, cobrar o vender. Una misma persona puede tener varios si el negocio así lo decide.

### Revocación

La revocación solo surte efecto cuando el celular se conecta o sincroniza. Lo operado antes de enterarse es válido si estaba dentro de vigencia y permisos al operar; lo que la hora registrada ubica después de la revocación va a revisión. Nada se descarta solo.

### Celular perdido

- Una persona con permiso declara el celular «perdido» con motivo. Eso lo revoca. El cupo no usado puede reasignarse solo tras esa declaración manual, nunca por caducidad. Las cuentas siguen con la última copia de la nube.
- Lo no transmitido queda «no verificado». Si el celular reaparece y sincroniza, sus operaciones llegan para revisión, no se aplican directo.
- La declaración permite cerrar la caja con la etiqueta «cierre con operaciones no verificadas»: quien cierra justifica la diferencia de efectivo y la UI lista lo pendiente del celular perdido. También desbloquea desactivar un módulo según [Módulos iniciales, dependencias y desactivación](01-modulos-y-dependencias.md); lo no transmitido se conserva como no verificado.
- El cierre no es «completo» hasta que el celular aparezca o una persona con permiso lo declare definitivamente irrecuperable, con motivo. Si aparece después, se reabre la revisión.

### Revisión central

Una sola lista, «Por revisar», reúne lo no demostrable como válido: operaciones posteriores a una revocación, de un celular excluido, de un celular perdido que reaparece o con hora dudosa, cada una con su motivo. Mientras no se decide se conserva y se ve, y los totales que la incluyan se rotulan «parciales o con pendientes». Decisiones: aceptar, corregir (con historial) o rechazar (no se borra; queda marcada y su efecto se revierte con un movimiento visible).

### Pasa al diseño de implementación

Valores por defecto de margen, tope y umbral de «hora dudosa»; mecanismo técnico del PIN local y de la firma de autorizaciones.
