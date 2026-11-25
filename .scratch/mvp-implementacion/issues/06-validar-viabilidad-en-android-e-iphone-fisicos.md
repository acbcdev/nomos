# 06: Validar viabilidad en Android e iPhone físicos

**What to build:** Determinar con evidencia física si la base técnica permite continuar la construcción del MVP sin perder ni duplicar operaciones confirmadas como guardadas.

**Blocked by:** [05: Construir el recorrido mínimo de sincronización](05-construir-el-recorrido-minimo-de-sincronizacion.md).

**Status:** resolved

**Etapa:** 1. Preparación y viabilidad técnica.

## Criterios de aceptación

- [ ] Ejecutar la prueba mínima en al menos un Android y un iPhone físicos; registrar modelo, sistema, versión de aplicación y modo de uso.
- [ ] Comprobar aislamiento, persistencia, cierre, reinicio, actualización con pendientes, permisos, cupos sintéticos y archivos representativos.
- [ ] Interrumpir sincronización y carga de archivos, perder respuestas y reconectar en ambos órdenes, conservando los hechos ya guardados.
- [ ] Demostrar los límites ante pérdida física o borrado de la única copia: no prometer recuperación de operaciones nunca transmitidas.
- [ ] Registrar configuración, pasos, esperado, observado y evidencia física separada de resultados automatizados.
- [ ] No avanzar con pérdida de guardados, duplicación del mismo efecto o acciones sin permiso. Revisar la pieza técnica que falle y repetir la evidencia afectada.
- [ ] Superar esta prueba permite seguir construyendo; la aprobación del stack para el piloto depende todavía de la validación completa del ticket 31.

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

- Android Emulator 37.3.10, AVD Pixel 7, API 37 / Android 17, imagen Google APIs `arm64-v8a` con páginas de 16 KB; Chrome 149.0.7827.5. La aplicación y Supabase local se conectaron por `adb reverse`.
- Sustituto de iPhone: proyecto Playwright `webkit-mobile`, perfil iPhone 17, Playwright 1.65.1 / WebKit 27.2 (WebKit build 2388), macOS 27.2.1. Es un navegador WebKit con emulación móvil; no es el Simulator de iOS.

### Resultado observado

- En ambos motores se guardó una operación y se recuperó offline tras recargar. En Android se cerró forzosamente Chrome y el pendiente sobrevivió al reinicio del proceso. Al reabrir, el dispositivo quedó en consulta hasta volver a verificar/preparar el permiso; el pendiente no se envió durante ese estado.
- En ambos motores se guardó un archivo representativo localmente y se sincronizó por la ruta privada. En WebKit fallaba guardar el objeto `File` directamente en IndexedDB; ahora se persisten sus bytes y se reconstruye el `Blob` al subirlo. También se conserva compatibilidad de lectura con pendientes antiguos que contienen `Blob`.
- Android alcanzó el cupo sintético 5/5 y bloqueó un sexto guardado. Un permiso de escritura denegado dejó el pendiente intacto. Fallos simulados al subir archivo y al publicar una operación también conservaron el pendiente; el reintento manual subió/envió cada operación una vez.
- WebKit completó reinicio del contexto y actualización PWA con pendientes conservados. La suite existente también inyectó fallos de envío, recepción y permiso, y completó los reintentos.
- Regresión final: `PLAYWRIGHT_PORT=4182 pnpm check` — lint/typecheck/build correctos, 7 pruebas unitarias y 26 E2E aprobadas; 1 E2E omitida por ser una variante adicional redundante de reinicio, cubierta en Chromium y WebKit. `pnpm test:backend` — 8/8 aprobadas.

### Límites

Se confirmó el límite en el AVD desechable: antes del borrado, «Android quinto cupo» estaba pendiente solo en local; después de `adb shell pm clear com.android.chrome`, ese hecho no apareció al iniciar sesión ni al recibir las cuatro operaciones que sí se habían sincronizado. No se promete recuperar una operación cuya única copia local se borró. La emulación WebKit no acredita instalar la PWA ni el ciclo de vida de iOS, y Android Emulator no sustituye hardware físico. El usuario aceptó estos sustitutos para continuar la construcción; la validación técnica del piloto debe completar la matriz en dispositivos reales según el ticket 31.
