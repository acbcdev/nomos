# Evidencia — ticket 03

Fecha: 2026-11-25. Rama inicial `implementation/mvp-03`, base limpia `c73f5cf` de `implementation/mvp` (01 resuelto). Entorno macOS arm64, Node 24.16.0, pnpm 12.16.1. [Versiones](versions.txt).

## Límites acordados

- API pública de persistencia local: escritura, lectura coherente de registros y pendientes, cierre y reapertura. IndexedDB en Vitest se ejecuta con `fake-indexeddb`; no sustituye navegador real.
- PWA e interfaz en navegador real: compilación de producción, guardado confirmado, recursos preparados offline, cierre/reapertura y actualización con pendientes. Chromium escritorio y viewport Pixel 7 son automatización/emulación, no teléfonos físicos.
- Atomicidad y recuperación de fallos: fallo de una operación pendiente después de escribir el registro; la transacción completa debe revertirse, rechazar el guardado y permitir reintentar.
- Comprobaciones físicas aplazadas explícitamente a 06: [guía reproducible NO ejecutada](physical-check.md).

## Elecciones candidatas y API

Dexie 4.4.7 sobre IndexedDB; `vite-plugin-pwa` 2.0.0 genera el Service Worker con Workbox 7.4.1. La actualización usa aviso y acción de la persona. Workbox prepara HTML, JS, CSS, fuentes e iconos y usa el shell para la navegación offline. Ninguna actualización borra IndexedDB. Estas tecnologías siguen siendo candidatas hasta las puertas de viabilidad y piloto.

`src/local/storage.ts` exporta `LocalRecord = { id: string; operationId: string; label: string }` y `createLocalStore(name = 'nomos-local')`:

- `save(record): Promise<void>` confirma únicamente tras el commit de ambas escrituras. Rechaza si cualquiera falla. Las claves duplicadas también rechazan; no reemplaza hechos.
- `read(): Promise<{ records: LocalRecord[]; pending: LocalRecord[] }>` lee ambas colecciones en una transacción.
- `close(): void` permite cerrar la conexión; una nueva instancia del mismo nombre recupera la copia.

Son registros sintéticos de viabilidad. 05 puede transmitir `operationId` y `body.label` con el negocio autenticado; no hay todavía autorización, backend ni sincronización. El éxito dice “Guardado en este dispositivo. Pendiente de transmitir.”. Ningún pendiente se presenta como disponible en nube. El esquema de negocio queda para los tickets correspondientes.

Alternativa considerada: IndexedDB directo reduciría una dependencia, pero obligaría a manejar peticiones y ciclo transaccional a mano; Dexie corresponde a la propuesta aprobada. Un SW escrito a mano daría control adicional, pero generarlo con Workbox evita implementar una caché propia para esta prueba. La activación manual de actualizaciones evita recargar texto sin guardar; su botón queda bloqueado mientras hay texto o un guardado en curso.

Fuentes técnicas consultadas: [transacciones Dexie](https://dexie.org/docs/Dexie/Dexie.transaction()), [integración React PWA](https://vite-pwa-org.netlify.app/frameworks/react), [estrategias SW](https://vite-pwa-org.netlify.app/guide/service-worker-strategies-and-behaviors).

## Rojo → verde y fallos

1. La primera prueba de API se escribió sin módulo de persistencia: falla por no resolver `./storage` ([rojo](storage-red.txt)). Se implementa la transacción Dexie y la misma prueba recupera el registro y el pendiente al reabrir ([verde](storage-green.txt)). Luego se añade cobertura de fallo real por clave de pendiente duplicada: no queda el segundo registro, la copia original se conserva al reabrir y una nueva escritura válida funciona.
2. Las pruebas de interfaz se ejecutaron antes de conectar `/viabilidad/local`: ambas fallan al buscar “Etiqueta de prueba” ([rojo](browser-red.txt)). Tras conectar la pantalla, las pruebas pasan ([verde inicial](browser-green.txt)). El primer intento de preparar ese rojo había fallado por tipos de un global DOM en el archivo de Playwright; se corrigió antes de conservar el rojo de comportamiento. El primer arranque verde también encontró una extensión faltante en el import del config de prueba; se corrigió antes de ejecutar navegador.
3. La prueba de actualización crea una segunda compilación de producción con un marcador en el HTML y su revisión de precache distinta. Guarda el pendiente, cierra el proceso Chromium, abre otro proceso con el mismo perfil sin conexión, recupera la copia y posteriormente activa el nuevo SW mediante “Actualizar aplicación”. Comprueba el marcador de la segunda compilación, registro y pendiente; vuelve a comprobarlos recargando offline. No simula una actualización cambiando solo el estado React.

La inyección de cuota en Playwright ocurre en el límite IndexedDB, al fallar la segunda escritura. No simula cuota de un teléfono. La prueba comprueba mensaje de error, ausencia de confirmación y conservación del texto; reintenta, recarga y recupera una sola copia y un solo pendiente.

## Cierre y regresión

Se integró `implementation/mvp` en `550dc3a` (02 resuelto), conservando Tailwind y el plugin PWA, las dependencias de ambos tickets y la convención `PLAYWRIGHT_PORT`. La pantalla `/viabilidad/local` compone los controles shadcn y los tokens carbón/marfil/menta de 02; no incorpora operaciones del negocio.

- [Check completo después de integrar 02](check-final.txt): lint y tipos completan, cuatro pruebas Vitest pasan, build de producción genera SW con 14 recursos precargados, trece pruebas Chromium pasan. Incluye regresión de 01 y 02. Se omite intencionalmente una ejecución móvil duplicada del reinicio de proceso/actualización: ese caso se verifica en Chromium de escritorio; offline y cuota sí se verifican también con viewport móvil.
- Lint conserva tres avisos `react(only-export-components)` en archivos generados de shadcn (badge, button y toggle), ya presentes en 02; no hay avisos del código local. Los avisos de color de terminal de Node no afectan los resultados.
- Revisión visual de las capturas finales: texto y controles visibles, paneles con la identidad de 02 y errores distinguibles, sin cortes observados en escritorio y celular. [Offline escritorio](local-offline-escritorio.png), [offline celular](local-offline-celular.png), [fallo celular](fallo-almacenamiento-celular.png), [actualización con pendiente](actualizacion-con-pendientes.png).
- Esa revisión detectó un defecto real: al reabrir offline, el hook de registro reiniciaba su bandera y mostraba “Preparando…” pese a estar controlada la página por el SW. Se conserva [captura del defecto](reopen-status-red.png) y [regresión roja](reopen-status-red.txt). El estado ahora reconoce también el controlador activo. La regresión focalizada pasa en escritorio y móvil, junto con los dos casos de fallo/reintento ([cuatro pruebas verdes](reopen-status-green.txt)). La compilación del servidor de esas pruebas incluye el arreglo. Se repitió el caso focalizado de reinicio/actualización para conservar su captura con el estado corregido ([resultado](update-final.txt)).

## Reproducción

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
PLAYWRIGHT_PORT=4183 pnpm check
```

La suite de actualización abre un servidor local aislado en un puerto libre, construye la segunda versión en un directorio temporal y reinicia Chromium usando un perfil persistente; elimina ese perfil al terminar. El puerto configurable evita colisiones entre worktrees y no altera comportamiento del producto. La preparación PWA está habilitada en producción; `pnpm dev` no acredita offline.

## Límites

No se ha probado reinicio del SO, expulsión de almacenamiento, Android/iPhone físicos ni instalación PWA física. Un origen HTTPS confiado por el teléfono es necesario; el localhost usado aquí no prepara un celular remoto. El ticket 06 sigue siendo una puerta obligatoria. Las pruebas automatizadas no prometen permanencia ante borrado del navegador o pérdida de la única copia local. El mapa de planificación original permanece intacto.
