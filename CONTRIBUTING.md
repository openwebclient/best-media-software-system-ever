# Contributing to `best-media-software-system-ever`

Thank you for contributing to `best-media-software-system-ever`. This repository composes `shared-browser-client-components` and `build-once-spa-platform` into target-specific streaming client releases under strict TypeScript and RFC-001 modularity standards.

---

## Prerequisites & Local Setup

1. Install **Node.js `>= 22.18.0`** and **npm `>= 10`**.
2. Ensure sibling `shared-browser-client-components` has built `dist-lib/` (`npm run build:lib`) before running checks in this repository:

```bash
npm install
npm run typecheck
npm run build
npm run build:all-targets
npm test
```

---

## Engineering & Coding Standards

### 1. Strict TypeScript (Zero Escape Hatches)
- Compiled with `strict`, `noUncheckedIndexedAccess`, `noImplicitReturns`, `noUnusedLocals`, `noUnusedParameters`, `useUnknownInCatchVariables`, `isolatedModules`, `noImplicitOverride`, and `noFallthroughCasesInSwitch`.
- **Zero escape hatches:** Never use `: any`, `as any`, `@ts-ignore`, `@ts-expect-error`, or `@ts-nocheck`.

### 2. Framework-Agnostic & Delegation Invariants
- **Zero React and zero Vue:** Views compose `sbc-*` Custom Elements directly via DOM APIs and `CustomEvent` listeners.
- **Zero re-implementation of platform or shared primitives:**
  - Reusable UI components, media/DRM/ad/QoE controllers, and backend adapters belong in `shared-browser-client-components`.
  - Runtime base-path resolution, subpath rewriting, `version.json` stamping, and AWS CloudFront/S3 preview constructs belong in `build-once-spa-platform`.
- **Backend DI parity:** Every route, action, and view renderer must work cleanly under both Jellyfin and Streaming OTT capability profiles.

### 3. RFC-001 Modularity & State Discipline
- **File size budget:** Non-test source files must stay `<= 150 LOC`.
- **Barrel exports (`index.ts`):** Every `src/` subdirectory exposes an `index.ts` barrel with zero duplicate sibling shims.
- **Selector-only state reads:** Views and controllers must read state through `src/selectors/` (or shared library selectors), never raw nested `store.getState().*` chains.
- **Symmetric lifecycle cleanup:** Every listener attached in `bindViewEvents` / `bindEcosystemEvents` and every plugin registered in `initStoreAndPlugins` must be cleanly removed on `unbind()` / `app.stop()`.
- **Platform isolation:** Never read `navigator.userAgent` or vendor globals in `src/views/` or `src/controllers/`.

---

## Pull Request Process

1. **Single-focus PRs:** Keep each PR scoped to one clear problem, target, or view workflow.
2. **PR template contract:** Fill out `.github/PULL_REQUEST_TEMPLATE.md` completely (`npm run quality:check` enforces required sections).
3. **Tests required:** Add or update tests in `src/**/__tests__/*.test.mjs` or `tests/*.test.mjs` covering both happy and sad paths.
4. **Full local verification before PR submission:**

```bash
npm run typecheck
npm run build
npm run build:all-targets
npm run quality:check
npm test
```
