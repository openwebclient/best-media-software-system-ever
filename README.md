# Best Media Software System Ever (`best-media-software-system-ever`)

> **Framework-agnostic, plain-JavaScript, event-based media application composer that stitches [`shared-browser-client-components`](../shared-browser-client-components) and ANY Dependency-Injected backend (`createStreamingOttBackendAdapter` OR `createJellyfinBackendAdapter`) into viable, deployable app releases for desktop/mobile browsers, Smart TVs, and game consoles—powered natively by [`Build-Once-SPA-Platform`](https://github.com/bbcawodu/Build-Once-SPA-Platform).**

MIT-licensed, boring unbranded ("OpenClient Media"), **zero React and zero Vue**.

---

## Architecture Overview

```mermaid
flowchart LR
    Targets["Declarative Target Profiles<br/>(desktop-web, mobile-web, tizen, webos, vidaa, playstation, xbox)"] --> Composer["Plain-JS App & Release Composer<br/>(createMediaApp + composeRelease)"]
    Backends["Injected Backend Adapter (DI)<br/>Streaming OTT API ⇄ Jellyfin Server API"] --> Composer
    SBC["shared-browser-client-components<br/>(21 Web Components, Reactive Store, Input, Media/SyncPlay/LiveTV/Cast)"] --> Composer
    BOSP["build-once-spa-platform<br/>(@build-once-spa/runtime-base-path, vite, cdk-spa-preview, deploy-cli)"] --> Composer
    Composer --> Hosted["Hosted HTTPS Releases<br/>(S3 + CloudFront OAC + PR Previews + Canary)"]
    Composer --> Packaged["Packaged Smart TV Bundles<br/>(Tizen config.xml / webOS appinfo.json + file:// fallback)"]
```

## Backend Dependency Injection (OTT ⇄ Jellyfin Parity)

Inject any adapter implementing `MediaBackendContract` into `createMediaApp({ targetConfig, backend })`:

```js
import {
  createJellyfinBackendAdapter,
  createStreamingOttBackendAdapter,
} from 'shared-browser-client-components';
import { createMediaApp } from './src/index.js';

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

Views, navigation links, auth flows (`email` / `pin` / `qr` / `quick-connect`), playback negotiation (`DirectPlay`/`Transcode`/`DirectStream`), Live TV EPG + DVR timers, SyncPlay Watch Parties, Audio Queue Mini-Player, Offline Downloads, Remote Cast sessions, and Server Admin controls automatically adapt to `backend.capabilities`—and in the browser build you can switch live via `?backend=jellyfin` or `?backend=ott` (or the header switcher).

---

## Strict Delegation to `build-once-spa-platform` (Zero Re-Implementation)

| Operational Requirement | Delegated Directly To | Integration Point |
| :--- | :--- | :--- |
| Runtime base-path, subpath routing & packaged `file://` fallback | `@build-once-spa/runtime-base-path` | `src/createMediaApp.js`, `src/browserEntry.js` |
| Synchronous `<head>` runtime bootstrap & Vite integration | `@build-once-spa/vite` | `src/release/composeRelease.js`, `vite.config.mjs` |
| AWS S3 + CloudFront OAC + preview gating + canary cache variance | `@build-once-spa/cdk-spa-preview` (`BuildOnceSpaConstruct`) | `infra/createMediaHostingStack.mjs` |
| `version.json` stamping, split-cache deploy plans, live HTTP & headless Chromium smoke checks, PR quality gate | `@build-once-spa/deploy-cli` | `src/release/composeRelease.js`, `package.json` |
| Reusable CI/CD PR preview & release promotion | `bbcawodu/Build-Once-SPA-Platform/.github/workflows/spa-preview-release.yml@main` | `.github/workflows/preview-release.yml` |

---

## Quick Start

```bash
npm install
npm run quality:check       # Enforces PR template quality contract via @build-once-spa/deploy-cli
npm run build               # Composes default desktop-web release + stamps version.json
npm run build:all-targets   # Composes all 7 platform releases into dist/targets/<target>/
npm test                    # Runs DI backend, multi-target release, live edge HTTP & headless Chromium smoke tests
npm run dev:edge            # Serves composed dist/ via build-once-spa-platform local edge simulator
```

## Connecting to a Live Local Jellyfin Server

Spin up a real Jellyfin server locally and inject `createJellyfinBackendAdapter` straight into the composed app:

```bash
docker compose -f docker-compose.jellyfin.yml up -d
npm run build && npm run dev:edge
# Open http://127.0.0.1:4173/?backend=jellyfin-live&server=http://localhost:8096
```
