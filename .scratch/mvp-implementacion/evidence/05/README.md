# 05 — Recorrido mínimo de sincronización

## Resultado

La pantalla `/viabilidad/sync` prepara una cuenta de prueba y su negocio mientras hay conexión. Cada navegador conserva un outbox Dexie con etiqueta, estado y archivo opcional. Guardar offline no envía nada. Al recuperar conexión, el estado no cambia hasta que la persona pulsa «Sincronizar ahora».

El envío carga primero el archivo privado en `business-files/<businessId>/<operationId>` y luego registra la operación con esa ruta. Si la carga o el registro falla, la operación local queda pendiente o fallida y puede reintentarse. Supabase devuelve el mismo registro al repetir el mismo ID, autor, negocio y contenido; rechaza reutilizarlo con datos distintos. La recepción combina registros por ID de operación y conserva las operaciones locales pendientes.

La prueba asigna cinco operaciones por navegador y una autorización offline sintética de 30 minutos. Al vencer, deja de permitir nuevos registros y conserva los datos para consulta. Una sincronización manual renueva la autorización solo si el servidor confirma que la membresía aún tiene escritura. El plazo y el cupo son instrumentos de viabilidad, no la política definitiva de turnos, equipo o cupos del MVP.

## Verificación

- `pnpm test`: tres archivos, siete pruebas aprobadas.
- `pnpm test:backend`: ocho recorridos aprobados contra el Supabase local `nomos-mvp`; incluye idempotencia, carga repetida del archivo, aislamiento y rechazo de escritura sin permiso.
- `PLAYWRIGHT_PORT=4182 pnpm exec playwright test e2e/sync.spec.ts`: cuatro pruebas aprobadas en Chromium y Pixel 7 emulado. El recorrido guarda offline con archivo, confirma que volver online no envía, inyecta fallos de envío y recepción y reintenta, y recibe en un navegador sin preparación antes de autorizarlo explícitamente para registrar.
- `PLAYWRIGHT_PORT=4182 pnpm check`: lint, tipos, siete pruebas unitarias, build y suite completa (17 aprobadas; una ejecución móvil de reinicio/actualización se omite según el diseño previo del ticket 03).
- `pnpm lint` conserva tres avisos Fast Refresh preexistentes en los componentes `button`, `toggle` y `badge`. El build conserva el aviso de bundle sobre 500 kB.

Para reproducir: `pnpm backend:start`, `pnpm backend:env`, `pnpm test:backend`, `PLAYWRIGHT_PORT=4182 pnpm check`. La configuración generada contiene solo URL y clave pública y permanece ignorada por Git. La migración 03 se aplica con `pnpm exec supabase migration up`.

## Alcance de esta evidencia

Los dos navegadores son contextos aislados de prueba, no teléfonos físicos. Android e iPhone reales, conectividad móvil y ciclo de vida del sistema operativo siguen siendo la puerta del ticket 06. La prueba de 30 minutos valida el vencimiento sintético de la preparación local; iniciar sesión no lo renueva. Solo una sincronización manual que confirma el permiso vigente extiende la autorización. Esto no valida todavía el criterio definitivo del turno del negocio.
