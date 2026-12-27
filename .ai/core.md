<div align="center">

# AGENTS.md — OpenClient Media Composer

**AI agent operating contract for the multi-target, zero-framework OTT media application composer (Web, PWA, Tizen, webOS, VIDAA, PlayStation, Xbox, Jellyfin drop-in).**

**Jump to:** &nbsp; [**🏠 README →**](./README.md) &nbsp;·&nbsp; [**🗺️ Codebase Tour →**](./CODEBASE_TOUR.md) &nbsp;·&nbsp; [**🎬 Demo →**](./DEMO.md) &nbsp;·&nbsp; [**🏗️ Architecture →**](./docs/explanation/architecture.md)

</div>

---

## Governing Standards & Mechanical Invariants

Follow **RFC-001**, **RFC-002**, **RFC-003**, **RFC-004**, **RFC-005**, and **RFC-006** across every edit:

- **Thin View Composition & Zero Platform Leaks (`MUST`):** Keep views declarative — zero raw `fetch()`, zero `eval()`/`new Function()`, zero `navigator.userAgent` or OEM globals outside `platform/`, zero React/Vue imports, zero inline `style=` attributes, zero raw `#hex` literals outside theme tokens, and zero direct `.getState()` reads outside `src/selectors/`.
- **Build-Once & Multi-Target Determinism (`MUST` / `SHOULD`):** Never bake environment URLs or subpath prefixes at compile time; resolve base paths at runtime via `@build-once-spa/runtime-base-path`, use Node `package.json` `"imports"` (`#...`) instead of deep `../../` parent traversals or `tsconfig.json` `paths`, keep `.nvmrc` aligned with `package.json` `"engines"`, and keep `process.env` reads only in composition-root `config/defaults.ts` modules.
- **Strict TypeScript, Defensive Boundaries & Testing (`MUST`):** Zero `: any`, `@ts-*`, unsafe `as` casts, `!` non-null assertions, or silent empty `catch {}` blocks; `<= 150 LOC` soft / `<= 250 LOC` hard ceiling; leaf-only `types.ts` / `types/` modules; 1:1 co-located `__tests__/<module>.test.ts` unit tests covering `src/**`, `scripts/**`, and `infra/**`; integration and E2E suites isolated under `tests/integration/` and `tests/e2e/`.
- **AI Governance & Zero-Stub Discipline (`MUST`):** Never claim build/test/deploy checks pass without running them *after* the final edit; zero unimplemented stubs; zero fabricated URLs or benchmarks; edit `.ai/core.md` and `.ai/modules/*.md`, then run `npm run context:sync` and `npm run context:check`.

## Required Verification Before Completing Changes

```bash
npm run typecheck && npm run lint && npm run build && npm run build:legacy && npm test && npm run test:coverage:gate && npm run quality:check && npm run context:check && npm run build:all-targets
```
