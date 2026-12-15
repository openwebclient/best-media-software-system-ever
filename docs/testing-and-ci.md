<div align="center">

# Testing & CI Guide

**`best-media-software-system-ever` — Unit tests, multi-target builds, live edge Chromium E2E, WCAG contrast & 3-viewport visual captures**

[![Back to README](https://img.shields.io/badge/Docs-README-0ea5e9.svg)](../README.md)
[![Tests: 29 Passing](https://img.shields.io/badge/Tests-29%2F29%20Passing-22c55e.svg)](#verification-commands)
[![Targets: 7 Platforms](https://img.shields.io/badge/Targets-7%20Platforms-6366f1.svg)](#verification-commands)

[README](../README.md) · [Architecture](./architecture.md) · [Directory Structure](./directory-structure.md) · [Contributing](../CONTRIBUTING.md)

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
| `npm run bench:tv` | Verifies composer `dist-lib/` `<= 30 KB` gzipped (**20.45 KB** measured) & `0` leaked listeners/plugins across 50 boot+route cycles |
| `npm test` | Runs all 29 unit, DI integration, TV budget/zero-leak, live Jellyfin HTTP/WS, release packaging, SW/Shadow-DOM WCAG, and pixel-diff Chromium E2E suites |
| `npm run test:jellyfin-live` | Runs the live Jellyfin REST + `/socket` integration suite (auto-uses local wire server or `JELLYFIN_LIVE_URL` Docker server) |
| `npm run dev:edge` | Serves composed `dist/` via `build-once-spa-platform` local CloudFront + S3 edge simulator |

---

## Test Coverage

### 1. Domain Unit Suites (`src/**/__tests__/*.test.mjs`)
- **Routes & Targets (`src/__tests__/`):** Validates all 7 target JSON profiles and route matchers.
- **Staged Init & Plugins (`src/initApp/__tests__/`):** Enforces Tier-A config validation (`TypeError` on missing keys), boots all staged gates, verifies all **7 EventBus plugins** (including `stream-keep-alive` and `jellyfin-push`), and asserts clean teardown on `app.stop()`.
- **Bootstrap & Controllers (`src/bootstrap/__tests__/`, `src/controllers/__tests__/`):** Tests backend hydration, playback/catalog actions, account/privacy actions, and admin/user operations.
- **Atomic Selectors (`src/selectors/__tests__/`):** Validates safe defaults on undefined/empty state and normalized slice reads.
- **Views & Event Wiring (`src/views/__tests__/`):** Verifies every route renderer (including `end-slate` and `live-countdown`), automatic `stopPlayback()` on player exit, VOD end -> `/end-slate`, `sbc-endslate-action`, `sbc-live-ended` -> `/live-tv`, and symmetric `unbind()` cleanup.

### 2. Multi-Backend Integration & Live Edge E2E (`tests/*.test.mjs`)
- **Composer Integration (`tests/composer.test.mjs`):** Exercises full Jellyfin DI and Streaming OTT DI workflows, real HTTP REST adapter boot, and hosted + packaged Smart TV (`.wgt` / `.ipk`) release composition.
- **Live Edge Preview E2E (`tests/liveEdgePreview.test.mjs`):** Serves the composed build behind the local CloudFront + S3 edge simulator under a gated PR preview subpath and runs headless Chromium happy/sad-path checks across both Jellyfin DI and OTT DI modes.

---

## CI/CD & Quality Gates

- **Reusable GitHub Actions Workflow:** `.github/workflows/preview-release.yml` calls `bbcawodu/Build-Once-SPA-Platform/.github/workflows/spa-preview-release.yml@main` for ephemeral per-PR HTTPS previews, live smoke verification, and immutable release promotion.
- **RFC-001 Static Audit:** Verifies `<= 150 LOC` per non-test source file, barrel `index.ts` files, zero sibling shims, zero `: any` / `@ts-*` suppressions, selector-only reads, and zero `navigator.userAgent` leaks in views or controllers.
