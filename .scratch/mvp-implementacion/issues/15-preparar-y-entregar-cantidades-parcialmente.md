# 15: Preparar y entregar cantidades parcialmente

**What to build:** Preparar y entregar productos por cantidad según la modalidad configurada, con pendientes visibles en cuentas de mesa y ventas sin mesa.

**Blocked by:** [12: Revocar celulares y resolver «Por revisar»](12-revocar-celulares-y-resolver-por-revisar.md); [13: Aplicar cambios sensibles y revisar horas dudosas](13-aplicar-cambios-sensibles-y-revisar-horas-dudosas.md).

**Status:** resolved

**Etapa:** 3. Atención compartida.

## Criterios de aceptación

- [x] Configurar seguimiento y registro habitual por tipo de atención; no imponer una secuencia universal.
- [x] Con seguimiento, mostrar preparación agrupada por cuenta y mesa cuando exista; quien prepara marca cantidades listas y atención marca las entregadas con sus permisos.
- [x] Distinguir cantidades pendientes, listas y entregadas y admitir entregas parciales sin darlas todas por terminadas.
- [x] Sin seguimiento no exigir cola ni marca de listo; lo registrado ya entregado no vuelve a preparación.
- [x] Registrar cada preparación y entrega con identificador único por movimiento y mostrar pendiente de comunicar durante el aislamiento.
- [x] Reintentar o transmitir de nuevo no repite cantidades; dejar conservados los excesos concurrentes para el comparador del ticket 16.
- [x] Sin comunicación entre celulares no prometer que cocina recibe cambios ajenos: la coordinación puede ser por voz o papel.

## Acuerdos aplicables

Leer los [acuerdos de ejecución y cierre](../README.md#acuerdos-de-ejecucion-y-cierre), incluida la identidad visual aprobada. Este ticket incluye el recorrido completo aplicable y su evidencia; no se cierra solo por instalar dependencias o dejar código sin verificar.

## Fuentes

- [Mapa de planificación resuelto](../../mvp/map.md).
- [Turno y flujos manuales](../../mvp/issues/02-turno-y-flujos-manuales.md).
- [Colaboración y cupos offline](../../mvp/issues/05-autoridad-y-cupos-offline.md).
- [Navegación, chat y controles](../../mvp/issues/11-navegacion-chat-y-controles.md).

## Answer

La configuración separa el seguimiento de preparación para Mostrador y Para llevar y queda en la revisión sensible del negocio. Cada cuenta conserva la regla que tenía al abrirse. Con seguimiento, la cuenta muestra sus cantidades pendientes, listas y entregadas; cada preparación y entrega parcial es un movimiento separado con UUID y hora del dispositivo. La cola conserva ese UUID sin conexión y la sincronización manual vuelve a enviarlo sin repetir cantidades. Los excedentes quedan almacenados para conciliación posterior.

Sin seguimiento no aparece la cola de preparación ni se puede marcar listo; la venta permite registrar lo ya entregado y las entregas pendientes se pueden terminar según la política de cobro.

Verificación: `pnpm backend:reset`, `pnpm test:backend` (11/11) y `pnpm typecheck` pasaron. El recorrido de interfaz en Playwright Chromium cubrió preparación de 2 de 3, entrega de 1, preparación y entrega offline de otra unidad, y sincronización manual; pasó 1/1. La evidencia y los pasos están en [evidence/15/README.md](../evidence/15/README.md). Chromium es un simulador; no acredita hardware ni comunicación entre celulares aislados.
