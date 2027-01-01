# Nomos

Domain vocabulary lives in `GLOSSARY.md` — read it when naming types, copy, or tests.

## File Naming

Enforced by `pnpm lint` (`.oxlintrc.json` → `unicorn/filename-case`):

- All source, test, style, E2E, and prototype files use `kebab-case` (`business-tables.tsx`, `table-tile.tsx`, `use-sales.ts`, `index.css`, `device-member-switch.spec.ts`).
- Unit tests match the exact basename of the subject file + `.test.ts` / `.test.tsx` (`business-navigation.test.tsx`, `business-navigation-links.test.ts`).
- `*-types.ts` files hold types only; if a file also exports runtime helpers/constants, name it by its role (`*-model.ts`, `read-home.ts`, etc.).
- Use `GLOSSARY.md` terms in filenames (e.g. `member`, not `person`; `shift`, not `turn`) and avoid vague names (`*-data.ts`, `*-utils.ts`).
