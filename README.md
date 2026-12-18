<div align="center">

# Best Media Software System Ever

**Part of the OpenClient Media Ecosystem — Framework-agnostic, strictly typed TypeScript multi-target media app composer stitching [`shared-browser-client-components`](../shared-browser-client-components), ANY DI backend (OTT or Jellyfin), and [`build-once-spa-platform`](https://github.com/build-once-spa/Build-Once-SPA-Platform)**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Zero React / Vue](https://img.shields.io/badge/Frameworks-0%20React%20%7C%200%20Vue-22c55e.svg)](#problems-solved)
[![TypeScript Strict](https://img.shields.io/badge/TypeScript-Strict-3178C6.svg?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Targets: 7 Platforms](https://img.shields.io/badge/Targets-7%20Platforms-0ea5e9.svg)](#supported-targets--packaging-modes)
[![Web Components: 64](https://img.shields.io/badge/Web%20Components-64%20sbc--*-6366f1.svg)](#architecture-overview)
[![Tests: 135 + 5 E2E](https://img.shields.io/badge/Tests-135%20Unit%2FInt%20%2B%205%20E2E-22c55e.svg)](./docs/testing-and-ci.md)
[![Coverage Gate](https://img.shields.io/badge/Coverage-98.6%25%20L%20%7C%2082.7%25%20B%20%7C%2094.9%25%20F-10b981.svg)](./docs/testing-and-ci.md)
[![Composer Budget: 34.86 KB Gzip](https://img.shields.io/badge/Composer%20Budget-34.86%20KB%20Gzip-10b981.svg)](#smart-tv-performance--zero-leak-gate-npm-run-benchtv)

**Jump to:** &nbsp; [**🚀 Live App ↗**](https://openwebclient.github.io/best-media-software-system-ever/) &nbsp;·&nbsp; [**🧭 Product Designer → CTO Deep Dive →**](#product-designer--cto-deep-dive--cost-benefit-analysis) &nbsp;·&nbsp; [**🔐 Zero-Trust Auth & BEX-* Leases →**](./docs/zero-trust-session-contract.md) &nbsp;·&nbsp; [**🐳 30s Self-Host & Drop-In ZIP →**](./docs/jellyfin-self-host-quickstart.md) &nbsp;·&nbsp; [**🎌 Anime Playback Engine (JASSUB/Trickplay) →**](./docs/anime-playback-engine.md) &nbsp;·&nbsp; [**📺 Install on LG / Samsung TV →**](./docs/device-installation-guide.md) &nbsp;·&nbsp; [**🛡️ TV Device-Lab Hardening →**](./docs/device-lab-hardening.md) &nbsp;·&nbsp; [**🔴 Live Streaming (Twitch-Style) →**](./docs/live-streaming-broadcast-walkthrough.md) &nbsp;·&nbsp; [**🧭 Codebase Tour →**](./CODEBASE_TOUR.md) &nbsp;·&nbsp; [**🎬 Visual Demo →**](./DEMO.md) &nbsp;·&nbsp; [**☁️ Hosted Jellyfin Guide →**](./docs/jellyfin-local-to-hosted-migration.md) &nbsp;·&nbsp; [**🏗️ Architecture →**](./docs/architecture.md) &nbsp;·&nbsp; [**🗺️ Directory Map →**](./docs/directory-structure.md) &nbsp;·&nbsp; [**✅ Testing & CI →**](./docs/testing-and-ci.md) &nbsp;·&nbsp; [**🤝 Contributing →**](./CONTRIBUTING.md)

</div>

> [!TIP]
> MIT-licensed, vendor-neutral ("OpenClient Media") application composer with **zero React and zero Vue** dependencies—try the **[live `$0` GitHub Pages build](https://openwebclient.github.io/best-media-software-system-ever/)** or see **[`DEMO.md`](./DEMO.md)** for verified screenshots covering Jellyfin DI, OTT DI, gated PR previews, and 7-target packaging.
>
> **Plain-Language Key Terms:** **Dependency Injection (DI)** = swapping backends (Jellyfin vs. commercial OTT vs. in-memory demo) via a single contract without editing UI code · **Build-Once Promotion** = compiling one bundle per commit and running it on root domains, PR subpaths, or packaged TV `file://` apps without rebuilding · **Zero-Framework Web Components** = standard browser Custom Elements (`<sbc-*>`) instead of React/Vue so low-RAM Smart TVs stay fast.

<details>
<summary><b>Table of Contents</b></summary>

- [Problems Solved](#problems-solved)
- [Product Designer → CTO Deep Dive & Cost-Benefit Analysis](#product-designer--cto-deep-dive--cost-benefit-analysis)
- [Architecture Overview](#architecture-overview)
- [Prerequisites](#prerequisites)
- [Getting Started](#getting-started)
- [Backend Dependency Injection (OTT / Jellyfin Parity)](#backend-dependency-injection-ott--jellyfin-parity)
- [SSR Reference Server & Client Hydration (`src/ssr/`)](#ssr-reference-server--client-hydration-srcssr)
- [Supported Targets & Packaging Modes](#supported-targets--packaging-modes)
- [Smart TV Performance & Zero-Leak Gate (`npm run bench:tv`)](#smart-tv-performance--zero-leak-gate-npm-run-benchtv)
- [Strict Delegation to `build-once-spa-platform`](#strict-delegation-to-build-once-spa-platform)
- [Connecting to a Live Local Jellyfin Server](#connecting-to-a-live-local-jellyfin-server)
- [Documentation](#documentation)

</details>

---

## Problems Solved

Shipping one streaming client across browsers, Smart TVs, and game consoles typically forces teams into separate repos, duplicated release pipelines, and vendor-locked backends:

- **Target fragmentation:** Maintaining separate builds for desktop/mobile web, Samsung Tizen, LG webOS, Hisense VIDAA, PlayStation, and Xbox duplicates routing, input handling, and packaging. Here, declarative JSON manifests under `targets/` compose all 7 target releases from one strict-TypeScript codebase.
- **Backend lock-in:** Hardcoding API calls blocks switching between commercial SVOD/OTT backends and self-hosted Jellyfin servers. Injecting a `MediaBackendContract` into `createMediaApp()` adapts navigation, auth flows, playback negotiation, Live TV DVR, SyncPlay, Cast, Music/Books/Photos players, Multi-Server Switcher, Metadata Editor, Setup Wizard, and the 8-tab Server Admin Console dynamically from `backend.capabilities`.
- **Re-implemented deployment & CI infrastructure:** Every runtime base-path, subpath deep-link, AWS CloudFront + S3 OAC stack, `version.json` stamp, and live smoke gate is delegated directly to `build-once-spa-platform`.
- **Missing production playback lifecycle:** The composer wires 7 self-registering EventBus plugins—including concurrent-stream lease keep-alive (`createStreamKeepAlivePlugin`), real-time Jellyfin `/socket` push handling (`createJellyfinPushPlugin`), analytics, playback telemetry, and post-play `/end-slate` + `/live-countdown/:id` + live-end auto-exit transitions.

---

## Product Designer → CTO Deep Dive & Cost-Benefit Analysis

Different stakeholders evaluate a multi-target streaming client through distinct lenses. Below is how the architecture maps to each role—followed by an assumption-stated Before-vs-After cost-benefit comparison.

### Multi-Perspective Stakeholder Breakdown

- **Product Designer (Visual Craft, Accessibility & Responsive Dogfooding):**
  - **Deterministic Container Display Matrix:** Navigation chrome adapts live from `(DeviceContext × ContainerDimensions)` (`top-bar` on desktop, `drawer` on tablet/mobile, `collapsed-rail` on 10-ft TV) without reloads, backed by element-level box-containment E2E (`0px` overflow across `390px` → `1440px`).
  - **Progressive-Disclosure `Shift+D` Layout & Device Inspector:** Press `Shift+D` in the live app to unlock `Strict Binding`, click any of **7 `DeviceContext` presets** (including **`TV 720p D-Pad`**), enter exact `W × H` + **`⇄ Rotate`**, scrub the continuous **`0 → 1` scale bar** (`320px → 1920px`), or run a **1-click `0 → 1` Sweep**—all while keeping normal viewing chrome uncluttered (`0px` visual footprint when closed).
  - **Gated Muted Hero Previews:** Full-bleed cinema hero artwork automatically gates muted preview `<video>` strictly on `!prefersReducedMotion && !lowMemoryMode && !saveData && clientClass !== 'tv'`, releasing `<video>` cleanly on route change so low-RAM TVs and reduced-motion users never stutter.
- **Staff Engineer (Runtime Hygiene, Contracts & Zero-Leak Rigor):**
  - **Strict `<= 35.00 KB` Smart TV Shell Budget:** Zero React/Vue runtime overhead; the entire 7-target composer client shell (`dist-lib/`, excluding Node `ssr/` & `release/`) is CI-gated under `35 KB` gzip (`34.86 KB` measured), with the browser Layout Inspector template isolated cleanly in `public/index.html` (`0 KB` added to TV JS).
  - **50-Cycle Zero-Leak Lifecycle Gate & Shadow-DOM Safety:** Automated `bench:tv` proves `0` leaked DOM listeners and `0` dangling EventBus plugins across 50 full `boot() → navigate → stop()` cycles; global keyboard/LRUD listeners resolve `composedPath()[0]` so Shadow DOM inputs never steal focus or trigger shortcuts.
  - **Backend & Security-Plane DI:** Swapping Jellyfin vs. commercial OTT requires zero UI edits; `createZeroTrustSessionController` handles RFC 8628 QR activation, single-flight `401` refresh rotation, replay-revocation isolation, and server-authoritative `BEX-*` playback gates.
- **Engineering Manager / Product Manager (Delivery Velocity & Predictability):**
  - **Single-PR Multi-Platform Parity:** Features, localization (including RTL), and bug fixes ship across Web, Mobile Web, Tizen `.wgt`, webOS `.ipk`, VIDAA, PlayStation, and Xbox from one PR—eliminating cross-platform release drift and 7-way QA backlog skew.
  - **Ephemeral Gated Previews & Executable RFC Gates:** Every PR gets an isolated `/previews/pr-N/` CloudFront build (edge-gated `403` → `302` cookie unlock) and an automated `rfc:score` (`v2.16`) scorecard + `spec/product-spec.json` contract bound `1:1` to E2E tags.
- **VP Engineering / CTO (TCO, Risk Posture & Strategic Optionality):**
  - **Eliminates Vendor & Framework Lock-In:** Standard W3C Custom Elements (`<sbc-*>`) + `MediaBackendContract` DI protect multi-year media investments against framework churn (React/Vue major migrations) and backend vendor lock-in.
  - **Closed-Loop Production Verification:** Post-deploy live-origin regression polls `<canonical-url>/version.json` for exact commit SHA parity and runs headless Chromium CDP smoke + box-containment checks after merge—eliminating silent broken deploys on live origins.

### Before-vs-After Quantitative & Qualitative Cost-Benefit Analysis

> **Baseline Assumptions (Conservative Mid-Size Streaming Team):** `6` frontend/TV engineers · `$150/hr` fully-loaded blended engineering cost · bi-weekly release cadence (`26` releases/yr) across `7` targets (`desktop-web`, `mobile-web`, `tizen`, `webos`, `vidaa`, `playstation`, `xbox`) · status-quo baseline = `3–4` fragmented SPA/TV repos (React Web + legacy TV forks + manual staging deploys). Ranges are conservative engineering estimates, not guaranteed SLA numbers.

| Capability Pillar | Status-Quo Baseline ("Before") | OpenClient Composer ("After") | Quantified Engineering & Cost Delta | Qualitative Impact & Trade-Offs |
| :--- | :--- | :--- | :--- | :--- |
| **7 Targets from 1 `<= 35 KB` Core** | Separate Web, Mobile, Tizen, webOS, and Console forks (`180–450 KB` React/Vue bundles; 5–7× duplicated bug fixes & OEM builds) | 1 strict-TS codebase + declarative `targets/*.json` emitting all 7 targets + `.wgt`/`.ipk` manifests (`34.86 KB` gzip client shell) | **Saves ~`140–240 eng-hrs/mo`** (**`$21k–$36k/mo`**, **`$252k–$432k/yr`**) in duplicated feature/QA/packaging labor; **~`80–90%` smaller JS parse footprint** on 2019–2021 Smart TVs | **Gain:** Single-PR parity across 7 platforms + `0` leaked listeners across 50 boot cycles. **Trade-off / When NOT to adopt:** Teams targeting only modern Desktop Chrome with heavy React-only third-party widget dependencies may prefer React over zero-framework Custom Elements. |
| **Display Matrix + `Shift+D` `0 → 1` Dogfooding** | Ad-hoc CSS media queries + manual DevTools resizing + physical TV lab cycles for every layout tweak | Deterministic `(DeviceContext × ContainerDimensions)` Display Matrix + `Shift+D` 4-control Inspector (`Strict Binding`, 7 presets incl. `TV 720p D-Pad`, `W×H` + `⇄ Rotate` + `0→1` scrub, 1-click `0→1` Sweep) + gated muted hero preview | **Saves ~`20–35 eng-hrs/mo`** (**`$3k–$5.25k/mo`**) in responsive/TV layout QA & regression triage; `0 KB` added to TV JS shell | **Gain:** Designers & engineers reproduce `TV 720p D-Pad` and narrow-container bugs in `< 10s` locally. **Trade-off:** Emulated container simulation complements—but does not replace—final physical OEM DRM/hardware-key certification. |
| **Zero-Trust QR Auth & `BEX-*` Leases** | Ad-hoc password screens on TVs, race-prone token refreshes causing random logouts during transient `5xx` blips, client-side paywall checks | RFC 8628 QR activation (`createZeroTrustSessionController`), single-flight `401` refresh isolating transient `5xx`/`429` from replay revocation, server-authoritative `BEX-*` UI gates (`mapBexUiGate`) | **Saves ~`15–25 eng-hrs/mo`** (**`$2.25k–$3.75k/mo`**) in auth incident triage & support escalations; reduces avoidable mid-stream session drops on transient network blips | **Gain:** Prevents concurrent-stream abuse and token-replay leakage with deterministic UI remediation CTAs. **Trade-off:** Requires a server implementing the OpenAPI 3.1 Security Plane contract (optional via DI for local Jellyfin self-hosting). |
| **Post-Deploy Live Origin Regression** | Treating "PR CI green + merged" as done; stale CDN caches or live subpath/CORS errors discovered by end users | Automated `version.json` SHA polling + headless Chromium CDP smoke (`0` console/page/HTTP `>= 400` errors, hydrated DOM, 5-viewport box containment & `Shift+D` inspector E2E) | **Saves ~`10–20 eng-hrs/mo`** (**`$1.5k–$3k/mo`**) in post-release hotfixes & rollback coordination; catches live-origin drift in **`< 2 min`** post-merge | **Gain:** Turns "merged" into verifiable live-origin proof. **Trade-off:** Adds `~60–90s` to post-merge CI workflows (`$0` extra cloud cost on GitHub-hosted runners). |

---

## Architecture Overview

```mermaid
flowchart LR
    Targets["Declarative Target Profiles (desktop-web, mobile-web, tizen, webos, vidaa, playstation, xbox)"] --> Composer["Strict-TS App & Release Composer (createMediaApp + composeRelease)"]
    Backends["Injected Backend Adapter DI (Streaming OTT API or Jellyfin Server API)"] --> Composer
    SBC["shared-browser-client-components (64 Modular Web Components, 14 Packages, 14 Targets)"] --> Composer
    BOSP["build-once-spa-platform (runtime-base-path, vite, cdk-spa-preview, deploy-cli)"] --> Composer
    Composer --> Hosted["Hosted HTTPS Releases (S3 + CloudFront OAC + PR Previews + Canary)"]
    Composer --> Packaged["Packaged Smart TV Bundles (Tizen config.xml / webOS appinfo.json + file:// fallback)"]
```

---

## Prerequisites

- **Node.js** `>= 22.18.0` (native TypeScript type-stripping supported for `scripts/compose-release.ts` and tests)
- **npm** `>= 10`
- **Chromium / Google Chrome** *(optional)* — used automatically by live E2E browser smoke tests
- **Docker** *(optional)* — for running a zero-config local Jellyfin `10.10` + OpenClient stack via `docker compose up -d` ([30-Second Self-Host Quickstart →](./docs/jellyfin-self-host-quickstart.md))

---

## Getting Started

```bash
npm install
npm run typecheck           # Strict TypeScript check (zero any / zero @ts-*)
npm run build               # Compiles dist-lib/ + composes desktop-web release + stamps version.json
npm run build:all-targets   # Composes all 7 platform releases into dist/targets/<target>/
npm run package:jellyfin-dropin # Builds same-origin Jellyfin --webdir bundle + openclient-jellyfin-web.zip + .sha256
npm run quality:check       # Enforces PR template quality contract via @build-once-spa/deploy-cli
npm run rfc:score           # Scores PR diff against pinned RFC-001 v2.16 manifest (injectable --rfc-repo / --rfc-source)
npm run bench:tv            # Enforces <= 35 KB client TV shell gzip budget & 50-cycle zero-leak teardown gate
npm test                    # Runs all 140 unit, SSR/hydration, DI backend, zero-trust auth/BEX-*, TV budget/zero-leak, live Jellyfin HTTP/WS, multi-target, Shadow-DOM WCAG & pixel-diff Chromium E2E tests
npm run test:jellyfin-live  # Runs live Jellyfin REST + /socket integration suite (or against JELLYFIN_LIVE_URL)
npm run test:e2e            # Runs cross-route headless Chromium E2E, SSR hydration, live Shadow-DOM WCAG (`?a11y=1`) & 3-viewport PNG pixel-diff regression suite
npm run registry:npmrc      # Emits scoped .npmrc for any injected NPM_REGISTRY_URL via @build-once-spa/npm-publisher
npm run registry:sync       # Resolves & verifies published @openwebclient/sbc-* component packages from the injected registry
npm run dev:edge            # Serves composed dist/ via build-once-spa-platform local edge simulator
npm run serve:ssr           # Launches the reference Node SSR server (SEO OpenGraph/JSON-LD + hydrated state for /, /items/:id, /watch/:id)
```

---

## Backend Dependency Injection (OTT / Jellyfin Parity)

Inject any adapter implementing `MediaBackendContract` into `createMediaApp({ targetConfig, backend })`:

```ts
import {
  createJellyfinBackendAdapter,
  createStreamingOttBackendAdapter,
} from 'shared-browser-client-components';
import { createMediaApp } from './src/index.ts';

// Run the exact same composed app against a Jellyfin server:
const jellyfinApp = createMediaApp({
  targetConfig,
  backend: createJellyfinBackendAdapter({ serverUrl: 'https://jellyfin.example.com' }),
});

// Or swap in a production Streaming OTT / SVOD backend with zero UI changes:
const ottApp = createMediaApp({
  targetConfig,
  backend: createStreamingOttBackendAdapter({ baseUrl: 'https://api.ott.example.com' }),
});
```

In the browser build, switch live between adapters via `?backend=jellyfin`, `?backend=ott`, or `?backend=jellyfin-live&server=http://localhost:8096` (or using the header switcher).

> **Backend OpenAPI 3.1 (Swagger) Contracts:** The full 41-route AWS Serverless OTT + Zero-Trust Security backend matching `createStreamingOttBackendAdapter` is documented interactively in **[`openclient-security-plane` API Contracts](https://github.com/openwebclient/openclient-security-plane#4-api-contracts-openapi-31--swagger)** ([Security Swagger](https://editor.swagger.io/?url=https://raw.githubusercontent.com/openwebclient/openclient-security-plane/main/open-api.yaml) · [OTT Edge Swagger](https://editor.swagger.io/?url=https://raw.githubusercontent.com/openwebclient/openclient-security-plane/main/ott-open-api.yaml)).

---

## SSR Reference Server & Client Hydration (`src/ssr/`)

Client-only SPAs return blank shells to search crawlers and social link unfurlers on `/items/:id` and `/watch/:id`. The composer closes this gap with a runtime-agnostic SSR pipeline built on `renderSsrDocument` and `createThemeManager`:

- **Runtime-agnostic route renderer (`src/ssr/renderSsrRoute.ts`):** Resolves `/`, `/items/:id` (`TVSeries` JSON-LD), `/watch/:id` (`VideoObject` JSON-LD), known static routes, and HTTP `404` responses with OpenGraph metadata, canonical URLs, RTL `dir` attributes, `<style id="openclient-ssr-theme">`, and XSS-escaped `window.__OPENCLIENT_INITIAL_STATE__`.
- **Node HTTP & Edge Fetch adapters (`src/ssr/createSsrHttpServer.ts`):** Ships both a zero-dependency `node:http` reference server (`npm run serve:ssr` via `scripts/serve-ssr.ts`) with static asset serving + path-traversal guards and a Web-Standard Fetch handler (`createEdgeFetchHandler`) for Cloudflare Workers, Deno Deploy, and AWS Lambda@Edge.
- **Zero-waterfall client hydration (`src/ssr/hydrateInitialState.ts`, `src/browserEntry.ts`):** Reads `window.__OPENCLIENT_INITIAL_STATE__` on browser boot, reuses embedded `targetConfig` without blocking on `/release-target.json`, pre-seeds `ReactiveStore` with the SSR `selectedItem` / catalog snapshot, and marks `data-ssr-hydrated="1"` (verified end-to-end in headless Chromium via `tests/ssrChromiumHydration.test.ts`).

---

## Supported Targets & Packaging Modes

| Target ID (`targets/*.json`) | Device Class | Packaging / Hosting Mode | Key Capabilities |
| :--- | :--- | :--- | :--- |
| `desktop-web` | Desktop Browser (Chrome, Firefox, Safari, Edge) | Hosted HTTPS SPA | Pointer + Keyboard, Full Admin/SyncPlay/Cast/DVR |
| `mobile-web` | Mobile Browser (iOS Safari, Android Chrome) | Hosted HTTPS SPA | Touch + Responsive Layout, Offline Downloads |
| `tizen` | Samsung Smart TV | Packaged `.wgt` (`config.xml`) or Hosted | TV Remote LRUD, Spatial DOM Focus, `file://` Hash Routing |
| `webos` | LG Smart TV | Packaged `.ipk` (`appinfo.json`) or Hosted | TV Remote LRUD, Spatial DOM Focus, `file://` Hash Routing |
| `vidaa` | Hisense Smart TV | Hosted HTTPS or Packaged TV WebView | TV Remote LRUD, Conservative MSE Buffer Profile |
| `playstation` | PlayStation Console | Hosted HTTPS / Console WebView | W3C Gamepad API, Spatial DOM Focus |
| `xbox` | Xbox Console | Hosted HTTPS / Console WebView | W3C Gamepad API, Spatial DOM Focus |

---

## Smart TV Performance & Zero-Leak Gate (`npm run bench:tv`)

Enforced in CI via `tests/tvPerformanceBudget.test.ts`:

| Benchmark Gate | Measured | CI Cap | Status |
| :--- | :--- | :--- | :--- |
| **7-Target Client TV Shell (`dist-lib/` excl. Node `ssr`/`release`, 49 JS files)** | **34.86 KB gzip** *(133.87 KB raw; full 59-file `dist-lib/` = 41.96 KB `<= 45 KB`)* | `<= 35 KB` | Pass |
| **50 Full `boot()` + Route Navigate + `bindViewEvents()` + `stop()` Cycles** | **`0` leaked DOM listeners, `0` remaining EventBus plugins** | `0` leaks | Pass |
| **V8 Heap Growth Across 50 Full Lifecycle Cycles** | **Bounded `< 40 MB`** *(~48 ms total runtime)* | `< 40 MB` | Pass |
| **Live Chromium Shadow-DOM WCAG (`?a11y=1`), SSR Hydration & 3-Viewport Pixel-Diff** | **`0` WCAG errors across 4 SPA routes + SSR `/items/:id`; pixel-diff `<= 2%`** | `0` errors / `<= 2%` | Pass |

---

## Strict Delegation to `build-once-spa-platform`

Only browser runtime packages (`@build-once-spa/runtime-base-path`, `shared-browser-client-components`) ship in `dependencies`; all bundler, AWS CDK IaC, CI verification, and npm registry sync tools live cleanly in `devDependencies` (with `"sideEffects": false` and `./legacy` ES2017 exports):

| Operational Requirement | Delegated Directly To | Dependency Scope | Integration Point |
| :--- | :--- | :--- | :--- |
| Runtime base-path, subpath routing & packaged `file://` fallback | `@build-once-spa/runtime-base-path` | `dependencies` *(runtime)* | `src/initApp/initRuntimeBasePath.ts`, `src/browserEntry.ts` |
| Synchronous `<head>` runtime bootstrap & Vite integration | `@build-once-spa/vite` | `devDependencies` *(build)* | `src/release/composeRelease.ts`, `vite.config.mjs` |
| AWS S3 + CloudFront OAC + preview gating + canary cache variance | `@build-once-spa/cdk-spa-preview` (`BuildOnceSpaConstruct`) | `devDependencies` *(single-repo `infra/`)* | `infra/createMediaHostingStack.mjs` |
| `version.json` stamping, split-cache deploy plans, live HTTP & Chromium smoke checks, PR quality gate | `@build-once-spa/deploy-cli` | `devDependencies` *(CI/test)* | `src/release/composeRelease.ts`, `package.json`, `tests/liveEdge.test.ts` |
| Injectable npm registry `.npmrc` rendering (`--write-npmrc`) & published `@openwebclient/sbc-*` dependency sync | `@build-once-spa/npm-publisher` | `devDependencies` *(registry sync)* | `src/release/componentRegistry.ts`, `scripts/sync-component-registry.ts`, `package.json` |
| Reusable CI/CD PR preview & release promotion | `build-once-spa/Build-Once-SPA-Platform/.github/workflows/spa-preview-release.yml@main` | `CI workflow_call` | `.github/workflows/preview-release.yml` |

---

## Connecting to a Live Local Jellyfin Server

```bash
docker compose -f docker-compose.jellyfin.yml up -d
# Verify live server discovery & health against your Docker container
JELLYFIN_LIVE_URL=http://localhost:8096 npm run test:jellyfin-live
npm run build && npm run dev:edge
# Open http://127.0.0.1:4173/?backend=jellyfin-live&server=http://localhost:8096
```

---

## Documentation

- [Visual Walkthrough & Demo Guide (`DEMO.md`)](DEMO.md) — verified screenshots for Jellyfin DI, OTT DI, gated PR previews (`403` -> `302`), 7-target packaging & `registry:sync`
- [Architecture Guide](docs/architecture.md) — staged init pipeline, 7 EventBus plugins, DI backend hydration, view/event wiring, and multi-target release composition
- [Directory Structure](docs/directory-structure.md) — annotated map of `src/`, `targets/`, `infra/`, `scripts/`, and `tests/`
- [Live Zero-Trust Auth, RFC 8628 QR & `BEX-*` Leases (`docs/zero-trust-session-contract.md`)](docs/zero-trust-session-contract.md) — `createZeroTrustSessionController` & `mapBexUiGate` Data Contracts, single-flight `401` refresh, replay revocation, and dual-mode live wire tests
- [Smart TV Device-Lab Hardening (`docs/device-lab-hardening.md`)](docs/device-lab-hardening.md) — Tizen hardware media key registration, Tizen/webOS root-back exit confirmation guard, and W3C Page Visibility suspend/resume lifecycle contracts
- [Testing & CI Guide](docs/testing-and-ci.md) — unit tests, multi-target build verification, live edge E2E Chromium checks, and RFC-001 quality gates
- [Localization Guide](docs/localization.md) — locale switching, RTL layout propagation, and `en-US` source workflow
- [Contributing Guidelines](CONTRIBUTING.md) — strict TypeScript, RFC-001 modularity, selector discipline, and PR requirements
- [Security Policy](SECURITY.md) — vulnerability reporting, PoC policy, and hosting security boundaries
- [Code of Conduct](CODE_OF_CONDUCT.md) — community participation standards

---

## Where to Go Next

- **Status:** You have the multi-target app architecture, Jellyfin/OTT adapter overview, and deployment model.
- **Next Logical Steps:** [**🎬 Visual Walkthrough & Boundary Proof (`DEMO.md`) →**](./DEMO.md) &nbsp;·&nbsp; [**🧭 Codebase Tour →**](./CODEBASE_TOUR.md) &nbsp;·&nbsp; [**🤝 Contributing Guide →**](./CONTRIBUTING.md)
