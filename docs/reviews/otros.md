# Otros

- [x] **El lint revisa los scripts de `.claude` y `.agents`** — `.oxlintrc.json:L1-L29`
  **Por qué:** sin `ignorePatterns`, `pnpm lint` recorre las skills y scripts de agentes, y sus advertencias tapan las del código de la app.
  **Para qué:** que las advertencias del lint sean solo de `src/`. Propuesta: `"ignorePatterns": [".claude/**", ".agents/**"]`.
  Resuelto: `.oxlintrc.json:L4` ya tiene `ignorePatterns`.
