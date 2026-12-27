<div align="center">

# Testing & CI Guide

**`best-media-software-system-ever` — Unit tests, multi-target builds, live edge Chromium E2E, WCAG contrast & 3-viewport visual captures**

[![Back to README](https://img.shields.io/badge/Docs-README-0ea5e9.svg)](../../README.md)
[![Tests: 68 + 4 E2E](https://img.shields.io/badge/Tests-68%20Unit%2FInt%20%2B%204%20E2E-22c55e.svg)](#verification-commands)
[![Coverage Gate](https://img.shields.io/badge/Coverage-99.7%25%20L%20%7C%2082.2%25%20B%20%7C%2099.2%25%20F-10b981.svg)](#verification-commands)
[![Targets: 7 Platforms](https://img.shields.io/badge/Targets-7%20Platforms-6366f1.svg)](#verification-commands)

[<kbd>&nbsp;README&nbsp;</kbd>](../../README.md) [<kbd>&nbsp;Architecture&nbsp;</kbd>](../explanation/architecture.md) [<kbd>&nbsp;Directory Structure&nbsp;</kbd>](../reference/directory-structure.md) [<kbd>&nbsp;Contributing&nbsp;</kbd>](../../CONTRIBUTING.md)

</div>

> [!TIP]
> `npm test` verifies DI integration across both OTT and Jellyfin backends, `sw.js` offline worker emission, live Shadow-DOM WCAG 2.1 AA audits across 4 Chromium routes, and 3-viewport (`1440×900`, `390×844`, `1920×1080`) RGBA PNG pixel-diff visual regression against golden baselines.

## Verification Commands

| Command | Purpose |
| :--- | :--- |
| `npm run typecheck` | Strict TypeScript check (`tsc --noEmit`) with zero escape hatches |
| `npm run lint` | Runs the TypeScript AST RFC-001 architectural linter (`0 any`, `0 @ts-*`, `0` non-boundary casts) |
| `npm run build` | Emits `dist-lib/` and composes the default `desktop-web` release (including `sw.js`) into `dist/` |
| `npm run build:legacy` | Emits ES2017 legacy target (`tsconfig.legacy.json`) for Chromium 53–70 Smart TV WebViews |
| `npm run build:all-targets` | Composes all 7 platform releases into `dist/targets/<target>/` (including Tizen & webOS manifests) |
| `npm run quality:check` | Enforces `.github/PULL_REQUEST_TEMPLATE.md` contract via `@build-once-spa/deploy-cli` |
| `npm run bench:tv` | Verifies composer `dist-lib/` `<= 30 KB` gzipped (**24.60 KB** measured) & `0` leaked listeners/plugins across 50 boot+route cycles |
| `npm test` | Runs all unit, SSR/hydration, DI integration, cross-repo Security Plane wire integration, TV budget/zero-leak, live Jellyfin HTTP/WS, release packaging, SW/Shadow-DOM WCAG, production-fidelity, and pixel-diff Chromium E2E suites (`src/**/__tests__/*.test.ts`, `scripts/**/__tests__/*.test.ts`, `infra/**/__tests__/*.test.ts`, `tests/integration/*.integration.test.ts`, `tests/e2e/*.e2e.test.ts`) |
| `npm run test:coverage:gate` | Runs every non-E2E suite (unit, integration, CDK synthesis, token invariants, and the `src/__tests__/testGateManifest.test.ts` drift guard) and enforces RFC-001 §10.4 coverage safety floors (`lines >= 80%`, `branches >= 75%`, `functions >= 80%`) across `src/**`, `scripts/**`, and `infra/**` |
| `npm run test:e2e` | Builds `dist/` and runs the dedicated browser/visual E2E suites (`tests/e2e/e2eVisual.e2e.test.ts`, `tests/e2e/liveEdge.e2e.test.ts`, `tests/e2e/ssrChromiumHydration.e2e.test.ts`) plus the in-process production-fidelity gate (`tests/e2e/interactive.e2e.test.ts`) |
| `npm run build:ci` | CI build-once step: emits ES2017 legacy + all 7 targets + desktop `dist/` reusing the `dist-lib/` emitted by `typecheck` |
| `npm run test:coverage:gate:run` / `npm run test:e2e:run` | Run-only coverage gate / E2E suites against existing build artifacts (no rebuild) |
| `npm run verify:ci` | One-command local reproduction of the build-once merge-gate sequence |
| `npm run test:jellyfin-live` | Runs the live Jellyfin REST + `/socket` integration suite (auto-uses local wire server or `JELLYFIN_LIVE_URL` Docker server) |
| `npm run dev:edge` | Serves composed `dist/` via standalone `scripts/serve-edge.ts` static edge server |
| `npm run serve:ssr` | Launches the reference Node SSR server serving SEO-indexed HTML + `dist/` assets for `/`, `/details/:id`, `/player/:id`, and `/library/:id` |


## Merge-Gate Build-Once Contract

`.github/workflows/pr-merge-gate.yml` keeps the required `merge-gate / typecheck-lint-test-and-pr-gate` check and compiles/builds once per job:

| Merge-gate step | Command | What it does / consumes |
| :--- | :--- | :--- |
| Typecheck + emit | `npm run typecheck` | `tsc` emits `dist-lib/` once, then no-emit checks `tsconfig.infra.json` + `tsconfig.test.json`. |
| Lint | `npm run lint` | RFC-001 AST lint (`0 any`, `0 @ts-*`). |
| Build once | `npm run build:ci` | `build:legacy:run` -> `dist-legacy/`, `compose:all:run` -> `dist/targets/<target>/`, `compose:desktop:run` -> `dist/`; no repeated `build:lib`. |
| Coverage gate | `npm run test:coverage:gate:run` | Reuses `dist-lib/`/`dist/`; full non-E2E suites + `testGateManifest` drift guard + 80/75/80 floors. |
| E2E | `npm run test:e2e:run` | Reuses `dist/` + `dist-lib/`; Chromium E2E, SSR hydration, live edge, production fidelity. |
| Quality + PR gate | reusable defaults | Unchanged, fail-closed. |

- **Release Jellyfin drop-in:** `typecheck` emits `dist-lib/`, then `package:jellyfin-dropin:run` reuses it instead of calling `build:lib` again.
- **Preview/release (dormant AWS caller):** `preview-release.yml` keeps `test_command: npm test` (which emits `dist-lib/`) and uses `build_command: npm run compose:desktop:run` to reuse that emit when AWS vars are configured.
- **Local convenience scripts** stay self-building (`build`, `build:legacy`, `build:all-targets`, `test:coverage:gate`, `test:e2e`, `package:jellyfin-dropin`).
- **Deferred:** TypeScript project references/incremental caching and parallel package builds remain deferred (cold clean CI, emit/declaration parity risk, stale cache invalidation); no cache is persisted across jobs/commits.

### Evidence

- Baseline runs on `7e069a7`: merge gate `51864341444` ran `npm run typecheck` (`tsc` emit) then `build && build:legacy && build:all-targets` (two more `build:lib`/`tsc` + two desktop/all compose cycles) then `test:coverage:gate` (`build:lib` again) and `test:e2e` (`build`/`build:lib` + desktop compose again) — 5 `build:lib` cycles + 2 desktop composes. Firebase `51864341465` and Pages `51864340445` each build once; preview `51864341434` skipped (dormant AWS vars).
- After change: `tsc` emits once; `build:ci` does legacy + all-targets + desktop; coverage/E2E are run-only. Local `npm run verify:ci` result is recorded on PR #70's evidence; exact-SHA CI timing is recorded on the PR run.

### Rollback path

Revert `.github/workflows/pr-merge-gate.yml` to `build-command: npm run build && npm run build:legacy && npm run build:all-targets`, `test-command: npm run test:coverage:gate`, `extra-command: npm run test:e2e`; revert `release-jellyfin-dropin.yml`/`preview-release.yml` single lines and remove the additive `*:run`/`build:ci`/`verify:ci` scripts + this section. No caches to purge.

---

## Test Coverage

### 1. Domain Unit Suites (`src/**/__tests__/*.test.ts`)
- **Routes & Targets (`src/__tests__/`):** Validates all 7 target JSON profiles and route matchers.
- **Staged Init & Plugins (`src/initApp/__tests__/`):** Enforces Tier-A config validation (`TypeError` on missing keys), boots all staged gates, verifies all **7 EventBus plugins** (including `stream-keep-alive` and `jellyfin-push`), and asserts clean teardown on `app.stop()`.
- **Bootstrap & Controllers (`src/bootstrap/__tests__/`, `src/controllers/__tests__/`):** Tests backend hydration, playback/catalog actions, account/privacy actions, and admin/user operations.
- **Atomic Selectors (`src/selectors/__tests__/`):** Validates safe defaults on undefined/empty state and normalized slice reads.
- **SSR Route Renderer, Edge Fetch & HTTP Server (`src/ssr/__tests__/`):** Verifies OpenGraph/JSON-LD (`WebSite`, `TVSeries`, `VideoObject`), `404` handling, RTL direction, XSS-safe `window.__OPENCLIENT_INITIAL_STATE__` serialization, `ReactiveStore` hydration, Web-Standard Edge Fetch responses, and Node HTTP static/traversal guards.
- **Views & Event Wiring (`src/views/__tests__/`):** Verifies every route renderer (including `end-slate` and `live-countdown`), automatic `stopPlayback()` on player exit, VOD end -> `/end-slate`, `sbc-endslate-action`, `sbc-live-ended` -> `/live-tv`, and symmetric `unbind()` cleanup.

### 2. Multi-Backend Integration & Live Edge E2E (`tests/integration/` & `tests/e2e/`)
- **Composer Integration (`tests/integration/composer.integration.test.ts`):** Exercises full Jellyfin DI and Streaming OTT DI workflows, real HTTP REST adapter boot, and hosted + packaged Smart TV (`.wgt` / `.ipk`) release composition.
- **Live Edge Preview E2E (`tests/e2e/liveEdge.e2e.test.ts`):** Serves the composed build behind the local CloudFront + S3 edge simulator under a gated PR preview subpath and runs headless Chromium happy/sad-path checks across both Jellyfin DI and OTT DI modes.
- **Live Chromium SSR Hydration (`tests/e2e/ssrChromiumHydration.e2e.test.ts`):** Boots `createSsrHttpServer` against `dist/`, loads `/details/:id?a11y=1` in headless Chromium, and verifies SSR JSON-LD + theme CSS, `data-ssr-hydrated="1"`, `<sbc-content-details>` rendering, and `0` Shadow-DOM WCAG errors.

---

## CI/CD & Quality Gates

- **Reusable GitHub Actions Workflow:** `.github/workflows/preview-release.yml` calls `build-once-spa/Build-Once-SPA-Platform/.github/workflows/spa-preview-release.yml@main` for ephemeral per-PR HTTPS previews, live smoke verification, and immutable release promotion.
- **PR & `main` Merge Gate:** `.github/workflows/pr-merge-gate.yml` + `.github/rulesets/main-branch-protection.json` + `.github/CODEOWNERS` reject PRs and merges to `main` if strict TS, RFC-001 §7.5 AST lint, `test:coverage:gate` (`80/75/80`), `build:all-targets`, `test:e2e`, or PR template quality sections fail.
- **Test Classification Drift Guard:** Every `tests/` suite must be placed under `tests/integration/` (covered in `test:coverage:gate`) or `tests/e2e/` (covered in `test:e2e`) in `package.json`. `src/__tests__/testGateManifest.test.ts` fails fast when a unit test is left at top-level `tests/` or when a gate/e2e entry points at a missing file.
- **RFC-001 `v2.49` Static & Structural Audit (`98` rules: `43` static / `55` semantic):** Verifies `<= 150 LOC` soft / `<= 250 LOC` hard per non-test source file, barrel `index.ts` files, zero `: any` / `@ts-*` suppressions, 1:1 behavioral `__tests__/<module>.test.ts` mirroring (`#358`), Node `"imports"` `#...` + max relative depth 1 (`#359`), composition-root defaults (`#152`), living package docs sync (`#150`), selector-only reads, and zero `navigator.userAgent` leaks in views or controllers.

---

## Where to Go Next

- **Status:** You have the complete verification commands, build-once merge gate, and `v2.49` test pyramid for `best-media-software-system-ever`.
- **Next Logical Steps:** [**← How-To Guides**](./README.md) &nbsp;·&nbsp; [**🤝 Contributing Guide →**](../../CONTRIBUTING.md) &nbsp;·&nbsp; [**📚 Docs Hub →**](../README.md)
