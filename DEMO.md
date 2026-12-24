<div align="center">

# Visual Walkthrough & Demo Guide

**`best-media-software-system-ever` — Authored in maximum-strict TypeScript (consumable by both plain JS and strict TS apps): Dual-backend DI (Jellyfin & Streaming OTT), `shared-browser-client-components@^0.1.15` Cinema `<sbc-video-player>`, `Shift+D` Layout Inspector, 7-target release packaging, gated CloudFront PR previews & multi-viewport visual E2E**

[![Composer README](https://img.shields.io/badge/Docs-README-0ea5e9.svg)](./README.md)
[![Targets: 7 Platforms](https://img.shields.io/badge/Targets-7%20Platforms-6366f1.svg)](#demo-3--7-target-multi-platform-release-composition--swjs)
[![Tests: 135 + 5 E2E](https://img.shields.io/badge/Tests-135%20Unit%2FInt%20%2B%205%20E2E-22c55e.svg)](#optional-live-runbook)
[![RFC Gate: v2.32 (77 Rules)](https://img.shields.io/badge/RFC%20Gate-v2.32%20(77%20Rules)-0ea5e9.svg)](#demo-4--single-repo-aws-cdk-wiring--granular-openwebclient-registry-sync)

**Jump to:** &nbsp; [**🏠 README →**](./README.md) &nbsp;·&nbsp; [**🎛️ Try `Shift+D` & Cinema Player →**](#hands-on-walkthrough-shiftd-layout-inspector--cinema-sbc-video-player) &nbsp;·&nbsp; [**🧭 6-Role Cost-Benefit →**](#6-role-stakeholder-deep-dive--cost-benefit-summary) &nbsp;·&nbsp; [**☁️ Sky-High Boundary Matrix →**](#sky-high-control-plane-overview-targets-backends--gates) &nbsp;·&nbsp; [**✅ Coverage Matrix →**](#coverage-matrix-happy-paths--sad-paths) &nbsp;·&nbsp; [**🎬 Demo 1: Dual-Backend DI →**](#demo-1--dual-backend-di-jellyfin-vs-streaming-ott-from-one-bundle) &nbsp;·&nbsp; [**🛠 Live Runbook →**](#optional-live-runbook)

</div>

> [!NOTE]
> Every screenshot and JSON capture below comes directly from this repository's composed `dist/` bundle running on the local CloudFront Functions JS 2.0 + S3 edge simulator (`build-once-spa-platform`) with headless Chromium—zero AWS credentials or live media server required.
>
> **Plain-English Intuition (High-Schooler Mental Model — RFC-005 Section 2.5):** Think of this demo like testing a single universal game controller and TV screen across seven living rooms and two different movie libraries (`Jellyfin` and `Streaming OTT`) without ever rewriting the buttons. You can open the live app, press **`Shift+D`** to test how the screen morphs from a phone to a `TV 720p D-Pad` living-room display, and launch the Cinema **`<sbc-video-player>`** to verify instant keyboard/remote playback controls.

## Hands-On Walkthrough: `Shift+D` Layout Inspector & Cinema `<sbc-video-player>`

Try both interactive proofs right now in the **[live GitHub Pages app](https://openwebclient.github.io/best-media-software-system-ever/)** (or locally after `npm run build && npm run dev:edge`):

### A. `Shift+D` 4-Control Layout & Device Inspector
1. Press **`Shift+D`** anywhere outside a text field to open the floating **Layout & Device Inspector** (`0px` visual footprint when closed, `0 KB` added to the Smart TV JS shell).
2. Click **`Strict Binding: ON`** to toggle **`OFF`** so live container overrides take effect immediately without reloading.
3. Click **`TV 720p D-Pad`** (or any of the 7 real `DeviceContext` presets: `Desktop 1440p`, `Desktop 1280p`, `Tablet 768p`, `Mobile 390p`, `TV 1080p D-Pad`, `TV 720p D-Pad`, `Console 720p`) and click **`⇄ Rotate`** to see navigation chrome adapt live across desktop top bar, mobile drawer, and 10-foot collapsed TV rail.
4. Drag the **`0 → 1` continuous scale slider** (`320px → 1920px`), then click **`Run 0→1 Sweep`** to watch the automated full-range sweep verify every mode transition with `0px overflow`.

### B. Cinema `<sbc-video-player>` (`shared-browser-client-components@^0.1.15`)
1. Click **Play** on any hero banner or catalog card to open `/watch/:id` and mount `<sbc-video-player>` with its integrated top/bottom cinema HUD, auto-hide idle fade, and caption-glide overlay.
2. Verify desktop keyboard + Smart TV remote LRUD controls:
   - **`Space` / `K`**: Play / Pause with instant on-screen toast
   - **`J` / `L`** or **`←` / `→`**: ±10s seek (hover/scrub the timeline for BIF thumbnail previews)
   - **`M`**: Mute / Unmute · **`0`–`9`**: Jump to `0%`–`90%` · **`C`**: Toggle Captions (VTT + JASSUB ASS/SSA anime rendering) · **`F`**: True edge-to-edge Fullscreen · **`PiP`**: Picture-in-Picture
   - **`I`** (or **`Stats`**): Toggle the live QoS/Stats overlay · **`Open URL`**: Load any direct HLS (`.m3u8`), DASH (`.mpd`), or MP4 stream (`Esc` closes) · **Arrow Keys**: Rove D-pad focus across the control row.

## Sky-High Control-Plane Overview (Targets, Backends & Gates)

Before diving into individual screenshots, view the **entire 7-target × 2-backend × edge-gate system matrix** from above, then isolate any individual target, backend, or security boundary in the live app (`https://openwebclient.github.io/best-media-software-system-ever/`) via **Dev Tools**:

| Boundary Axis | Stage 1: Sky-High Baseline (All Scopes) | Stage 2: Isolated Scope Projection | Stage 3: Active Adversarial Probe (`ALLOW` vs. `DENY`) | Stage 4: Plain-Language Blast-Radius Contrast |
| :--- | :--- | :--- | :--- | :--- |
| **7 Platform Targets (`targets/*.json`)** | `desktop-web`, `mobile-web`, `tizen` (`.wgt`), `webos` (`.ipk`), `vidaa`, `playstation`, `xbox` built from 1 core | Select any device target in Dev Tools → layout, mobile drawer vs. 10-foot LRUD focus, and OEM manifests adapt cleanly | Missing required `targetConfig` throws `TypeError` fail-fast at boot; `bench:tv` verifies `0` leaked listeners across 50 mount/unmount cycles | Maintaining 7 separate platform forks multiplies QA regressions and shipping cost by 7× |
| **Dual-Backend DI (`Jellyfin` vs. `OTT`)** | Both self-hosted Jellyfin (`Password` + `QuickConnect` + `/socket`) and commercial OTT (`Plans` + `OEM IAP`) run on 1 bundle | Switch backend source in Dev Tools or `/servers` → navigation rail exposes only capabilities supported by that backend | Disallowed routes/actions stay hidden; navigating away from `/watch/:id` deterministically tears down `<video>` & `JASSUB` workers | Tightly coupled UI/backend logic prevents reusing one player shell across commercial OTT and self-hosted media servers |
| **Edge Preview & Subpath Gate** | Root `/`, gated `/previews/pr-142/`, and `/releases/*` served from one private S3 OAC bucket | Switch between public root and gated QA preview | Unauthenticated `/previews/pr-142/` → `HTTP 403 no-store` at edge; valid `?preview_token` → `302` `HttpOnly` cookie unlock; missing JS chunk → clean `404` | Eliminates shared-staging collisions and prevents private QA builds from leaking publicly |
| **`Shift+D` Layout Inspector & Hero Preview Gate** | Live Display Matrix across `desktop`, `tablet`, `mobile`, `tv-10ft`, `tv-compact` + gated muted hero video preview | Press `Shift+D` → toggle `Strict Binding`, pick `TV 720p D-Pad` (7 presets), adjust `W×H` + `⇄ Rotate` + `0 → 1` scrub, or click `Run 0→1 Sweep` | `prefersReducedMotion`, `lowMemoryMode`, `saveData`, or TV `clientClass` deterministically suppress hero `<video>` (`data-preview-gated="suppressed"`); route leave releases `<video>` | Catches layout overflow and Smart TV decoder leaks before merge in `< 10s` while keeping TV shell `<= 35 KB` gzip |

## 6-Role Stakeholder Deep Dive & Cost-Benefit Summary

> **Assumptions:** `6`-engineer streaming client team · `$150/hr` blended rate · `26` bi-weekly releases/yr across `7` targets (`desktop-web`, `mobile-web`, `tizen`, `webos`, `vidaa`, `playstation`, `xbox`). See full assumptions and trade-offs in [`README.md`](./README.md#6-role-stakeholder-deep-dive--cost-benefit-analysis).

- **Product Designer:** Press `Shift+D` in the live app to toggle **`Strict Binding`**, dogfood all 7 device presets (including **`TV 720p D-Pad`**), `W × H` + **`⇄ Rotate`**, the **`0 → 1` continuous scale scrub**, and **1-click `Run 0→1 Sweep`** with `0px` box-containment violations, motion/memory-gated muted hero previews, and Cinema `<sbc-video-player>` HUD polish.
- **Staff Engineer:** Authored in maximum-strict TypeScript (consumable by both plain JS and strict TS apps); enforces a hard `<= 35.00 KB` gzip Smart TV shell budget (`34.86 KB` measured), `0` leaked listeners/plugins across 50 full lifecycle cycles (`npm run bench:tv`), Shadow-DOM-safe LRUD focus, and strict `MediaBackendContract` + Zero-Trust `BEX-*` DI boundaries.
- **EM / PM:** Delivers 7-platform feature parity from a single PR with edge-gated `/previews/pr-N/` QA URLs, **`v2.32`** (`77`-rule) executable RFC scorecards, and `spec/product-spec.json` 1:1 behavioral test bindings.
- **VP / CTO:** Avoids 5–7× multi-repo duplication and framework/vendor lock-in, backed by closed-loop post-deploy `version.json` + headless Chromium live-origin verification.
- **Founder / CEO:** Ships Day-1 across 7 consumer screens on a lean budget (`$0` GitHub Pages demo or zero-NAT AWS CDK OAC stacks) with MIT IP ownership and runtime switching between self-hosted Jellyfin and commercial OTT monetization (`BEX-*` leases + OEM IAP).
- **Academic / CS Researcher:** Models responsive chrome as a deterministic function `f(DeviceContext, ContainerDimensions, OverridePolicy)` paired with machine-verifiable `v2.32` (`77`-rule) RFC compliance checks and reproducible zero-dependency benchmarks for 50-cycle heap bounds, WCAG 2.1 AA Shadow-DOM audits, and RGBA PNG pixel-diffing.

| Dimension | Before (Fragmented Forks) | After (OpenClient Composer) | Conservative Monthly / Annual Delta |
| :--- | :--- | :--- | :--- |
| **7 Targets (`<= 35 KB` Core)** | 3–4 separate Web/TV repos (`180–450 KB` React/Vue shells) | 1 strict-TS core (`34.86 KB` gzip) emitting all 7 targets + `.wgt`/`.ipk` | **`140–240 eng-hrs/mo`** saved (**`$21k–$36k/mo`** / **`$252k–$432k/yr`**) |
| **Display Matrix + `Shift+D` Inspector** | Manual viewport QA & ad-hoc CSS breakpoints | Deterministic container matrix + `Shift+D` 4-control Inspector (`0 KB` TV JS cost) | **`20–35 eng-hrs/mo`** saved (**`$3k–$5.25k/mo`**) |
| **Zero-Trust QR Auth & `BEX-*` Leases** | Ad-hoc TV login + race-prone refreshes | RFC 8628 QR + single-flight refresh + authoritative `BEX-*` gates | **`15–25 eng-hrs/mo`** saved (**`$2.25k–$3.75k/mo`**) |
| **Post-Deploy Live Regression** | Manual spot-checks after CDN deploy | Automated `version.json` SHA poll + Chromium CDP box-containment gate | **`10–20 eng-hrs/mo`** saved (**`$1.5k–$3k/mo`**); `< 2 min` drift detection |

<details>
<summary><b>Table of Contents</b></summary>

- [Coverage Matrix: Happy Paths & Sad Paths](#coverage-matrix-happy-paths--sad-paths)
- [Demo 1 — Dual-Backend DI (Jellyfin vs. Streaming OTT from One Bundle)](#demo-1--dual-backend-di-jellyfin-vs-streaming-ott-from-one-bundle)
- [Demo 2 — Gated CloudFront PR Preview (`403` Edge Block -> `302` Bootstrap)](#demo-2--gated-cloudfront-pr-preview-403-edge-block---302-bootstrap)
- [Demo 3 — 7-Target Multi-Platform Release Composition & `sw.js`](#demo-3--7-target-multi-platform-release-composition--swjs)
- [Demo 4 — Single-Repo AWS CDK Wiring & Granular `@openwebclient/*` Registry Sync](#demo-4--single-repo-aws-cdk-wiring--granular-openwebclient-registry-sync)
- [Optional Live Runbook](#optional-live-runbook)

</details>

---

## Coverage Matrix: Happy Paths & Sad Paths

| Demo | Capabilities Demonstrated | Happy Paths | Sad Paths & Automated Guardrails |
| :--- | :--- | :--- | :--- |
| **[Demo 1](#demo-1--dual-backend-di-jellyfin-vs-streaming-ott-from-one-bundle)** | DI `MediaBackendContract` switching (`?backend=jellyfin` vs `?backend=ott`) | Navigation, hero, plans, admin console, music/books/photos, calendar, lists & community adapt dynamically from `backend.capabilities` | Missing required `targetConfig` fails fast at boot (`TypeError`); navigating away from `/watch/:id` stops playback automatically |
| **[Demo 2](#demo-2--gated-cloudfront-pr-preview-403-edge-block---302-bootstrap)** | `@build-once-spa/cdk-spa-preview` edge gating + `@build-once-spa/deploy-cli verify` | `?preview_token` `302` cookie bootstrap unlocks `/previews/pr-142/items/feature-001` cleanly in headless Chromium | Unauthenticated `/previews/pr-142/` blocked at edge (`403 no-store`); missing chunks return `404`; SHA mismatch fails `verify` (`ok: false`) |
| **[Demo 3](#demo-3--7-target-multi-platform-release-composition--swjs)** | `npm run build:all-targets` + `sw.js` generator + live Shadow-DOM WCAG (`?a11y=1`) & 3-viewport PNG pixel-diff E2E | Emits all 7 platform targets (`desktop-web`, `mobile-web`, `tizen` `config.xml`, `webos` `appinfo.json`, `vidaa`, `playstation`, `xbox`) + `sw.js` + `version.json` | Verifies WCAG AA contrast (`>= 4.5:1`), `0` Shadow-DOM WCAG errors across 4 live Chromium routes, `sw.js` 200 response, and exact RGBA pixel-diff (`<= 2%`) against committed golden PNG baselines across `1440×900`, `390×844`, and `1920×1080` |
| **[Demo 4](#demo-4--single-repo-aws-cdk-wiring--granular-openwebclient-registry-sync)** | `infra/createMediaHostingStack.mjs` + `scripts/sync-component-registry.ts` + live Jellyfin HTTP/WS (`test:jellyfin-live`) + TV budget/zero-leak gate (`bench:tv`) | Single-repo CDK props match `BuildOnceSpaConstructProps`; `registry:sync --write-npmrc` syncs all 14 `@openwebclient/*` packages; live HTTP + RFC 6455 `/socket` drives `jellyfin-push`; composer TV shell measures **34.86 KB gzip** with `0` leaked listeners/plugins across 50 cycles | CI fails if IaC/bundler/CI packages leak into runtime `dependencies`, if composer TV shell exceeds `35.00 KB` gzip or leaks listeners/plugins, or if `/System/Info/Public` is unreachable |

---

## Demo 1 — Dual-Backend DI (Jellyfin vs. Streaming OTT from One Bundle)

One strictly typed, zero-framework bundle adapts its entire navigation rail, catalog, playback negotiation, and flows dynamically from the injected `MediaBackendContract`:

### 1A. Jellyfin Backend DI Mode (`/` — Multi-Library, Live TV DVR, SyncPlay, 8-Tab Admin Console)

![Composed media app running at / with Jellyfin DI backend adapter](./docs/demo/assets/01-composer-jellyfin-root.png)

### 1B. Streaming OTT / SVOD Backend DI Mode (`/plans?backend=ott` — Paywall Plans, OEM IAP, Compliance)

![Identical composed bundle switched live to Streaming OTT DI on /plans?backend=ott](./docs/demo/assets/02-composer-ott-plans.png)

---

## Demo 2 — Gated CloudFront PR Preview (`403` Edge Block -> `302` Bootstrap)

### Sad Path — Unauthenticated Request Blocked at Edge (`403 no-store`, Zero S3 Hits)

![Unauthorized request to /previews/pr-142/ rejected at edge with 403](./docs/demo/assets/04-composer-preview-gate-403.png)

### Happy Path — One-Time `?preview_token` `302` Unlocks Deep Link (`/previews/pr-142/items/feature-001`)

![Unlocked PR preview deep link /previews/pr-142/items/feature-001 rendered cleanly after 302 cookie bootstrap](./docs/demo/assets/03-composer-pr-preview-deeplink.png)

---

## Demo 3 — 7-Target Multi-Platform Release Composition & `sw.js`

Running `npm run build:all-targets` composes all 7 declarative targets under `targets/*.json` into `dist/targets/<target>/`, stamping `version.json`, emitting an offline CacheStorage Service Worker (`sw.js`), and generating OEM packaging manifests (`config.xml` for Tizen `.wgt`, `appinfo.json` for webOS `.ipk`):

```bash
npm run build:all-targets
```

| Target | Output Directory | Extra Packaging / Hosting Artifacts |
| :--- | :--- | :--- |
| `desktop-web` | `dist/targets/desktop-web/` | `index.html` (`@build-once-spa/vite` bootstrap), `version.json`, `sw.js`, `release-target.json` |
| `mobile-web` | `dist/targets/mobile-web/` | `index.html`, `version.json`, `sw.js`, `release-target.json` |
| `tizen` | `dist/targets/tizen/` | `config.xml` (Samsung `.wgt` descriptor), `sw.js`, `version.json` |
| `webos` | `dist/targets/webos/` | `appinfo.json` (LG `.ipk` descriptor), `sw.js`, `version.json` |
| `vidaa`, `playstation`, `xbox` | `dist/targets/<target>/` | Target-tuned `DeviceContext` manifest, `sw.js`, `version.json` |

---

## Demo 4 — Single-Repo AWS CDK Wiring & Granular `@openwebclient/*` Registry Sync

- **Single-Repo AWS Hosting (`infra/createMediaHostingStack.mjs`):** Consumes `BuildOnceSpaConstruct` from `@build-once-spa/cdk-spa-preview` (`devDependencies`) via `attachMediaHosting(scope, id, config)` so this repo can provision its own S3 + CloudFront OAC + preview gating + canary stack from any CI workflow runner.
- **Injectable-Registry Consumer Sync (`npm run registry:sync`):** Delegates directly to `@build-once-spa/npm-publisher` to generate scoped `.npmrc` files (`--write-npmrc`) and verify all 14 `@openwebclient/*` packages against any injected `NPM_REGISTRY_URL`:

```bash
# Generate scoped .npmrc and inspect resolved @openwebclient/* dependency pins
npm run registry:sync -- --registry https://npm.pkg.github.com/ --write-npmrc
```

- **Live Jellyfin HTTP + `/socket` Integration (`npm run test:jellyfin-live`):** Verifies authentic `MediaBrowser` auth headers, `/System/Info/Public` discovery (`createServerRegistry`), `/PlaybackInfo` DirectPlay, `/Sessions/Playing/Progress` persistence, live RFC 6455 WebSocket `ForceKeepAlive` → `KeepAlive` + server-pushed `Playstate`/`LibraryChanged` reactions, and Admin/Metadata/Wizard REST mutations—running automatically against a zero-dependency local wire server in CI or against Docker via `JELLYFIN_LIVE_URL=http://localhost:8096 npm run test:jellyfin-live`.
- **SSR Reference Server & Live Chromium Hydration (`npm run serve:ssr`):** Serves SEO-indexed HTML with OpenGraph/JSON-LD (`TVSeries` on `/items/:id`, `VideoObject` on `/watch/:id`), `<style id="openclient-ssr-theme">`, and XSS-escaped `window.__OPENCLIENT_INITIAL_STATE__` via both Node `node:http` (`createSsrHttpServer`) and Web-Standard Edge Fetch (`createEdgeFetchHandler`), then hydrates cleanly into interactive `sbc-*` components (`tests/ssrChromiumHydration.test.ts`).
- **Smart TV Performance & Zero-Leak Gate (`npm run bench:tv`):** Verifies the entire 7-target composer client shell stays at **34.86 KB gzip** (`<= 35 KB` cap; full `dist-lib/` incl. Node SSR/release `<= 45 KB`) and completes 50 full `boot()` -> route navigation -> `bindViewEvents()` -> `unbind()` -> `stop()` cycles with `0` leaked DOM listeners, `0` remaining EventBus plugins, and bounded heap usage.
- **Live Shadow-DOM WCAG & PNG Pixel-Diff Gate (`npm run test:e2e`):** Executes `runA11yAudit(document, { requireMainLandmark: true, includeShadowDom: true })` live inside headless Chromium (`?a11y=1`) across `/`, `/plans?backend=ott`, `/calendar`, and `/books`, verifies live bidirectional container resize + `Shift+D` 4-control Layout Inspector E2E, and pixel-diffs fresh `1440×900`, `390×844`, and `1920×1080` PNG renders against committed baselines in `tests/baselines/` via a zero-dependency RGBA PNG decoder (`tests/helpers/pngPixelDiff.ts`).
- **Executable RFC PR Compliance Gate (`npm run rfc:score`):** `.github/workflows/rfc-compliance.yml` evaluates PR diffs against pinned `bbcawodu/engineering-rfcs@v2.32` (`77` rules, overrideable via `vars.RFC_REPO` / `--rfc-source`), enforcing `RFC-001`–`RFC-007` invariants (`FM-1`..`FM-5`), posting a `0–100` Markdown scorecard with exact fix suggestions, and uploading SARIF inline PR annotations.
- **Industry-Standard Package Hygiene:** Runtime `dependencies` contain only `@build-once-spa/runtime-base-path` and `shared-browser-client-components`, while `@build-once-spa/vite`, `@build-once-spa/cdk-spa-preview`, `@build-once-spa/deploy-cli`, and `@build-once-spa/npm-publisher` live cleanly in `devDependencies`.

---

## Optional Live Runbook

<details>
<summary><b>Run all builds, 7-target packaging, 135 unit/int + 5 E2E tests & live Docker Jellyfin locally</b></summary>

```bash
# Full verification (typecheck, AST RFC-001 lint, ES2022 + ES2017 builds, TV budgets, 7 targets, 135 unit/int + 5 E2E tests)
npm run typecheck
npm run lint
npm run build
npm run build:legacy
npm run build:all-targets
npm run bench:tv
npm run quality:check
npm test

# Serve composed dist/ on the local CloudFront + S3 edge simulator OR reference Node SSR server
npm run dev:edge
npm run serve:ssr
# Open http://127.0.0.1:4180/items/<id> to inspect SSR OpenGraph/JSON-LD + live client hydration
# Open http://127.0.0.1:4173/?backend=jellyfin or http://127.0.0.1:4173/?backend=ott

# Optional: connect & verify against a live local Jellyfin server via Docker
docker compose -f docker-compose.jellyfin.yml up -d
JELLYFIN_LIVE_URL=http://localhost:8096 npm run test:jellyfin-live
# Open http://127.0.0.1:4173/?backend=jellyfin-live&server=http://localhost:8096
```

</details>

---

## Where to Go Next

- **Status:** **End of Media Composer Walkthrough** — you now have the full 7-target build, Jellyfin/OTT DI, gated preview, and visual E2E guide.
- **Next Logical Steps:** [**🏠 Back to Composer README →**](./README.md) &nbsp;·&nbsp; [**🧭 Codebase Tour →**](./CODEBASE_TOUR.md) &nbsp;·&nbsp; [**🤝 Contributing Guide →**](./CONTRIBUTING.md)
