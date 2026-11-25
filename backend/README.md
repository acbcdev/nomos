# Backend local mínimo

Candidato: Supabase CLI 3.4.0 con Docker, Auth por contraseña, Postgres/RLS,
Storage privado y funciones SQL invocables por PostgREST. No requiere cuenta remota.

```sh
pnpm install --frozen-lockfile
pnpm backend:start
pnpm backend:reset
pnpm test:backend
```

`backend:start` omite el resumen de claves de la CLI. `test:backend` consulta el
estado del proyecto en memoria y entrega únicamente URL y clave pública al proceso
de pruebas. No imprimir `supabase status`, JWT, contraseñas, claves secretas ni
URLs de conexión con credenciales en evidencia. Las fixtures son sintéticas y
permanecen en este proyecto local; `backend:reset` las elimina SOLO en `nomos-mvp`.

Puertos propios: API `http://127.0.0.1:55321`, DB 55322, shadow 55320, inspector
Edge 18084. Los servicios opcionales Studio, SMTP, Realtime y analytics están
apagados. Edge runtime queda disponible para funciones futuras; este ticket usa
una función SQL del servidor. La CLI Docker puede publicar sus puertos en todas
las interfaces del host: usar un equipo/red de desarrollo de confianza. Esto no
es un despliegue de producción.

El proyecto `supabase` preexistente usa otros puertos; nunca ejecutar `stop --all`
ni conectarse a sus datos. `pnpm backend:stop` detiene únicamente `nomos-mvp`.
No destruir volúmenes para finalizar una prueba: el ticket siguiente usa el backend.

El contrato representa una operación sintética, no una venta ni una sincronización.
El alta mínima de negocio solo permite crear la membresía propia. La gestión real
del equipo y los permisos del producto corresponden al ticket 07.

## Fuentes verificadas

- [Entorno local](https://supabase.com/docs/guides/local-development)
- [Control de acceso a Storage](https://supabase.com/docs/guides/storage/security/access-control)
- [Funciones SQL y seguridad](https://supabase.com/docs/guides/database/functions)
- [Claves públicas y secretas](https://supabase.com/docs/guides/getting-started/api-keys)

La alternativa es un proyecto Supabase hospedado: facilita acceso desde dispositivos
físicos, pero exige provisión y credenciales remotas. El entorno Docker local permite
reproducir el aislamiento sin esos requisitos. La elección definitiva depende de la
puerta de viabilidad, no de esta instalación.

## API del recorrido

`src/backend/client.ts` exporta `createBackendClient(url, publicKey)`,
`testOperationSchema` y `saveTestOperation(client, input)`. El cliente recibe
`VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`; `pnpm backend:env` escribe
solo esos valores públicos en `.env.local`, ignorado por Git. La sesión usa
`client.auth.signInWithPassword({ email, password })` de Supabase. El entorno local
permite signup por correo/contraseña sin confirmar correo; esa configuración es
exclusiva de desarrollo.

Una sesión puede invocar `create_test_business({ p_name })` para crear su propio
negocio sintético y membresía con escritura. `saveTestOperation` valida y envía
`{ operationId: UUID, businessId: UUID, body: { label: string } }`; la etiqueta
admite entre 1 y 200 caracteres Unicode, sin campos adicionales. SQL replica las
restricciones aunque la llamada omita Zod. `test_operations` expone
`operation_id`, `business_id`, `body`, `author_id` y `created_at`; los dos últimos
los atribuye el servidor. La clave de operación es única: el comportamiento de
reintentos de sincronización se implementa en el ticket 05.

Los registros se consultan con `client.from('test_operations').select(...)`.
RLS restringe los resultados a membresías actuales; un ID ajeno devuelve un
resultado vacío. Los archivos usan el bucket privado `business-files` y la ruta
`<businessId>/<nombre>`. Lectura exige membresía y carga exige `can_write`.
No hay actualización/borrado de operaciones ni administración de membresías por
el cliente en este recorrido. La prueba de solo lectura prepara su membresía
mediante SQL administrativo en el contenedor LOCAL exclusivo de fixtures; todas
las comprobaciones usan después clientes públicos autenticados, sin service key.

Los tipos públicos provienen de `pnpm exec supabase gen types --schema public`
(con formato local y omitiendo helpers generados no usados). El tipo de cliente y
contrato participa en `tsconfig.app.json`; la prueba real en `tsconfig.node.json`.

Si el ticket siguiente añade funciones Edge desde otro worktree, ejecutar
`pnpm backend:stop` y `pnpm backend:start` desde ese checkout para renovar los
montajes. Esto conserva los volúmenes del proyecto. No hacerlo durante una suite
de otro agente. Para cambios SQL basta `pnpm exec supabase migration up`.
