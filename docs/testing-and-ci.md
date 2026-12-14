# Testing & CI Guide (`best-media-software-system-ever`)

## Verification Commands

| Command | Purpose |
| :--- | :--- |
| `npm run typecheck` | Strict TypeScript check (`tsc --noEmit`) with zero escape hatches |
| `npm run build` | Emits `dist-lib/` and composes the default `desktop-web` release into `dist/` |
| `npm run build:all-targets` | Composes all 7 platform releases into `dist/targets/<target>/` (including Tizen & webOS manifests) |
| `npm run quality:check` | Enforces `.github/PULL_REQUEST_TEMPLATE.md` contract via `@build-once-spa/deploy-cli` |
| `npm test` | Runs all unit, DI integration, release packaging, and live edge Chromium E2E suites |
| `npm run dev:edge` | Serves composed `dist/` via `build-once-spa-platform` local CloudFront + S3 edge simulator |

---

## Test Coverage

### 1. Domain Unit Suites (`src/**/__tests__/*.test.mjs`)
- **Routes & Targets (`src/__tests__/`):** Validates all 7 target JSON profiles and route matchers.
- **Staged Init & Plugins (`src/initApp/__tests__/`):** Enforces Tier-A config validation (`TypeError` on missing keys), boots all staged gates, verifies all **6 EventBus plugins** (including `stream-keep-alive`), and asserts clean teardown on `app.stop()`.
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
