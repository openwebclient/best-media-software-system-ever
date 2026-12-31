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
- [L2 Consumer Stratification (L0 -> L1 -> L2)](#l2-consumer-stratification-l0---l1---l2)
- [Runtime Composition Pipeline](#runtime-composition-pipeline)
- [Boot, Closed-World Enums & Domain-Owned Lazy Seams](#boot-closed-world-enums--domain-owned-lazy-seams)
- [Staged Initialization (`src/initApp/`)](#staged-initialization-srcinitapp)
- [Views, Selectors & Lifecycle Transitions (`src/views/`, `src/selectors/`)](#views-selectors--lifecycle-transitions-srcviews-srcselectors)
- [Multi-Target Release Composition (`src/release/`, `infra/`)](#multi-target-release-composition-srcrelease-infra)

</details>

---

## Overview

`best-media-software-system-ever` is a thin, strictly typed application and release composer. It never re-implements UI widgets, media engines, or deployment infrastructure—instead, it wires `shared-browser-client-components` and `build-once-spa-platform` together around declarative per-target JSON profiles (`targets/*.json`).

---

## L2 Consumer Stratification (L0 -> L1 -> L2)

The workspace enforces a strict three-tier dependency direction so lower layers never import from the composer:

| Layer | Package / Repo | Responsibility | Consumed By |
| --- | --- | --- | --- |
| **L0 (Platform)** | `@build-once-spa/*` (`app-boot`, `client-router`, `runtime-base-path`, `vite`, `deploy-cli`, `cdk-spa-preview`) | Boot pipeline, history/hash routing, subpath/origin resolution, Vite bundling, CloudFront/S3 CDK | L1, L2 |
| **L1 (Shared Libraries)** | `@openwebclient/*` (`app-kit`, `backend-contract`, `backend-jellyfin`, `backend-ott`, `core`, `ui-*`) | Framework-agnostic `sbc-*` Web Components, tiered view registry, backend contracts, theme tokens | L2 |
| **L2 (Composer)** | `best-media-software-system-ever` (`src/`, `server/`, `infra/`) | Target manifests, closed-world runtime state, route-to-view wiring, lazy chunk boundaries, release packaging | End-user targets |

Because L2 only imports **downward** into L0 and L1, L0/L1 packages remain reusable across apps without circularity. Within L2, `src/shared/state/` holds pure state and closed-world contracts, `src/app/bootstrap/` owns reachability and backend selection, and `src/routes/` owns per-route DOM mounting.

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

## Boot, Closed-World Enums & Domain-Owned Lazy Seams

### Closed-World Enums & Runtime Type Guards

Rather than passing open-ended strings across boot, connection, and route boundaries, L2 defines frozen closed-world enums paired with `Set`-backed type guards:

- **`BOOT_ERROR_CODE` & `CONNECTION_STEP`** (`src/shared/state/jellyfinConnectionStore.ts`):

```ts
export const BOOT_ERROR_CODE = Object.freeze({
  NETWORK: 'ERR-NET-001',
  AUTH: 'ERR-AUTH-001',
} as const);
export type BootErrorCode = (typeof BOOT_ERROR_CODE)[keyof typeof BOOT_ERROR_CODE];

export const CONNECTION_STEP = Object.freeze({
  DISCONNECTED: 'disconnected',
  PROBING: 'probing',
  CONNECTED: 'connected',
  AUTHENTICATING: 'authenticating',
  SIGNED_IN: 'signed-in',
} as const);
export type JellyfinConnectionStep = (typeof CONNECTION_STEP)[keyof typeof CONNECTION_STEP];
```

- **`RUNTIME_MODE`** (`src/app/bootstrap/bootReachability.ts`):

```ts
export const RUNTIME_MODE = Object.freeze({
  JELLYFIN: 'jellyfin',
  JELLYFIN_LIVE: 'jellyfin-live',
  OTT: 'ott',
  OTT_LIVE: 'ott-live',
} as const);
export type RuntimeMode = (typeof RUNTIME_MODE)[keyof typeof RUNTIME_MODE];
```

`src/app/browserEntry.ts` validates incoming mode strings with `isRuntimeMode(...)` before calling `verifyLiveBootReachability(...)`, and `src/routes/settings/settingsView.ts` validates connection state with `isConnectionStep(rawStep) ? rawStep : CONNECTION_STEP.DISCONNECTED`.

### Domain-Owned Lazy `import(...)` Seams vs. `src/app/deferred/`

Code-splitting is anchored to the domain that owns the feature, keeping the eager TV/browser shell small and avoiding circular imports:

1. **Route-level lazy views (`src/app/composerRoutes.ts`):** `composerViewRegistry` uses L1's `createTieredViewRegistry` so each route loads its own `src/routes/<domain>/index.ts` chunk on demand (for example `home: async () => (await import('../routes/home/index.ts')).renderHomeView`).
2. **Component-group chunks (`src/app/lazyComponentGroups.ts`):** `loaders` maps `ComponentGroupId` keys (`shell`, `discovery`, `player`, `books`, `music`) directly to `import('@openwebclient/ui-*')` calls via `createStandardComponentRegistry`.
3. **Feature-owned modal/widget imports (`src/routes/settings/settingsView.ts`, `src/routes/servers/serversView.ts`):** Heavy connection UI is loaded inside the route that triggers it:

```ts
btn.addEventListener?.('click', () => {
  if (viewHost.querySelector?.('openclient-jellyfin-connect')) return;
  void import('../../components/openclientJellyfinConnect.ts').then((m) => {
    const el = document.createElement(m.registerJellyfinConnectElement());
    el.setAttribute('modal', '');
    viewHost.appendChild(el);
  });
});
```

**Why avoid generic `src/app/deferred/` buckets:** Placing unrelated lazy modules (such as session controllers or device-lab guards) into a generic `src/app/deferred/` folder hides domain ownership, creates a catch-all `#deferred` import surface, and invites circular dependencies between bootstrap and features. New lazy-loaded code should live next to its owning feature or route and expose a narrow `import(...)` seam instead of expanding `src/app/deferred/`.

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
