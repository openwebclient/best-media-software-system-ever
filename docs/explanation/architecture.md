<div align="center">

# Architecture Guide

**`best-media-software-system-ever` — Staged boot pipeline, 7 EventBus plugins, DI backend hydration, symmetric event wiring & 7-target release composition**

[![Back to README](https://img.shields.io/badge/Docs-README-0ea5e9.svg)](../../README.md)
[![Directory Structure](https://img.shields.io/badge/Docs-Directory%20Map-6366f1.svg)](../reference/directory-structure.md)
[![Testing & CI](https://img.shields.io/badge/Docs-Testing%20%26%20CI-22c55e.svg)](../how-to/testing-and-ci.md)

[<kbd>&nbsp;README&nbsp;</kbd>](../../README.md) [<kbd>&nbsp;Directory Structure&nbsp;</kbd>](../reference/directory-structure.md) [<kbd>&nbsp;Testing & CI&nbsp;</kbd>](../how-to/testing-and-ci.md) [<kbd>&nbsp;Localization&nbsp;</kbd>](../how-to/localization.md)

</div>

<details>
<summary><b>Table of Contents</b></summary>

- [Overview](#overview)
- [Runtime Composition Pipeline](#runtime-composition-pipeline)
- [Staged Initialization (`src/initApp/`)](#staged-initialization-srcinitapp)
- [Views, Selectors & Lifecycle Transitions (`src/views/`, `src/selectors/`)](#views-selectors--lifecycle-transitions-srcviews-srcselectors)
- [Multi-Target Release Composition (`src/release/`, `infra/`)](#multi-target-release-composition-srcrelease-infra)

</details>

---

## Overview

`best-media-software-system-ever` is a thin, strictly typed application and release composer. It never re-implements UI widgets, media engines, or deployment infrastructure—instead, it wires `shared-browser-client-components` and `build-once-spa-platform` together around declarative per-target JSON profiles (`targets/*.json`).

---

## Runtime Composition Pipeline

```mermaid
flowchart TD
    Config["Target Manifest (targets/*.json)"] --> InitBase["initRuntimeBasePath (@build-once-spa/runtime-base-path)"]
    Config --> InitDevice["initDeviceInfo (DeviceContext + VideoCapabilityProfile)"]
    InitBase --> InitRouter["initAppRouter (APP_ROUTES + subpath / file:// hash)"]
    InitDevice --> InitStore["initStoreAndPlugins (ReactiveStore + 7 EventBus Plugins)"]
    Backend["Injected MediaBackendContract (OTT or Jellyfin)"] --> Services["createMediaServices + hydrateBackend"]
    InitStore --> Services
    Services --> Controllers["MediaActionsController (Playback, Catalog, Account, Privacy, Admin)"]
    Controllers --> Views["mountMediaViews + VIEW_RENDERERS + bindViewEvents"]
    Views --> SBC["60 Modular sbc-* Web Components (14 Packages)"]
```

---

## Staged Initialization (`src/initApp/`)

`createMediaApp()` executes a deterministic, validated initialization sequence:

1. **Tier-A Config Validation:** Rejects missing required target configuration with explicit `TypeError` failures before booting.
2. **Runtime Base Path (`initRuntimeBasePath.ts`):** Resolves hosted root, PR subpath (`/previews/pr-*`), or packaged `file://` origin via `@build-once-spa/runtime-base-path`.
3. **Device Capabilities (`initDeviceInfo.ts`):** Builds `DeviceContext` and `VideoCapabilityProfile` from the target manifest and isolated platform detectors.
4. **Router, Deep-Links & Page State (`initAppRouter.ts`, `createMediaServices.ts`):** Mounts `APP_ROUTES` (`src/routes.ts`), including `/`, `/browse`, `/libraries`, `/library/:id`, `/details/:id`, `/player/:id`, `/open-media`, `/comics`, `/end-slate`, `/live-tv`, `/live-countdown/:id`, `/syncplay`, `/downloads`, `/cast`, `/music`, `/photos`, `/calendar`, `/lists`, `/community/:id`, `/servers`, `/metadata/:id`, `/wizard`, `/migration`, `/soft-register`, `/search`, `/watchlist`, `/history`, `/profiles`, `/profile-customize`, `/plans`, `/settings`, `/admin`, `/auth`, `/tos`, `/force-update`, `/session-expired`, `/onboarding`, and `/error`, backed by `createDeepLinkCoordinator`, `createPageStateSaver`, `createThemeManager`, `createConsentManager`, and `createIapBillingAdapter`.
5. **Reactive Store & 7 EventBus Plugins (`initStoreAndPlugins.ts`):**
   - `app-analytics` (`createAppAnalyticsPlugin`)
   - `playback-analytics` (`createPlaybackAnalyticsPlugin`)
   - `playback-telemetry` (`createPlaybackTelemetryPlugin`)
   - `stream-keep-alive` (`createStreamKeepAlivePlugin` — automated concurrent-stream lease renewal, `409` eviction, and stop/unload release)
   - `jellyfin-push` (`createJellyfinPushPlugin` — bridges live Jellyfin `/socket` `Playstate`, `GeneralCommand`, `SyncPlay`, and `LibraryChanged` pushes)
   - Route/state sync and lifecycle telemetry hooks
   - All 7 plugins tear down symmetrically on `app.stop()`.

---

## Views, Selectors & Lifecycle Transitions (`src/views/`, `src/selectors/`)

- **Atomic Selectors (`src/selectors/`):** All view renderers read normalized catalog, watchlist, history, profiles, Live TV, and UI slices through memoized selectors.
- **View Renderers (`src/views/routes/` & `src/views/renderers/`):** Strict 1-file-per-route DOM mount functions (`src/views/routes/*.ts`) + shared primitives (`src/views/renderers/`) instantiate `sbc-*` Custom Elements for every route, including `renderEndSlateView` (`sbc-end-slate`) and `renderLiveCountdownView` (`sbc-live-countdown`).
- **Symmetric Event Wiring (`src/views/bindViewEvents.ts` + `bindEcosystemEvents.ts` + `bindJellyfinEvents.ts` + `bindConsumerWebEvents.ts`):**
  - Captures bubbling `CustomEvent` messages from all 60 Web Components and returns a clean `unbind()` teardown function.
  - Routes VOD completion (`sbc-player-ended`) to `/end-slate` and handles `sbc-endslate-action` (`play-next`, `replay`, `select-similar`, `back`).
  - Handles live broadcast completion (`sbc-live-ended`) by pushing a user notification and auto-exiting cleanly to `/live-tv`.
  - Calls `app.stopPlayback()` automatically whenever navigating away from `/player/:id`.

---

## Multi-Target Release Composition (`src/release/`, `infra/`)

- **`composeRelease.ts`:** Bundles the browser entry with `@build-once-spa/vite`, stamps `version.json` via `@build-once-spa/deploy-cli`, emits an offline CacheStorage Service Worker (`sw.js`), and generates OEM packaging metadata (`oemManifests.ts` -> Tizen `config.xml` for `.wgt`, webOS `appinfo.json` for `.ipk`) for packaged TV targets.
- **`infra/createMediaHostingStack.mjs`:** Instantiates `BuildOnceSpaConstruct` from `@build-once-spa/cdk-spa-preview` to provision private S3 + CloudFront OAC + preview access gating + canary cache variance without duplicating CDK logic.

---

## CS, Algorithmic & Systems-Design Foundations

`best-media-software-system-ever` enforces quantitative runtime budgets and backpressure invariants at the composition layer:

- **TV Gzip Bundle Budget Invariants (`tests/integration/tvPerformanceBudget.integration.test.ts`):** Enforces hard constant-factor ceilings in CI (`<= 38 KB` gzipped TV shell, `<= 45 KB` gzipped `dist-lib` browser bundle) so Smart TV cold-start parse and compile latency stays bounded.
- **Additive Catalog Load-Test Clones (`src/routes/browse/__tests__/browseView.test.ts`):** Scales mock and live catalog rails deterministically with exact clone counts to stress-test sliding-window virtualization and filter latency under realistic `N`.
- **Live-Chat Backpressure (`#136`):** Planned bounded ring-buffer and token-bucket ingestion strategy for high-velocity live-event chat streams so bursty WebSocket frames degrade gracefully without starving UI main-thread frames.
