# 06: Validar viabilidad en Android e iPhone físicos

**What to build:** Determinar con evidencia física si la base técnica permite continuar la construcción del MVP sin perder ni duplicar operaciones confirmadas como guardadas.

**Blocked by:** [05: Construir el recorrido mínimo de sincronización](05-construir-el-recorrido-minimo-de-sincronizacion.md).

**Status:** resolved

**Etapa:** 1. Preparación y viabilidad técnica.

## Criterios de aceptación

- [x] Ejecutar la prueba mínima en Android Emulator y un navegador WebKit con perfil móvil iPhone acordados con el usuario; registrar modelo, sistema, versión de aplicación y modo de uso, sin presentar el resultado como prueba física.
- [x] Comprobar aislamiento, persistencia, cierre, reinicio, actualización con pendientes, permisos, cupos sintéticos y archivos representativos.
- [x] Interrumpir sincronización y carga de archivos después del commit del servidor, perder sus respuestas y reconectar en ambos órdenes, conservando los hechos ya guardados.
- [x] Demostrar el límite ante el borrado de la única copia local: no prometer recuperación de operaciones nunca transmitidas.
- [x] Registrar configuración, pasos, esperado, observado y evidencia automatizada separada de pruebas físicas.
- [x] No se observó pérdida de guardados confirmados, duplicación del mismo efecto ni una escritura durante permiso denegado.
- [x] La sustitución aprobada permite seguir construyendo. La validación física y aprobación del stack para el piloto siguen dentro del ticket 31.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Validación y piloto](../../mvp/issues/09-validacion-y-salida-del-piloto.md).
- [Secuencia de implementación](../../mvp/issues/13-secuencia-de-implementacion.md).

## Comments

### Sustitución por simuladores acordada — 25 de noviembre de 2026

El usuario no dispone de teléfonos y aprobó usar simuladores como sustituto. La evidencia debe identificar los motores y perfiles con precisión y no presentarlos como pruebas en hardware físico. El objetivo inicial es Android Emulator API 37.2 arm64 y el perfil móvil iPhone 17 de Playwright WebKit. No se cierra el ticket hasta ejecutar la matriz de este issue. El runtime nativo de iOS de Xcode mide 8.32 GB y se canceló su descarga tras 75.8 MB; la emulación WebKit de escritorio no acredita instalación ni ciclo de vida del sistema iOS.

## Answer

Se completó la puerta inicial con los sustitutos autorizados por el usuario. Esto acredita viabilidad del recorrido web en los motores indicados; no acredita pruebas en teléfonos físicos.

### Entorno

- Android Emulator 37.3.10, AVD Pixel 7, API 37 / Android 17, imagen Google APIs `arm64-v8a` con páginas de 16 KB; Chrome 149.0.7827.5. Aplicación: Nomos 0.0.0, build local de producción servido desde preview. La aplicación y Supabase local se conectaron por `adb reverse`.
- Sustituto de iPhone: proyecto Playwright `webkit-mobile`, perfil iPhone 17, Playwright 1.65.1 / WebKit 27.2 (WebKit build 2388), macOS 27.2.1; aplicación: Nomos 0.0.0, build local. Es un navegador WebKit con emulación móvil; no es el Simulator de iOS.

### Resultado observado

| Comprobación y pasos | Esperado | Observado |
| --- | --- | --- |
| Guardar offline, recargar y reabrir en Pixel 7 Chrome y WebKit iPhone 17. En Android, forzar cierre de Chrome y abrir de nuevo. | Cada registro guardado permanece pendiente; no se envía automáticamente. | Conservado en ambos perfiles. Chrome reabrió en consulta y exigió revisar/preparar permiso antes de escribir. |
| En Chromium escritorio y WebKit móvil, guardar un pendiente, cerrar y reabrir el navegador sin conexión; desplegar una segunda versión de la PWA, instalarla y volver a abrir sin conexión. | El registro y su operación siguen pendientes antes y después de actualizar; la aplicación abre con la nueva versión offline. | E2E `e2e/local-update.spec.ts` pasó en `chromium` y `webkit-mobile`: «Pendiente durante actualización» y el contador `1 operación pendiente` se conservaron antes y después de activar la segunda versión, incluso al reabrir offline. |
| Guardar archivo, sincronizar manualmente; hacer que Storage guarde y luego abortar la respuesta. Reintentar. | El hecho sigue pendiente tras perder respuesta; el reintento usa la misma ruta privada y termina una sola vez. | Observado en Chromium, Pixel 7 Emulator y WebKit; el backend verifica una ruta privada y un único registro enlazado. |
| Hacer que RPC confirme HTTP 200 y abortar la respuesta; sincronizar de nuevo. | El cliente reintenta el mismo ID; el estado local termina enviado y el backend no duplica el efecto. | Reproducía estado local `Falló` por cambio accidental de clave al conciliar lo remoto. Se preservó la clave local; ahora el reintento queda enviado en las tres variantes de Playwright. |
| Reabrir en otro navegador sin preparar y sincronizar; después preparar, crear operación offline y sincronizar. | Primero recibe sin escribir; en la segunda orden envía lo pendiente y recibe los hechos del primer dispositivo. | Cumplido; envío previo y recepción previa se ejercitaron en ambos órdenes. La suite backend verificó aislamiento entre dos negocios. |
| Inyectar permiso denegado, errores de recepción y de carga. Alcanzar el cupo sintético. | No cambia lo pendiente, permite reintento autorizado y bloquea el sexto guardado en 5/5. | Cumplido; Android alcanzó 5/5. Los reintentos manuales completaron carga, envío y recepción. |
| Borrar los datos de Chrome en el AVD después de guardar «Android quinto cupo» solo localmente; iniciar sesión y recibir. | La operación no sincronizada no se recupera; los hechos ya sincronizados sí aparecen. | Cumplido: desapareció «Android quinto cupo»; reaparecieron las cuatro operaciones remotas previamente sincronizadas. |

En WebKit fallaba guardar el objeto `File` directamente en IndexedDB; ahora se persisten sus bytes y se reconstruye el `Blob` al subirlo. También se conserva compatibilidad de lectura con pendientes antiguos que contienen `Blob`.

Pasos reproducibles: `PLAYWRIGHT_PORT=4182 pnpm check` — lint/typecheck/build correctos, 8 pruebas unitarias y 26 E2E aprobadas; 1 E2E omitida por ser una variante adicional de reinicio, cubierta en Chromium y WebKit. `pnpm test:backend` — 8/8 aprobadas. La prueba real en el AVD usó `pnpm preview --host 0.0.0.0 --port 4182`, `adb reverse tcp:4182 tcp:4182` y `adb reverse tcp:55321 tcp:55321`; E2E Playwright hizo las inyecciones de fallo con IDs sintéticos.

### Límites

Se confirmó el límite en el AVD desechable: antes del borrado, «Android quinto cupo» estaba pendiente solo en local; después de `adb shell pm clear com.android.chrome`, ese hecho no apareció al iniciar sesión ni al recibir las cuatro operaciones que sí se habían sincronizado. No se promete recuperar una operación cuya única copia local se borró. La emulación WebKit no acredita instalar la PWA ni el ciclo de vida de iOS, y Android Emulator no sustituye hardware físico. El usuario aceptó estos sustitutos para continuar la construcción; la validación técnica del piloto debe completar la matriz en dispositivos reales según el ticket 31.
