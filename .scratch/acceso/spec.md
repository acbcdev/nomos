# Spec: Entrar con correo, código y PIN

**Status:** in-progress (etapas 2 y 3 implementadas con las recomendaciones de «Por decidir»; faltan las etapas 1 y 4)

Diseño aprobado: `prototypes/acceso/` (Directo) y la invitación de `prototypes/equipo/`. Reglas de producto: `UI-REDESIGN.md` §8.

## Problem Statement

Quien trabaja en un negocio hoy no puede entrar con solo ser invitado:

- Debe crear una cuenta con contraseña antes de que la añadan. Si no la tiene, invitarla falla: «La persona debe crear una cuenta antes de añadirla».
- El ingreso está dentro de Configuración, no en una entrada propia.
- Para operar, alguien con permiso debe preparar el dispositivo, elegir personas y fijar el fin del turno. Después se crean los PIN en otra sección.
- El equipo se ve por correo. El nombre de la persona no se guarda.

## Solution

Quien administra invita con nombre, correo y permisos. La persona escribe su correo, confirma un código, crea su PIN y entra. Las siguientes veces, en ese dispositivo, usa correo y PIN, con o sin conexión. El dispositivo se registra solo.

## User Stories

1. Como quien administra, quiero invitar con nombre, correo y permisos a alguien sin cuenta, para que pueda entrar sin pasos previos.
2. Como quien administra, quiero ver y cancelar invitaciones pendientes, para corregir un correo equivocado.
3. Como persona invitada, quiero entrar con un código que llega a mi correo, para no crear una contraseña.
4. Como persona invitada, quiero crear mi PIN en el primer ingreso, para volver a entrar rápido.
5. Como persona que vuelve, quiero que se pida solo mi PIN si nadie más ha entrado en ese dispositivo.
6. Como equipo que comparte un dispositivo, queremos entrar cada quien con su correo y PIN, y ver solo lo que cada quien puede hacer.
7. Como persona sin conexión, quiero entrar con mi PIN mientras mi acceso guardado siga vigente.
8. Como persona que olvidó su PIN, quiero recibir un código y crear otro.
9. Como persona sin invitación, quiero probar con otro correo o crear un negocio.
10. Como persona que ya usa Nomos con contraseña, quiero entrar con el mismo correo y conservar mi negocio y mis registros.

## Lo que existe hoy

Verificado leyendo el código el 2026-12-21:

- **Ingreso:** `BusinessSetup.tsx` usa `signUp` y `signInWithPassword`.
- **Equipo:** `add_business_member_by_email` exige una cuenta existente. `business_members` no guarda nombre.
- **Dispositivo:** `prepare_business_device` exige `devices.authorize`, una lista de personas y un fin de turno. El acceso vence como máximo a las `offline_hard_limit_hours` (72 por defecto).
- **PIN:** `local-auth.ts` guarda solo un verificador, por persona y en ese navegador. No limita intentos.
- **Sesión y persona son cosas distintas:** entrar con PIN cambia la persona activa, no la sesión de Supabase. Las funciones que reciben `p_actor_id` revisan los permisos de la persona activa. Las que usan `member_has_permission` revisan los de quien abrió la sesión. Notas, consultas de Gastos e Inventario, Equipo y Configuración usan esas segundas.
- **Un negocio por persona:** las pantallas toman la primera membresía (`limit(1)`).
- **Correo local:** `local_smtp` está apagado y la confirmación de correo también.

## Implementation Decisions

### 1. Invitaciones

- Tabla nueva `business_invitations`: negocio, correo en minúsculas, nombre, permisos, quién invitó, fecha y estado (pendiente, aceptada, cancelada). Solo una pendiente por negocio y correo.
- Crear, listar y cancelar exige `team.manage`. La validación de permisos es la misma de `set_business_member_permissions`.
- `business_members` recibe `name`. A quien ya está en el equipo se le muestra el correo hasta que tenga nombre.
- Al confirmar el código, el servidor convierte la invitación en membresía con su nombre y permisos. El correo sale de la cuenta autenticada, nunca de un parámetro. Repetir la llamada no duplica nada.
- «No encontramos tu invitación» aparece solo después del código. Antes no se revela si un correo está invitado.

### 2. Código por correo

- `signInWithOtp` envía el código y `verifyOtp` lo comprueba. Sirve para personas nuevas y existentes: el mismo correo conserva su cuenta.
- Las plantillas **Magic Link** y **Confirm sign up** deben incluir `{{ .Token }}`. Una persona nueva recibe la segunda.
- **Hace falta un SMTP propio antes de probar con personas reales.** El correo incluido de Supabase solo envía a miembros de la organización y a un máximo de 2 por hora.
- La espera de 30 segundos para pedir otro código debe coincidir con el límite del servidor.

### 3. Contraseñas anteriores

- La pantalla deja de ofrecer contraseña y «Crear cuenta».
- **Riesgo que se debe cerrar en el mismo cambio:** hoy cualquiera puede registrar un correo ajeno con contraseña y sin confirmarlo. Si después se invita ese correo, esa contraseña seguiría abriendo la cuenta. Por eso:
  - aceptar una invitación exige una sesión abierta con código;
  - la contraseña anterior deja de servir cuando la persona entra con código;
  - se activa la confirmación de correo.
- Cómo invalidar la contraseña se prueba en la etapa 1, antes de publicar.

### 4. Registro automático del dispositivo

- Función nueva para que una persona del negocio se registre a sí misma en el dispositivo que usa. No necesita `devices.authorize` y no puede registrar a otras personas.
- Conserva a quienes ya entraban ahí, si siguen en el equipo.
- Un dispositivo declarado perdido o revocado no se vuelve a registrar solo.
- El acceso dura `offline_hard_limit_hours` desde la última entrada con conexión. Ya no se pide el fin del turno.
- Los pendientes sin conexión conservan la autorización con la que se crearon.

### 5. PIN y persona activa

- «Conocida aquí» significa que su correo está en la autorización guardada y tiene PIN en este navegador. Entonces se pide el PIN; si no, un código.
- «Salir» quita la persona activa. No borra pendientes, PIN ni acceso guardado.
- **Cada persona usa su propia sesión.** Al entrar con PIN se activa la sesión guardada de esa persona, para que el servidor aplique sus permisos. Si venció, se pide un código. El cambio se concentra en `backend/client.ts`.

### 6. Pantalla

- Ruta nueva `/entrar`. Sin persona activa, las demás rutas llevan ahí y luego devuelven a donde iba.
- Se implementan los 13 estados del prototipo con los componentes de `src/components/ui` y Tailwind.
- Textos: solo los del prototipo aprobado. No se añaden ayudas.
- «Crear un negocio» usa la función actual y guarda también el nombre de la persona.

## Orden de trabajo

| Etapa | Entrega | Se puede publicar sola |
| --- | --- | --- |
| 1. Pruebas técnicas | Código por correo en local, contraseña anterior invalidada y dos sesiones en un navegador | No aplica |
| 2. Invitaciones | Invitar, listar y cancelar; nombre en Equipo | No: aceptar necesita la etapa 3 |
| 3. Entrar | `/entrar`, código, PIN y registro del dispositivo | Sí, junto con la 2 |
| 4. Limpieza | Retirar contraseña y «Preparar turno» de Configuración | Sí |

## Testing Decisions

- **Backend (`isolation.test.ts`):** invitar sin permiso, aceptar con otro correo, aceptar dos veces, aceptar una cancelada, aceptar con sesión de contraseña, registrar a otra persona, registrar un dispositivo perdido.
- **E2E de Acceso:** primer ingreso, regreso, código errado, PIN errado, PIN olvidado, sin invitación, crear negocio, sin conexión y acceso vencido.
- **E2E de dispositivo compartido:** una persona sin `team.manage` entra con PIN después de quien administra y no puede ver ni cambiar Equipo.
- **Suites actuales:** 19 archivos e2e crean cuentas con «Crear cuenta». Se cambian a un ayudante común; sus demás aserciones no se tocan.
- **Correo en local:** se activa `local_smtp` y las pruebas leen el código de ahí. Ningún código fijo llega a producción.
- **Cierre:** `pnpm check` y `pnpm test:backend`, más una prueba en Android e iPhone físicos.

## Out of Scope

- Entrar con teléfono, SMS o WhatsApp.
- Elegir entre varios negocios.
- Rediseñar el resto de Configuración o la lista de dispositivos.
- Cambiar permisos, caja, inventario o la forma de sincronizar.
- Quitar a una persona del equipo: hoy no existe una función para hacerlo.

## Por decidir

1. **¿La invitación envía un correo?** Recomendado: no en la primera versión. Quien administra le avisa y la persona entra con su correo. Los textos «Enviada» y «Reenviar» cambiarían a «Pendiente». Enviarlo exige una función de servidor y otra plantilla.
2. **¿Una sesión por persona en dispositivos compartidos?** Recomendado: sí (decisión 5). La alternativa es pedir un código para abrir Notas, Equipo y Configuración. Es más simple, pero interrumpe.
3. **¿Qué servicio envía los correos?** Se necesita un dominio propio y un proveedor SMTP.
4. **¿Hay negocios reales usando contraseña hoy?** Define si la etapa 4 necesita aviso previo.
5. **¿Qué pasa si se invita a alguien que ya está en otro negocio?** Hoy la app solo mostraría uno. Recomendado: no permitir aceptarla hasta que exista el selector de negocio.
6. **¿Límite de intentos del PIN?** Recomendado: tras 5 fallos seguidos, pedir un código. Sin conexión, esperar un minuto. El prototipo aún no muestra este estado.

## Riesgos

- **Más dispositivos registrados, más bloqueos:** los cambios sensibles de configuración se detienen si hay dispositivos sin sincronizar (`assert_business_devices_synced`). Con registro automático pasará más. Hay que medirlo en la etapa 3.
- **Sesiones guardadas:** un dispositivo compartido guardará la sesión de varias personas. Declararlo perdido debe impedir que esas sesiones operen desde ahí.
- **Correos lentos o en spam:** sin código no hay primer ingreso. El proveedor se prueba con Gmail y Outlook.

## Estado de la implementación

Hecho: invitaciones, nombre en Equipo, `/entrar`, código, PIN con límite de cinco intentos, registro del dispositivo, una sesión por persona y el ingreso en lugar de cualquier pantalla cuando no hay persona activa.

Cambio del 2027-01-01: el PIN se pide solo en dispositivos compartidos, y sin invitación se pasa directo a crear el negocio. Reemplaza las historias 4 y 9. Quien entró sin PIN en un dispositivo que luego se comparte necesita conexión y un código para volver a entrar ahí.

Pendiente, en este orden:

1. Configurar el SMTP propio, las plantillas con `{{ .Token }}` y la confirmación de correo en Supabase.
2. Aplicar `20261231000300_access.sql` y probar con correos reales, incluida la anulación de la contraseña anterior (modifica `auth.users` y `auth.sessions`; no se ha ejecutado).
3. Retirar contraseña, «Añadir al equipo» y «Preparar turno».

Riesgo abierto: un dispositivo perdido no se vuelve a registrar con el mismo identificador, pero las sesiones guardadas en él siguen sirviendo para las funciones que no comprueban el dispositivo.

## Fuentes

- [Ingreso por correo sin contraseña](https://supabase.com/docs/guides/auth/auth-email-passwordless)
- [Plantillas de correo](https://supabase.com/docs/guides/auth/auth-email-templates)
- [SMTP propio y límites](https://supabase.com/docs/guides/auth/auth-smtp)
