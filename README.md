# Best Media Software System Ever (`best-media-software-system-ever`)

> **Framework-agnostic, plain-JavaScript, event-based media application composer that stitches [`shared-browser-client-components`](../shared-browser-client-components) into viable, deployable app releases for any targeted browser, Smart TV, or game console platform—powered natively by [`Build-Once-SPA-Platform`](https://github.com/bbcawodu/Build-Once-SPA-Platform).**

MIT-licensed, unbranded ("OpenClient Media"), **zero React and zero Vue**.

---

## Architecture Overview

```mermaid
flowchart LR
    Targets["Declarative Target Manifests<br/>(desktop-web, mobile-web, tizen, webos, vidaa, playstation, xbox)"] --> Composer["Plain-JS App & Release Composer<br/>(src/createMediaApp.js + composeRelease.js)"]
    SBC["shared-browser-client-components<br/>(Web Components, Reactive Store, Input, Playback)"] --> Composer
    BOSP["build-once-spa-platform<br/>(@build-once-spa/runtime-base-path, vite, cdk-spa-preview, deploy-cli)"] --> Composer
    Composer --> Hosted["Hosted HTTPS Releases<br/>(S3 + CloudFront OAC + PR Previews + Canary)"]
    Composer --> Packaged["Packaged Smart TV Bundles<br/>(Tizen config.xml / webOS appinfo.json + file:// fallback)"]
```

## Strict Delegation to `build-once-spa-platform` (Zero Re-Implementation)

This repository contains **zero custom base-path parsers, zero hand-rolled S3/CloudFront CDK templates, zero custom CloudFront Functions, and zero bespoke deploy/verify scripts**:

| Operational Requirement | Delegated Directly To | Integration Point |
| :--- | :--- | :--- |
| Runtime base-path, subpath routing & packaged `file://` fallback | `@build-once-spa/runtime-base-path` | `src/createMediaApp.js`, `src/browserEntry.js` |
| Synchronous `<head>` runtime bootstrap & Vite integration | `@build-once-spa/vite` | `src/release/composeRelease.js`, `vite.config.mjs` |
| AWS S3 + CloudFront OAC + preview gating + canary cache variance | `@build-once-spa/cdk-spa-preview` (`BuildOnceSpaConstruct`) | `infra/createMediaHostingStack.mjs` |
| `version.json` stamping, split-cache deploy plans, live HTTP & headless Chromium smoke checks, PR quality gate | `@build-once-spa/deploy-cli` | `src/release/composeRelease.js`, `package.json` |
| Reusable CI/CD PR preview & release promotion | `bbcawodu/Build-Once-SPA-Platform/.github/workflows/spa-preview-release.yml@main` | `.github/workflows/preview-release.yml` |

---

## Supported Release Targets (`targets/*.json`)

| Target | Client Class | Auth Mode | Delivery / Packaging |
| :--- | :--- | :--- | :--- |
| `desktop-web` | `browser` | `email` | Hosted HTTPS (`dist/`) |
| `mobile-web` | `browser` | `email` | Hosted HTTPS (`dist/`) |
| `tizen` | `smart-tv` | `pin` | Hosted HTTPS or Packaged `.wgt` (`config.xml` + `file://` `./` fallback) |
| `webos` | `smart-tv` | `qr` | Hosted HTTPS or Packaged `.ipk` (`appinfo.json` + `file://` `./` fallback) |
| `vidaa` | `smart-tv` | `pin` | Hosted HTTPS (low-memory playback profile) |
| `playstation` | `console` | `qr` | Hosted HTTPS (Gamepad API + 40px overscan safe area) |
| `xbox` | `console` | `qr` | Hosted HTTPS (Gamepad API + 40px overscan safe area) |

---

## Quick Start

```bash
npm install
npm run quality:check       # Enforces PR template quality contract via @build-once-spa/deploy-cli
npm run build               # Composes default desktop-web release + stamps version.json
npm run build:all-targets   # Composes all 7 platform releases into dist/targets/<target>/
npm test                    # Runs unit, multi-target composition, live edge HTTP & headless Chromium smoke tests
npm run dev:edge            # Serves composed dist/ via build-once-spa-platform local edge simulator
```
