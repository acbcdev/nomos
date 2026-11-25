# Guía para el ticket 06 — NO EJECUTADA

Esta guía no acredita Android ni iPhone físicos, reinicio del sistema operativo, instalación desde Safari/Chrome ni comportamiento de expulsión de almacenamiento. Es trabajo pendiente del ticket 06. El reinicio automatizado de Chromium en 03 usa un perfil persistente en disco y no equivale a reiniciar un teléfono.

## Preparación real

1. Servir una compilación de producción de Nomos mediante un origen HTTPS con certificado válido y confiado por ambos teléfonos. Mantener el MISMO origen (esquema, host y puerto) al actualizar. `http://localhost` funciona en el ordenador de prueba; una IP LAN con HTTP no es un contexto seguro en el celular y no sirve para verificar Service Worker/PWA. Este checkout no configura un dominio, certificado ni túnel público. Preparar ese origen es un prerrequisito, no una prueba ya ejecutada.
2. Compilar con `pnpm install --frozen-lockfile` y `pnpm build`. Publicar `dist` con fallback de navegación a `index.html`, tipos MIME correctos y actualización de `sw.js` sin caché HTTP persistente. Conservar la compilación A para poder comparar con la B.
3. Registrar fecha, modelo, versión de SO, versión de Chrome Android/Safari iOS, URL HTTPS, compilación/commit, estado de instalación y espacio libre. Usar dispositivos físicos con navegación normal. Repetir en pestaña y aplicación instalada; no asumir equivalencia entre Safari y su instalación.

## Recorrido y resultado esperado

1. Abrir `/viabilidad/local` conectado. Esperar “Disponible sin conexión”. Escribir una etiqueta única (por ejemplo `Android-A-001`) y guardar. Ver “Guardado en este dispositivo. Pendiente de transmitir.”, el registro y `1 operación pendiente`. Guardar también otro registro: deben existir dos registros y dos pendientes.
2. Activar modo avión y apagar Wi-Fi. Recargar, cerrar la aplicación completamente y abrir de nuevo. Recuperar las etiquetas y ambos pendientes; guardar otra etiqueta offline y verificar tres pendientes. Registrar vídeo/capturas antes y después y evidencia de ausencia de red.
3. Con la red aún desactivada, reiniciar físicamente el teléfono y volver a abrir. Recuperar las tres etiquetas y los tres pendientes. No limpiar datos, desinstalar ni cambiar de origen entre pasos.
4. Reconectar solo para desplegar/descargar una compilación B con un cambio visual identificable. Conservar los tres pendientes. Recargar si el navegador necesita detectar el SW nuevo. Pulsar “Actualizar aplicación” cuando aparezca. Ver la compilación B con los mismos registros y pendientes. La actualización no se activa sola; texto sin guardar bloquea su botón hasta guardar o vaciar el campo.
5. Volver a modo avión, recargar, cerrar y volver a abrir. La compilación B, los tres registros y los tres pendientes deben seguir disponibles. Repetir después de reinicio físico.
6. Si el entorno permite reproducir denegación/cuota agotada, registrar los pasos reales. Intentar guardar una etiqueta nueva: no debe mostrarse confirmación, debe aparecer “No se guardó…” y conservarse el texto para reintentar. Tras recuperar espacio/permisos, reintentar y reabrir: solo debe existir la copia confirmada con su pendiente. No presentar la inyección automatizada de 03 como cuota física agotada.

## Registro de resultados pendiente

Por dispositivo y modo, anotar esperado, observado, prueba de origen seguro/control por SW, número de registros/pendientes antes y después, archivos de evidencia y cualquier fallo. Un fallo de conservación bloquea la viabilidad; no marcar aprobado por una captura de instalación. La expulsión por SO/navegador y el borrado de datos no se han probado aquí. Borrar la única copia local o cambiar de origen puede perder lo nunca transmitido; no inventar recuperación ni respaldo en nube.
