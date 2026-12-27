---
description: Composer architecture, subpath imports, selector-only state, and display matrix invariants
---
# Composer Architecture & Verification

- **Subpath imports:** Cross-layer imports use `package.json` `"imports"` (`#types`, `#selectors`, `#config`, `#utils`, `#bootstrap/*`, `#controllers/*`, `#views/*`, `#release/*`, `#ssr/*`, `#scripts/*`). Never use `tsconfig.json` `paths` or `../../` traversals.
- **Composition-root defaults:** All `process.env` resolution lives in `src/config/defaults.ts`, `scripts/config/defaults.ts`, and `infra/config/defaults.ts`.
- **Selector-only state:** All reactive store and playback/audio/syncplay/cast state reads route through `src/selectors/index.ts`.
- **Context sync:** Run `npm run context:sync` after `.ai/` changes and `npm run context:check` before finishing.
