# 04 — Backend, identidad y aislamiento

Seams confirmados por el usuario: API real autenticada de Supabase (Auth + PostgREST/RPC) y Storage privado real. Se incluyen ataques directos por identificador, escritura directa que omite Zod y denegaciones sin sesión. SQL es la autoridad; el cliente solo aporta tipado y validación temprana.

Entorno aislado: proyecto local `nomos-mvp`, API 55321, Postgres 55322, shadow 55320 e inspector Edge 18084. Los contenedores del proyecto preexistente `supabase` no se utilizan ni se modifican.

## Preparación y regresión inicial

- Node24.16.0, pnpm12.16.1, Docker29.4.3; Supabase CLI3.4.0, JS2.119.2, Zod4.6.7.
- `pnpm lint && pnpm typecheck && pnpm test && pnpm build`: exit0, una prueba de inicio pasa; build Vite8.3.8.
- `pnpm exec playwright test --config playwright.backend.local.ts`: exit0, dos pruebas de inicio pasan (Chromium escritorio y Pixel7 emulado), servidor temporal4184. La configuración temporal solo sustituyó4173 por4184 y se retiró.
- Primer `pnpm test:backend`: exit1 porque el proyecto aún descargaba imágenes. Este fallo de infraestructura NO se cuenta como rojo de comportamiento.
- El registro ECR dejó tres descargas pendientes tras varios minutos. El mismo PostgREST16.6 se descargó desde el espejo oficialGHCR; se cambió `backend:start` a `SUPABASE_INTERNAL_IMAGE_REGISTRY=ghcr.io`, conservando las versiones de CLI. Solo se terminaron los procesos propios de descarga/inicio; los contenedores previos no se tocaron.

## Ciclos rojo → verde y resultado

1. API real con signup, logout y login: [`operation-red.txt`](operation-red.txt) recibe `PGRST202` porque falta la función del servidor. Se añade la migración de negocio, membresía, operación, permisos y RLS; el mismo guardado/consulta pasa.
2. Storage real: [`storage-red.txt`](storage-red.txt) recibe `Bucket not found`. Se añade bucket privado y políticas por membresía; la carga y descarga de los bytes exactos pasan.
3. Cliente Zod: [`contract-red.txt`](contract-red.txt) falla porque aún no existe el módulo compartido. Tras añadir contrato y cliente tipado, guarda el contrato esperado y rechaza entradas inválidas. Una etiqueta de 200 emojis comprueba que Zod y SQL cuentan caracteres Unicode de igual forma.
4. Se amplía la matriz sobre esas mismas interfaces reales, sin mocks. [`backend-green.txt`](backend-green.txt): siete pruebas pasan (seis subpruebas más el recorrido padre). Los controles de aislamiento ya implementados se verifican sin atribuirles un rojo inventado.

| Límite | Esperado y observado |
| --- | --- |
| Auth | Signup y login válidos; logout previo al login; contraseña equivocada devuelve `invalid_credentials`. |
| Negocio propio | A y B guardan/consultan su operación; el servidor atribuye autor y fecha. |
| ID ajeno | SELECT del registro y negocio B desde A devuelve `[]`; RPC, inserción directa, actualización, borrado y escalamiento de membresía se rechazan con `42501`. |
| Archivos privados | Ambos negocios cargan/descargan bytes propios. A no descarga, lista, carga ni sobrescribe B; la URL pública tampoco entrega el archivo existente. B conserva sus bytes y su única operación después de los ataques. |
| Sin sesión | Consulta de registro y RPC se deniegan; carga y descarga de archivo existente se deniegan. |
| Solo lectura | Una tercera identidad con membresía de A lee el registro y archivo; no escribe, carga ni se concede permiso. La fixture se prepara por SQL administrativo local; ninguna afirmación se comprueba con clave administrativa. |
| Payload directo | Nueve cuerpos inválidos enviados por REST y RPC (18 escrituras): SQL devuelve `23502`/`23514` y el ID consultado permanece ausente. Incluye null, objeto vacío, array, texto, etiqueta vacía, número, null, campo adicional y 201 caracteres. La escritura de autor por el cliente también se rechaza. |

## Reproducción final

```sh
pnpm install --frozen-lockfile
pnpm backend:start
pnpm backend:reset
pnpm test:backend
pnpm backend:env
PLAYWRIGHT_PORT=4184 pnpm check
```

`backend:reset` elimina SOLO fixtures del proyecto `nomos-mvp`. No se usa el proyecto preexistente. [`reproduce.txt`](reproduce.txt) registra una recreación real completa desde ambas migraciones seguida por siete pruebas satisfactorias. [`versions.txt`](versions.txt) registra CLI, runtime y versiones de los contenedores propios.

La integración incluye `implementation/mvp` en `ae6f16a` (tickets 02 y 03). La instalación congelada pasó tras combinar las dependencias. El primer check integrado detectó `TS7022` en la inferencia del payload/respuesta HTTP adversarial al incorporar DOM al tsconfig de Node: [`check-first.txt`](check-first.txt). Se añadieron anotaciones exactas `Record<string, unknown>` y `Response`; no se relajó TypeScript ni se añadieron casts. [`check.txt`](check.txt): lint sin errores (tres avisos Fast Refresh previos de shadcn), tipos, cuatro pruebas Vitest, build con PWA y trece pruebas de navegador pasan. Una repetición móvil del escenario de actualización queda omitida por el diseño previo de 03; el escenario de escritorio se ejecuta. Los avisos de color del terminal no afectan al resultado.

## Configuración y alcance

Ver [instrucciones y contrato](../../../../backend/README.md). El archivo `.env.local` generado está ignorado y contiene solo URL y clave pública. Los scripts capturan el resumen de la CLI para no imprimir secretos; las pruebas reciben únicamente URL y clave pública. Ninguna service key se usa para afirmar permisos. Los registros de evidencia se revisan antes del commit para excluir JWT y claves.

El backend queda iniciado en `http://127.0.0.1:55321` con Postgres55322 y runtime Edge disponible. Docker publica API/DB en interfaces del host; se documenta el uso local y no se presenta como despliegue seguro de producción. Las funciones Edge futuras desde otro worktree requieren stop/start del proyecto propio para renovar montajes, conservando volúmenes.

No se acredita sincronización, reintento idempotente, administración completa del equipo, sesión offline ni funcionamiento en celulares físicos. Corresponden a los tickets siguientes. No se construye UI adicional: el seam acordado aquí es la API autenticada real; el ticket 05 la conecta al recorrido local. El mapa original permanece intacto.
