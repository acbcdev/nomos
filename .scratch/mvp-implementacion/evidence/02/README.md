# Ticket 02 — identidad visual verificada

Fecha: 2026-11-25 (America/Bogota). Rama `implementation/mvp-02`, base `c73f5cf` de `implementation/mvp`, ticket 01 resuelto. Seams confirmados por el usuario: controles públicos accesibles de la muestra e inspección visual/capturas responsive. Se conserva el mapa de planificación original.

## Entrega y límites

La entrada `/` muestra una composición sintética claramente identificada: Nomos, área de productos marfil con categorías y selección, cuenta grafito con importes grandes y paneles redondeados. Retícula, divisores y tipografía Manrope local; iconos Lucide consistentes. Carbón y grafito estructuran el conjunto, menta/lavanda/rosa distinguen apoyos. Las tres referencias originales se inspeccionaron completas antes de implementar.

Tres acentos accesibles en memoria cambian acciones, selección y foco. No hay selector de color libre: los presets dan contraste verificable sin añadir un ajuste de contraste arbitrario. El acento persistente por negocio pertenece al ticket 07. El formulario solo cambia un título de muestra; la cuenta siempre contiene datos fijos y advierte que seleccionar un producto no lo añade a una cuenta. No se registran ventas, cobros, permisos ni sincronizaciones; estas reglas no se simulan ni se acreditan mediante este ticket.

La alternativa de una superficie completamente grafito se descartó porque recarga el celular y reduce la contribución editorial marfil de las referencias 2/3. La implementación mantiene carcasa carbón, catálogo marfil y cuenta grafito.

Tailwind CSS v4 se integra por `@tailwindcss/vite`; alias `@` compartido por Vite y TypeScript. Se inicializó el registro oficial explícito `@shadcn`, base Base UI, estilo nova. El CLI 4.23.0 actual acepta `--preset nova --base base`; el nombre `base-nova` de la guía fue rechazado por el CLI sin modificar la configuración. Se ejecutaron `info`, búsqueda y `docs` y se leyeron las URLs de documentación antes de componer. Solo se añadieron Button, Dialog, Input, Field, Alert, ToggleGroup, Badge, Separator, Skeleton, Spinner y las dependencias Label/Toggle. El tamaño táctil compartido se adapta a 44 px o más. Se tradujeron etiquetas accesibles de los componentes al español.

## Reproducción

Entorno: Node 24.16.0, pnpm 12.16.1, React 19.3.1, TypeScript 7.0.2, Vite 8.3.8, Tailwind 4.3.5, Base UI 1.9.0, shadcn 4.23.0, Lucide 1.78.0, Manrope 5.3.0, Playwright 1.65.1, Vitest 5.1.1.

```sh
pnpm install --frozen-lockfile
PLAYWRIGHT_PORT=4182 pnpm check
pnpm dev
```

`PLAYWRIGHT_PORT` permite ejecutar los worktrees en paralelo; por defecto sigue siendo 4173. El servidor de e2e compila y sirve producción. La comprobación de tipos incluye DOM en los tests de navegador, cuyos callbacks se ejecutan dentro de Chromium.

## Ciclos rojo → verde y resultados

- [Rojo: acento](red-accent.txt), [verde: acento](green-accent.txt): la identidad pública continúa en español y el control accesible cambia la selección de acento.
- [Rojo: formulario](red-form.txt), [verde: formulario](green-form.txt): etiqueta vacía informa error asociado; una válida cambia el título y anuncia aplicación únicamente a la muestra.
- [Verificación completa](check.txt): lint, tipos, 2 pruebas de integración, compilación y 8 casos e2e pasan. Lint mantiene tres advertencias del patrón de exportación de variantes de los componentes shadcn, sin errores. Las advertencias `NO_COLOR`/`FORCE_COLOR` proceden del runner.
- [Navegador](browser.txt): entrada pública en español, tamaños, selección/categorías, formulario, acentos, diálogo, carga/error/bloqueo y reinicio de la muestra. La captura de colores espera a terminar las transiciones.

## Matriz esperado → observado

| Recorrido | Esperado | Observado |
| --- | --- | --- |
| 320, 390, 820 y 1440 px | Sin scroll horizontal; etiquetas completas, controles ≥44×44 px; prioridad móvil | Cumplido en ambos proyectos Chromium; imágenes inspeccionadas visualmente |
| Categorías y productos | Filtrar categoría y marcar selección sin alterar cuenta | Cumplido; el total fijo continúa en $ 12.000 COP |
| Menta/lavanda/rosa | Acción y selección comparten relleno, texto legible y foco visible | Cumplido; colores reales comprobados en navegador y contraste ≥4,5:1 |
| Diálogo por teclado | Enter abre, foco en Cerrar, Tab permanece dentro, Escape cierra y devuelve foco | Cumplido en escritorio y emulación móvil |
| Formulario inválido/válido | Error asociado y luego confirmación explícita de muestra | Cumplido, incluyendo etiqueta larga |
| Carga | Placeholder, texto y acción ocupada/deshabilitada | Cumplido; el selector permite terminar la demostración |
| Error | Icono, explicación y reintento explícito | Cumplido; reintento devuelve a Normal |
| Bloqueo | Candado, razón visible y acción deshabilitada | Cumplido; no se ejecuta ninguna operación |
| Recargar | Volver a datos de muestra originales | Cumplido; no se presenta como configuración guardada |

La inspección encontró una compresión de tarjetas causada por la altura fija original del componente. Se corrigió la altura y se incorporó una comprobación pública de dimensiones para impedir la regresión. Se verificó el contraste numérico de la [paleta, acentos y estados](contrast.md). Las capturas muestran el estado final sin transiciones. Se respeta `prefers-reduced-motion`. La refluencia a 320 px verifica el caso de ancho CSS reducido; no se afirma una prueba manual de zoom nativo ni de dispositivos físicos. La puerta física sigue siendo el ticket 06.

## Capturas

- [Celular 320 px](viewport-320.png), [celular 390 px](viewport-390.png), [tablet 820 px](viewport-820.png), [escritorio 1440 px](viewport-1440.png).
- [Diálogo lavanda y foco](dialog-lavanda.png), [diálogo rosa](dialog-rosa.png), [diálogo menta](dialog-menta.png).
- [Formulario inválido](form-invalid.png), [carga](state-carga.png), [error](state-error.png), [bloqueo](state-bloqueo.png).
