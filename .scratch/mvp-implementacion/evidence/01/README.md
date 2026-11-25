# Evidencia — ticket 01

Fecha de ejecución: 2026-11-25. Rama: `implementation/mvp-01`, basada en `implementation/mvp` en `e9ed6fd`. Entorno: macOS/Darwin arm64, Node 24.16.0, pnpm 12.16.1. Versiones de paquetes: [versions.txt](versions.txt). Chromium 159.0.8154.6, revisión Playwright 1255.

## Límites de prueba acordados

- Pantalla pública de inicio (`App`) mediante Testing Library: comprueba identidad y propósito visibles, con React real y jsdom. Vitest queda disponible para reglas e integración; no se creó una regla ficticia del negocio.
- Arranque por el HTML público en navegador real: comprueba compilación servida, título, idioma, contenido accesible y ausencia de errores JavaScript. Se ejecuta en Chromium con vistas Desktop Chrome y Pixel 7 (emulación, no dispositivo físico).

## Ciclos rojo → verde

1. `pnpm test` sobre la demostración original: falla porque no existe el encabezado “Nomos” ([unit-red.txt](unit-red.txt)). Se reemplazan demostración y estilos por una pantalla mínima. La misma prueba pasa ([unit-green.txt](unit-green.txt)).
2. `pnpm test:e2e` con la pantalla nueva y el HTML original: falla porque recibe el título “nomos” y conserva `lang="en"`. Se corrigen título e idioma, y se retira el favicon de Vite. El registro conserva el fallo real ([browser-red.txt](browser-red.txt)).

## Reproducción

Desde un checkout limpio con los requisitos del README raíz:

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm check
pnpm dev --host 127.0.0.1 --port 5174 --strictPort
```

Esperado: instalación sin modificar el lockfile; desarrollo y compilación disponibles; lint y tipos sin errores; una prueba de integración y dos ejecuciones de navegador satisfactorias. La pantalla muestra “Nomos” y “Gestiona la operación de tu negocio y tu equipo.” en escritorio y celular. Resultados observados: todos los esperados se cumplieron. Registros de la ejecución final:

| Comprobación | Resultado | Evidencia |
| --- | --- | --- |
| Instalación sin `node_modules` ni `dist`, usando el store de pnpm | Exit 0, 143 paquetes, lockfile vigente sin resolución nueva | [clean-install.txt](clean-install.txt) |
| `pnpm check` tras la instalación limpia | Exit 0; lint, tipos, 1 prueba Vitest, build y 2 pruebas Chromium pasan | [check.txt](check.txt) |
| `pnpm dev --host 127.0.0.1 --port 5174 --strictPort` y GET `/` + `/src/main.tsx` | Vite listo; ambas solicitudes HTTP satisfactorias; título e idioma correctos | [dev-start.txt](dev-start.txt) |
| Revisión visual de capturas | Texto visible, sin cortes en escritorio y celular | [Escritorio](inicio-escritorio.png), [celular](inicio-celular.png) |

El primer intento de desarrollo con `--strictPort` en 5173 falló por un puerto ocupado ([dev-port-in-use.txt](dev-port-in-use.txt)); se verificó en 5174 y se detuvo el servidor de prueba. No se modificó el proceso existente. Los avisos `NO_COLOR`/`FORCE_COLOR` del entorno en los registros de navegador no afectan el resultado.

La instalación limpia se realizó moviendo los directorios generados previos a un directorio temporal, conservándolos fuera del checkout. El navegador se instaló con `pnpm exec playwright install chromium` antes de ejecutar el smoke. No se añadieron módulos genéricos, arquitectura de plugins ni capas preventivas.

## Alcance

No hay persistencia, backend, permisos ni reglas del negocio en este ticket. La verificación en celulares físicos corresponde al ticket 06; estos resultados no la sustituyen. El mapa de planificación original se conserva sin cambios.
