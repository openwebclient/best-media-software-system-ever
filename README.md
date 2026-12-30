<div align="center">

# Best Media Software System Ever

**Part of the OpenClient Media Ecosystem — Framework-agnostic multi-target media app composer authored in maximum-strict TypeScript (consumable by both plain JS and strict TS apps), stitching [`shared-browser-client-components`](https://github.com/openwebclient/openwebclient) (`^0.1.21`), ANY DI backend (OTT or Jellyfin), and [`build-once-spa-platform`](https://github.com/build-once-spa/Build-Once-SPA-Platform)**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Zero React / Vue](https://img.shields.io/badge/Frameworks-0%20React%20%7C%200%20Vue-22c55e.svg)](#problems-solved)
[![TypeScript Strict](https://img.shields.io/badge/TypeScript-Strict%20Authoring%20%7C%20JS%20%2B%20TS%20Consumers-3178C6.svg?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Targets: 7 Platforms](https://img.shields.io/badge/Targets-7%20Platforms-0ea5e9.svg)](#supported-targets--packaging-modes)
[![Web Components: 72](https://img.shields.io/badge/Web%20Components-72%20sbc--*-6366f1.svg)](#architecture-overview)
[![Tests: 150 passing](https://img.shields.io/badge/Tests-150%20passing-22c55e.svg)](./docs/how-to/testing-and-ci.md)
[![Coverage Gate](https://img.shields.io/badge/Coverage-98.6%25%20L%20%7C%2082.7%25%20B%20%7C%2094.9%25%20F-10b981.svg)](./docs/how-to/testing-and-ci.md)
[![Composer Budget: 36.68 KB Gzip](https://img.shields.io/badge/Composer%20Budget-36.68%20KB%20Gzip-10b981.svg)](#smart-tv-performance--zero-leak-gate-npm-run-benchtv)
[![RFC Gate: v2.49 (98 Rules)](https://img.shields.io/badge/RFC%20Gate-v2.49%20(98%20Rules)-0ea5e9.svg)](https://github.com/bbcawodu/engineering-rfcs)

**Jump to:** &nbsp; [**🚀 Live App ↗**](https://openwebclient-media.web.app/) &nbsp;·&nbsp; [**📚 Docs Hub →**](./docs/README.md) &nbsp;·&nbsp; [**🤖 AI Playbook →**](./docs/how-to/ai-assisted-development.md) &nbsp;·&nbsp; [**📊 6-Role ROI & Walkthrough →**](./docs/reference/stakeholder-roi-and-walkthrough.md) &nbsp;·&nbsp; [**🔐 Zero-Trust Auth & BEX-* Leases →**](./docs/reference/zero-trust-session-contract.md) &nbsp;·&nbsp; [**🐳 30s Self-Host & Drop-In ZIP →**](./docs/tutorials/01-jellyfin-self-host-quickstart.md) &nbsp;·&nbsp; [**🎌 Anime Playback Engine →**](./docs/explanation/anime-playback-engine.md) &nbsp;·&nbsp; [**📺 Install on LG / Samsung TV →**](./docs/how-to/device-installation-guide.md) &nbsp;·&nbsp; [**🛡️ TV Device-Lab Hardening →**](./docs/reference/device-lab-hardening.md) &nbsp;·&nbsp; [**🔴 Live Streaming →**](./docs/tutorials/02-live-streaming-broadcast-walkthrough.md) &nbsp;·&nbsp; [**🧭 Codebase Tour →**](./CODEBASE_TOUR.md) &nbsp;·&nbsp; [**🎬 Visual Demo →**](./DEMO.md) &nbsp;·&nbsp; [**☁️ Hosted Jellyfin →**](./docs/how-to/jellyfin-local-to-hosted-migration.md) &nbsp;·&nbsp; [**🏗️ Architecture →**](./docs/explanation/architecture.md) &nbsp;·&nbsp; [**🗺️ Directory Map →**](./docs/reference/directory-structure.md) &nbsp;·&nbsp; [**✅ Testing & CI →**](./docs/how-to/testing-and-ci.md) &nbsp;·&nbsp; [**🤝 Contributing →**](./CONTRIBUTING.md)

</div>

> [!TIP]
> MIT-licensed, vendor-neutral ("OpenClient Media") application composer with **zero React and zero Vue** dependencies—**authored in maximum-strict TypeScript (consumable by both plain JS and strict TS apps)**. Try the **[live `$0` GCP Firebase Hosting Spark build](https://openwebclient-media.web.app/)** or see **[`DEMO.md`](./DEMO.md)** for verified screenshots covering Jellyfin DI, OTT DI, gated PR previews, and 7-target packaging.
>
> **Plain-English Intuition (High-Schooler Mental Model — RFC-005 Section 2.5):** Think of a streaming app like a universal electric car chassis. Normally, companies build seven separate cars from scratch for laptops, phones, Samsung TVs, LG TVs, Hisense TVs, PlayStation, and Xbox—and hard-weld one fuel tank (backend) into each. Here, you build **one lightweight `<= 38 KB` chassis** using standard browser building blocks (`<sbc-*>` Custom Elements), snap in a small JSON config card for each screen shape, and plug in any backend adapter (a home Jellyfin server or a commercial OTT streaming service) without touching the dashboard UI.
>
> **Plain-Language Key Terms:** **Dependency Injection (DI)** = plugging in different backends (Jellyfin vs. commercial OTT vs. in-memory demo) through one shared interface without editing UI code · **Build-Once Promotion** = compiling one bundle per commit and running it on root domains, PR subpaths, or packaged TV `file://` apps without rebuilding · **Zero-Framework Web Components** = native browser HTML tags (`<sbc-*>`) instead of React/Vue so low-RAM Smart TVs stay fast · **LRUD (Left/Right/Up/Down)** = directional TV remote / game-controller focus navigation · **MSE / EME / QoS** = adaptive video streaming (HLS/DASH), encrypted DRM playback, and live playback quality diagnostics.

<details>
<summary><b>Table of Contents</b></summary>

- [Problems Solved](#problems-solved)
- [Clean-Core Open Media System, 3-Tier Compatibility & Distribution Posture](#clean-core-open-media-system-3-tier-compatibility--distribution-posture)
- [Interactive Highlights & 6-Role ROI Summary](#interactive-highlights--6-role-roi-summary)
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

- **Target fragmentation:** Maintaining separate builds for desktop/mobile web, Samsung Tizen, LG webOS, Hisense VIDAA, PlayStation, and Xbox duplicates routing, input handling, and packaging. Declarative JSON manifests under `targets/` compose all 7 target releases from one strict-TypeScript codebase.
- **Backend lock-in:** Hardcoding API calls blocks switching between commercial SVOD/OTT backends and self-hosted Jellyfin servers. Injecting a `MediaBackendContract` into `createMediaApp()` adapts navigation, auth flows, playback negotiation, Live TV DVR, SyncPlay, Cast, Music/Books/Photos players, Multi-Server Switcher, Metadata Editor, Setup Wizard, and the 8-tab Server Admin Console dynamically from `backend.capabilities`.
- **Re-implemented deployment & CI infrastructure:** Every runtime base-path, subpath deep-link, AWS CloudFront + S3 OAC stack, `version.json` stamp, and live smoke gate delegates directly to `build-once-spa-platform`.
- **Missing production playback lifecycle:** The composer wires 7 self-registering EventBus plugins—including concurrent-stream lease keep-alive (`createStreamKeepAlivePlugin`), real-time Jellyfin `/socket` push handling (`createJellyfinPushPlugin`), analytics, playback telemetry, and post-play `/end-slate` + `/live-countdown/:id` + live-end auto-exit transitions.

---

## Clean-Core Open Media System, 3-Tier Compatibility & Distribution Posture

OpenClient Media is distributed under a **Generic Clean-Core Open Media System** architecture so static web builds and Smart TV packages (`tizen`, `webos`, `vidaa`, `playstation`, `xbox`) remain store-safe, self-hostable, and free of vendor lock-in:

| Tier | Scope & Supported Sources | Distribution & Compliance Posture |
| :--- | :--- | :--- |
| **Tier 1 — Core In-Box (Store-Safe)** | Local media, generic HLS/DASH/MP4/M3U streams, public-domain / CC demo catalog, Jellyfin, PeerTube, Owncast, OvenMediaEngine, and Custom OpenClient OTT. | Bundled in-box with zero third-party trademarks, zero bundled scrapers, and zero embedded credentials. |
| **Tier 2 — Opt-In Official Developer-API Adapters** | Separate/opt-in integrations using official public APIs or privacy-enhanced embeds with BYO/self-hosted OAuth credentials (`openclient-security-plane`). | Strictly opt-in; DRM (`@openwebclient/playback-drm`) and Ads (`@openwebclient/media-ads`) are wired as pluggable composition-root adapters. Operators remain responsible for configuring modules and content sources under applicable laws and provider terms. |
| **Tier 3 — Remote HTTP/JSON Provider Protocol** | `@openwebclient/backend-contract` L0/L1 REST/JSON + WebSocket contract injected into `createMediaApp()`. | Keeps all 7 distributed web/TV/console clients 100% static, decoupled, and vendor-neutral. |

> [!NOTE]
> **Non-Affiliation / No-Hosted-Content Notice:** OpenClient Media (`best-media-software-system-ever`) is open-source media player software. It hosts no media content and is unaffiliated with any third-party streaming service.

---

## Interactive Highlights & 6-Role ROI Summary

Verify responsive craft and cinema playback directly in the **[live app](https://openwebclient-media.web.app/)** (or locally via `npm run build && npm run dev:edge`):

- **`Shift+D` 4-Control Layout Inspector:** Press **`Shift+D`** (`0 KB` added to the TV JS shell), toggle **`Strict Binding: OFF`**, click **`TV 720p D-Pad`** (among 7 `DeviceContext` presets + **`⇄ Rotate`**), scrub **`0 → 1`** (`320px → 1920px`), and run **`Run 0→1 Sweep`** (`0px overflow`).
- **Cinema `<sbc-video-player>` (`shared-browser-client-components@^0.1.21`):** Launch any title on `/player/:id` for auto-hiding HUD + caption glide, `Space`/`K`, `J`/`L` (`±10s` + BIF thumbs), `M`, `C` (VTT + JASSUB), `F`, `PiP`, `I` (QoS HUD), `Open URL`, and LRUD focus.

*Baseline assumptions: 6 frontend/TV engineers · `$150/hr` blended rate · 26 releases/yr across 7 targets · status quo = 3–4 fragmented Web/TV forks:*

| Capability Pillar | Status-Quo Baseline ("Before") | OpenClient Composer ("After") | Quantified Engineering & Cost Delta |
| :--- | :--- | :--- | :--- |
| **7 Targets from 1 `<= 38 KB` Core** | Separate Web/Mobile/TV/Console forks (`180–450 KB` React/Vue) | 1 strict-TS core (`36.68 KB` gzip client shell) + `targets/*.json` | **Saves ~`140–240 eng-hrs/mo`** (**`$252k–$432k/yr`**); ~`80–90%` smaller JS parse |
| **Display Matrix + `Shift+D` Dogfooding** | Manual viewport QA & physical TV lab cycles | Deterministic Display Matrix + `Shift+D` Inspector (`0 KB` TV JS) | **Saves ~`20–35 eng-hrs/mo`** (**`$3k–$5.25k/mo`**) in layout QA |
| **Zero-Trust QR Auth & `BEX-*` Leases** | Ad-hoc TV login + race-prone refreshes | RFC 8628 QR + single-flight `401` + `mapBexUiGate` | **Saves ~`15–25 eng-hrs/mo`** (**`$2.25k–$3.75k/mo`**) in auth triage |
| **Post-Deploy Live Origin Regression** | Manual post-CDN spot checks | Automated `version.json` SHA poll + Chromium CDP gate | **Saves ~`10–20 eng-hrs/mo`** (**`$1.5k–$3k/mo`**); `< 2 min` drift detection |

> **Full Reference:** See [6-Role Stakeholder Deep Dive, ROI & Interactive Walkthroughs](./docs/reference/stakeholder-roi-and-walkthrough.md) for the complete 6-role breakdown (**Product Designer · Staff Engineer · EM / PM · CTO · Founder / CEO · Academic / CS Researcher**), trade-offs (*when NOT to adopt*), and full `Shift+D` / `<sbc-video-player>` checklists.

---

## Architecture Overview

```mermaid
flowchart LR
    Targets["Declarative Target Profiles (desktop-web, mobile-web, tizen, webos, vidaa, playstation, xbox)"] --> Composer["Strict-TS App & Release Composer (createMediaApp + composeRelease)"]
    Backends["Injected Backend Adapter DI (Streaming OTT API or Jellyfin Server API)"] --> Composer
    SBC["shared-browser-client-components ^0.1.21 (72 Modular Web Components, 14 Packages, 14 Targets)"] --> Composer
    BOSP["build-once-spa-platform (runtime-base-path, vite, cdk-spa-preview, deploy-cli)"] --> Composer
    Composer --> Hosted["Hosted HTTPS Releases (S3 + CloudFront OAC + PR Previews + Canary)"]
    Composer --> Packaged["Packaged Smart TV Bundles (Tizen config.xml / webOS appinfo.json + file:// fallback)"]
```

---

## Prerequisites

- **Node.js** `>= 22.18.0` (native TypeScript type-stripping supported for `scripts/compose-release.ts` and tests)
- **npm** `>= 10`
- **Chromium / Google Chrome** *(optional)* — used automatically by live E2E browser smoke tests
- **Docker** *(optional)* — for running a zero-config local Jellyfin `10.10` + OpenClient stack via `docker compose up -d` ([30-Second Self-Host Quickstart →](./docs/tutorials/01-jellyfin-self-host-quickstart.md))

---

## Getting Started

```bash
npm install
npm run typecheck             # Strict TypeScript check (zero any / zero @ts-*)
npm run build                 # Compiles dist-lib/ + composes desktop-web release + stamps version.json
npm run build:all-targets     # Composes all 7 platform releases into dist/targets/<target>/
npm run package:jellyfin-dropin # Builds same-origin Jellyfin --webdir bundle + openclient-jellyfin-web.zip + .sha256
npm run quality:check         # Enforces PR template quality contract via @build-once-spa/deploy-cli
npm run rfc:score             # Scores PR diff against pinned RFC v2.49 manifest (98 rules: 43 static / 55 semantic)
npm run bench:tv              # Enforces <= 38 KB client TV shell gzip budget & 50-cycle zero-leak teardown gate
npm test                      # Runs unit, SSR/hydration, DI backend, zero-trust auth/BEX-*, TV budget & E2E suites
npm run test:jellyfin-live    # Runs live Jellyfin REST + /socket integration suite (or against JELLYFIN_LIVE_URL)
npm run test:e2e              # Runs cross-route headless Chromium E2E, SSR hydration, WCAG (`?a11y=1`) & PNG pixel-diff
npm run registry:npmrc        # Emits scoped .npmrc for any injected NPM_REGISTRY_URL via @build-once-spa/npm-publisher
npm run registry:sync         # Resolves & verifies published @openwebclient/sbc-* packages from the injected registry
npm run dev:edge              # Serves composed dist/ via standalone local static edge server
npm run serve:ssr             # Launches reference Node SSR server (OpenGraph/JSON-LD + hydrated state)
```

> **VS Code / IDE TypeScript References:** Run `npm install` and `npm run build:lib` to emit `dist-lib/*.d.ts`, then run **TypeScript: Restart TS Server** (`Cmd+Shift+P`) if the editor was opened beforehand.

---

## Backend Dependency Injection (OTT / Jellyfin Parity)

Inject any adapter implementing `MediaBackendContract` into `createMediaApp({ targetConfig, backend })`:

```ts
import {
  createJellyfinBackendAdapter,
  createStreamingOttBackendAdapter,
} from 'shared-browser-client-components';
import { createMediaApp } from './src/index.ts';

const jellyfinApp = createMediaApp({
  targetConfig,
  backend: createJellyfinBackendAdapter({ serverUrl: 'https://jellyfin.example.com' }),
});

const ottApp = createMediaApp({
  targetConfig,
  backend: createStreamingOttBackendAdapter({ baseUrl: 'https://api.ott.example.com' }),
});
```

In the browser build, switch live between adapters via `?backend=jellyfin`, `?backend=ott`, or `?backend=jellyfin-live&server=http://localhost:8096` (or using the header switcher).

> **Backend OpenAPI 3.1 (Swagger) Contracts:** The full 41-route AWS Serverless OTT + Zero-Trust Security backend matching `createStreamingOttBackendAdapter` is documented interactively in **[`openclient-security-plane` API Contracts](https://github.com/openwebclient/openclient-security-plane#4-api-contracts-openapi-31--swagger)** ([Security Swagger](https://editor.swagger.io/?url=https://raw.githubusercontent.com/openwebclient/openclient-security-plane/main/open-api.yaml) · [OTT Edge Swagger](https://editor.swagger.io/?url=https://raw.githubusercontent.com/openwebclient/openclient-security-plane/main/ott-open-api.yaml)).

---

## SSR Reference Server & Client Hydration (`src/ssr/`)

- **Runtime-agnostic route renderer (`src/ssr/renderSsrRoute.ts`):** Resolves `/`, `/details/:id` (`TVSeries` JSON-LD), `/player/:id` (`VideoObject` JSON-LD), `/library/:id`, known static routes, and HTTP `404` responses with OpenGraph metadata, canonical URLs, RTL `dir` attributes, `<style id="openclient-ssr-theme">`, and XSS-escaped `window.__OPENCLIENT_INITIAL_STATE__`.
- **Node HTTP & Edge Fetch adapters (`src/ssr/createSsrHttpServer.ts`):** Ships both a zero-dependency `node:http` reference server (`npm run serve:ssr` via `scripts/serve-ssr.ts`) with static asset serving + path-traversal guards and a Web-Standard Fetch handler (`createEdgeFetchHandler`) for Cloudflare Workers, Deno Deploy, and AWS Lambda@Edge.
- **Zero-waterfall client hydration (`src/ssr/hydrateInitialState.ts`, `src/browserEntry.ts`):** Reads `window.__OPENCLIENT_INITIAL_STATE__` on browser boot, reuses embedded `targetConfig`, pre-seeds `ReactiveStore`, and marks `data-ssr-hydrated="1"` (verified in headless Chromium via [`tests/e2e/ssrChromiumHydration.e2e.test.ts`](./tests/e2e/ssrChromiumHydration.e2e.test.ts)).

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

Enforced in CI via [`tests/integration/tvPerformanceBudget.integration.test.ts`](./tests/integration/tvPerformanceBudget.integration.test.ts):

| Benchmark Gate | Measured | CI Cap | Status |
| :--- | :--- | :--- | :--- |
| **7-Target Client TV Shell (`dist-lib/` excl. Node `ssr`/`release`, 49 JS files)** | **36.68 KB gzip** *(133.87 KB raw; full 59-file `dist-lib/` = 41.96 KB `<= 45 KB`)* | `<= 38 KB` | Pass |
| **50 Full `boot()` + Route Navigate + `bindViewEvents()` + `stop()` Cycles** | **`0` leaked DOM listeners, `0` remaining EventBus plugins** | `0` leaks | Pass |
| **V8 Heap Growth Across 50 Full Lifecycle Cycles** | **Bounded `< 40 MB`** *(~48 ms total runtime)* | `< 40 MB` | Pass |
| **Live Chromium Shadow-DOM WCAG (`?a11y=1`), SSR Hydration & 3-Viewport Pixel-Diff** | **`0` WCAG errors across 4 SPA routes + SSR `/details/:id`; pixel-diff `<= 2%`** | `0` errors / `<= 2%` | Pass |

---

## Strict Delegation to `build-once-spa-platform`

Only browser runtime packages (`@build-once-spa/runtime-base-path`, `shared-browser-client-components`) ship in `dependencies`; all bundler, AWS CDK IaC, CI verification, and npm registry sync tools live cleanly in `devDependencies` (with `"sideEffects": false` and `./legacy` ES2017 exports):

| Operational Requirement | Delegated Directly To | Dependency Scope | Integration Point |
| :--- | :--- | :--- | :--- |
| Runtime base-path, subpath routing & packaged `file://` fallback | `@build-once-spa/runtime-base-path` | `dependencies` *(runtime)* | `src/initApp/initRuntimeBasePath.ts`, `src/browserEntry.ts` |
| Synchronous `<head>` runtime bootstrap & Vite integration | `@build-once-spa/vite` | `devDependencies` *(build)* | `src/release/composeRelease.ts`, `vite.config.mjs` |
| AWS S3 + CloudFront OAC + preview gating + canary cache variance | `@build-once-spa/cdk-spa-preview` (`BuildOnceSpaConstruct`) | `devDependencies` *(single-repo `infra/`)* | `infra/createMediaHostingStack.mjs` |
| `version.json` stamping, split-cache deploy plans, live HTTP & Chromium smoke checks, PR quality gate | `@build-once-spa/deploy-cli` | `devDependencies` *(CI/test)* | `src/release/composeRelease.ts`, `package.json`, `tests/e2e/liveEdge.e2e.test.ts` |
| Injectable npm registry `.npmrc` rendering & published `@openwebclient/sbc-*` sync | `@build-once-spa/npm-publisher` | `devDependencies` *(registry sync)* | `src/release/componentRegistry.ts`, `scripts/sync-component-registry.ts`, `package.json` |
| Reusable CI/CD PR preview & release promotion | `build-once-spa/Build-Once-SPA-Platform/.github/workflows/spa-preview-release.yml@main` | `CI workflow_call` | `.github/workflows/preview-release.yml` |

---

## Connecting to a Live Local Jellyfin Server

```bash
# Option 1 (Hosted HTTPS App -> HTTP-only LAN Jellyfin via openclient-bridge):
npx @openwebclient/middleware --target http://<lan-jellyfin-host>:8096 --port 8787
# Enter http://127.0.0.1:8787 (or click "Use Bridge") in Settings -> Connect Jellyfin

# Option 2 (Local Docker + Edge Dev):
docker compose -f docker-compose.jellyfin.yml up -d
JELLYFIN_LIVE_URL=http://localhost:8096 npm run test:jellyfin-live
npm run build && npm run dev:edge
```

For cross-device HTTPS via Cloudflare Tunnel, Tailscale Serve, or Caddy, see the [Local-to-Hosted Jellyfin Migration Guide](./docs/how-to/jellyfin-local-to-hosted-migration.md).

---

## Documentation

- [Documentation Hub (Diataxis)](docs/README.md) — guided reading tracks across Tutorials, How-To Guides, Reference, and Explanation
- [Visual Walkthrough & Demo Guide (`DEMO.md`)](DEMO.md) — verified screenshots for Jellyfin DI, OTT DI, gated PR previews (`403` -> `302`), 7-target packaging & `registry:sync`
- [6-Role Stakeholder Deep Dive, ROI & Interactive Walkthroughs](docs/reference/stakeholder-roi-and-walkthrough.md) — full 6-role evaluation, cost-benefit assumptions, and `Shift+D` / Cinema `<sbc-video-player>` checklists
- [Architecture Guide](docs/explanation/architecture.md) — staged init pipeline, 7 EventBus plugins, DI backend hydration, view/event wiring, and multi-target release composition
- [Directory Structure](docs/reference/directory-structure.md) — annotated map of `src/`, `targets/`, `infra/`, `scripts/`, and `tests/`
- [Live Zero-Trust Auth, RFC 8628 QR & `BEX-*` Leases](docs/reference/zero-trust-session-contract.md) — `createZeroTrustSessionController` & `mapBexUiGate` Data Contracts
- [Smart TV Device-Lab Hardening](docs/reference/device-lab-hardening.md) — Tizen hardware media keys, root-back guards, and suspend/resume contracts
- [Testing & CI Guide](docs/how-to/testing-and-ci.md) — unit tests, multi-target build verification, live edge E2E Chromium checks, and RFC-001 `v2.49` quality gates
- [Localization Guide](docs/how-to/localization.md) — locale switching, RTL layout propagation, and `en-US` source workflow
- [Contributing Guidelines](CONTRIBUTING.md) — strict TypeScript, RFC-001 `v2.49` rules (`#358`, `#359`, `#152`, `#150`), and PR requirements
- [Security Policy](SECURITY.md) — vulnerability reporting, PoC policy, and hosting security boundaries
- [Code of Conduct](CODE_OF_CONDUCT.md) — community participation standards

---

## Where to Go Next

- **Status:** You have the multi-target app architecture, Jellyfin/OTT adapter overview, and deployment model.
- **Next Logical Steps:** [**🎬 Visual Walkthrough & Boundary Proof (`DEMO.md`) →**](./DEMO.md) &nbsp;·&nbsp; [**🧭 Codebase Tour →**](./CODEBASE_TOUR.md) &nbsp;·&nbsp; [**🤝 Contributing Guide →**](./CONTRIBUTING.md)
