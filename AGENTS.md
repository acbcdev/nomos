# Nomos

Domain vocabulary lives in `GLOSSARY.md` — read it when naming types, copy, or tests.

## File Naming

Enforced by `pnpm lint` (`.oxlintrc.json` → `unicorn/filename-case`):

- Feature React components (`src/<module>/*.tsx`): `PascalCase.tsx` (`BusinessTables.tsx`, `TableTile.tsx`).
- UI primitives (`src/components/ui/*.tsx`) and entry (`src/main.tsx`): `kebab-case.tsx`.
- Logic, hooks (`use-*.ts`), types (`*-types.ts`), styles (`*.css`), and E2E specs (`e2e/*.spec.ts`): `kebab-case`.
- Unit tests: match the exact basename of the subject file + `.test.ts` / `.test.tsx` (`BusinessNavigation.test.tsx`, `business-navigation-links.test.ts`).
