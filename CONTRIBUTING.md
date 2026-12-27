<div align="center">

# Contributing to `best-media-software-system-ever`

**End-to-end onboarding for multi-target media composition — authored in maximum-strict TypeScript (consumable by both plain JS and strict TS apps), consuming `shared-browser-client-components@^0.1.21` (`@openwebclient/*`) from `npmjs.org`, GitHub Pages, and AWS CDK deployment.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![RFC Gate: v2.49 (98 Rules)](https://img.shields.io/badge/Standard-RFC%20v2.49%20(98%20Rules)-0ea5e9.svg)](https://github.com/bbcawodu/engineering-rfcs)
[![Live App](https://img.shields.io/badge/Demo-GitHub%20Pages%20Composer-22c55e.svg)](https://openwebclient.github.io/best-media-software-system-ever/)
[![AWS CDK](https://img.shields.io/badge/AWS%20CDK-SPA%20%2B%20Unified%20Host-FF9900.svg)](#4-aws-onboarding--cdk-deployment)

**Jump to:** &nbsp; [**🧰 Full Stack Onboarding ↗**](https://github.com/bbcawodu/engineering-rfcs/blob/main/docs/TECH_STACK_ONBOARDING.md) &nbsp;·&nbsp; [**🧭 6-Role Contributor Matrix →**](#who-contributes--what-matters-6-role-stakeholder-guide) &nbsp;·&nbsp; [**🎛️ Try `Shift+D` & Cinema Player →**](#interactive-verification-shiftd-inspector--cinema-sbc-video-player) &nbsp;·&nbsp; [**📖 README →**](./README.md) &nbsp;·&nbsp; [**🧭 Codebase Tour →**](./CODEBASE_TOUR.md) &nbsp;·&nbsp; [**🎬 Visual Demo →**](./DEMO.md) &nbsp;·&nbsp; [**🏛️ Architecture →**](./docs/explanation/architecture.md) &nbsp;·&nbsp; [**🧪 Testing & CI →**](./docs/how-to/testing-and-ci.md) &nbsp;·&nbsp; [**🔒 Security Policy →**](./SECURITY.md) &nbsp;·&nbsp; [**🤝 Code of Conduct →**](./CODE_OF_CONDUCT.md)

</div>

> [!IMPORTANT]
> If you are proposing a new device target (`targets/*.json`), route, or backend capability, open an issue first to align on `MediaBackendContract` and shared `@openwebclient/*` ownership before writing code.

---

## Key Terms & Plain-English Intuition (RFC-005 Section 2.5)

> **High-Schooler Mental Model:** Imagine building a universal theater remote and screen shell once, then snapping in a tiny label card (`targets/*.json`) for laptops, phones, Samsung TVs, LG TVs, or consoles, and plugging in any video library (`Jellyfin` or `Streaming OTT`) without rebuilding the buttons. Every package is **authored in maximum-strict TypeScript (consumable by both plain JS and strict TS apps)** so contributors get compiler safety while any browser or JS/TS app can import the compiled ES modules directly.

- **Build-Once Artifact Promotion:** Building the web app bundle once (`dist/`) and stamping target metadata (`<meta name="app-base-path">`, `404.html`, `version.json`) at deploy time so the exact same artifact serves GitHub Pages, AWS CloudFront, or preview environments.
- **Declarative Target Manifest (`targets/*.json`):** JSON configuration declaring platform capabilities (desktop web, mobile web, Smart TV, console, Tizen/webOS packaging) without branching business logic inside UI views.
- **Backend Dependency Injection (DI):** Switching live between `Jellyfin` and `Streaming OTT` adapters at runtime without changing a single view component.
- **AWS CDK Bootstrap:** One-time setup (`CDKToolkit` stack) required per AWS account and region before `cdk deploy`.
- **CloudFront Origin Access Control (OAC):** Security mechanism ensuring S3 buckets stay 100% private while serving assets exclusively through CloudFront HTTPS.

---

## Who Contributes & What Matters (6-Role Stakeholder Guide)

| Role | What You Care About Most When Reviewing / Contributing | Primary Verification Command or Surface |
| :--- | :--- | :--- |
| **Product Designer** | Zero overflow across `390px → 1920px`, crisp TV D-pad focus, cinema `<sbc-video-player>` HUD polish, and motion/RAM-gated hero previews. | Press `Shift+D` in the live app → toggle `Strict Binding`, test `TV 720p D-Pad`, scrub `0 → 1`, and click `Run 0→1 Sweep`. |
| **Staff Engineer** | Maximum-strict TS authoring (JS + TS consumable), `<= 38.00 KB` gzip Smart TV shell (`36.68 KB` measured), `0` leaked listeners across 50 cycles, and clean DI boundaries. | `npm run typecheck && npm run lint && npm run bench:tv && npm run test:coverage:gate` |
| **EM / PM** | Single-PR 7-platform delivery parity, ephemeral `/previews/pr-N/` QA URLs, and 1:1 `spec/product-spec.json` behavioral contract bindings. | Check PR preview URL + `npm run quality:check` + `npm run rfc:score` (`v2.49`, `98` rules: `43` static / `55` semantic). |
| **CTO** | Eliminating React/Vue rewrite cycles and backend lock-in via W3C Custom Elements, federated OIDC auth, and closed-loop post-deploy `version.json` live verification. | `npm run build:all-targets && npm run test:cdk` + post-merge live-origin verification. |
| **Founder / CEO** | Shipping to 7 screens on a lean budget (`$0` GitHub Pages demo or zero-NAT AWS CDK OAC) with MIT IP ownership and dual Jellyfin/OTT monetization optionality. | `npm run build && npm run deploy:plan` + live GitHub Pages build. |
| **Academic / CS Researcher** | Deterministic Display Matrix function `f(DeviceContext, ContainerDimensions, OverridePolicy)`, formal `v2.49` (`98`-rule: `43` static / `55` semantic) executable RFC scoring, and reproducible soak/WCAG/pixel-diff benchmarks. | `npm run bench:tv && npm run test:e2e && npm run rfc:score` |

---

## Interactive Verification: `Shift+D` Inspector & Cinema `<sbc-video-player>`

After running `npm run build && npm run dev:edge` (or opening the **[live GitHub Pages app](https://openwebclient.github.io/best-media-software-system-ever/)**), verify UI craft manually in `< 60s`:

1. **`Shift+D` 4-Control Layout Inspector:** Press **`Shift+D`** → click **`Strict Binding: ON`** to toggle **`OFF`** → click **`TV 720p D-Pad`** (and **`⇄ Rotate`**) → drag the **`0 → 1` continuous scale slider** (`320px → 1920px`) → click **`Run 0→1 Sweep`** and confirm `0px overflow`.
2. **Cinema `<sbc-video-player>` (`shared-browser-client-components@^0.1.21`):** Open any title on `/watch/:id` → verify auto-hiding top/bottom HUD + caption glide, keyboard/TV-remote shortcuts (`Space`/`K` Play/Pause, `J`/`L` or `←`/`→` ±10s seek with BIF thumbnail preview, `M` Mute, `C` Captions, `F` Fullscreen, `I` live QoS/Stats overlay, `0–9` timeline jump), and the **`Open URL`** bar for HLS `.m3u8`/DASH `.mpd`/MP4 streams.

---

## 1. Local Prerequisites & Standalone Setup

Install the pinned toolchain before running any commands:

- **Node.js:** `>= 22.18.0` (pinned in [`.nvmrc`](./.nvmrc) — run `nvm use`)
- **npm:** `>= 10`
- **AWS CLI v2 (`aws`):** required only for live AWS CDK deployments (local unit, CDK assertion, wire-protocol, and headless E2E tests run with `$0` cloud spend)

This repository resolves all `@openwebclient/*` and `@build-once-spa/*` dependencies directly from public `npmjs.org` — no sibling repo checkout or `file:../` links required:

```bash
git clone https://github.com/openwebclient/best-media-software-system-ever.git
cd best-media-software-system-ever
nvm use
npm ci
npm run typecheck
npm run lint
npm run build:all-targets
npm run test:coverage:gate
npm run test:cdk
npm run quality:check
npm run rfc:score
```

- **Executable RFC Compliance Gate (RFC-001 Section 10.5 — Executable RFC Sync):** `.github/workflows/rfc-compliance.yml` scores every PR diff `0–100` against pinned **`v2.49`** (`98` total rules: `43` static mechanical / `55` semantic, overrideable via `vars.RFC_REPO` / `--rfc-source`) while enforcing `FM-1`..`FM-5` guardrails (pinned tags, non-blocking `--ai-advisory`, diff scoping, offline fallback, spec-to-manifest parity).

---

## 2. Consuming Published npm Packages & Local Registry Overrides

### Updating to Newly Published `npmjs.org` Releases

When `build-once-spa/Build-Once-SPA-Platform` or `openwebclient/openwebclient` publishes a new version to `npmjs.org`:

```bash
npm install shared-browser-client-components@latest
npm run typecheck
npm run test:coverage:gate
```

### Testing Unpublished Local Component Changes (Verdaccio)

Never commit `file:../` links into `package.json`. To test an unpublished local change from `openwebclient` before merging:

```bash
# 1. Start local Verdaccio in build-once-spa-platform (127.0.0.1:4873)
# 2. Publish candidate @openwebclient/* packages to http://127.0.0.1:4873
# 3. Install from local Verdaccio here without modifying committed config:
NPM_REGISTRY_URL=http://127.0.0.1:4873 npm run registry:sync
```

---

## 3. Engineering & Composer Standards (`RFC-001`–`RFC-007`, Manifest `v2.49`)

- **Authored in maximum-strict TypeScript (consumable by both plain JS and strict TS apps):** Never use `: any`, `as any`, `@ts-ignore`, `@ts-expect-error`, or `@ts-nocheck`; emit standard ES modules (`dist-lib/` + `./legacy` ES2017) with `.d.ts` declarations so plain JS and strict TS consumers work seamlessly.
- **Zero React and zero Vue:** Compose `sbc-*` Custom Elements directly via standard DOM APIs and `CustomEvent` listeners.
- **Zero re-implementation of upstream layers:**
  - Reusable UI components, theme primitives, media/DRM/ad/QoE controllers, and backend adapters belong in `openwebclient/` (published as `shared-browser-client-components` and `@openwebclient/*`).
  - Runtime base-path resolution, static stamping (`stamp-static`), npm publishing, and AWS CloudFront/S3 preview constructs belong in `build-once-spa/Build-Once-SPA-Platform`.
- **Full interactive shell parity:** Every view must remain functional across all 4 theme presets (Golden Wind default + 3 live-swappable themes), all device targets (`Desktop`, `Mobile`, `10-Foot TV`), and both backend sources (`Jellyfin` and `Streaming OTT`).
- **RFC-001 `v2.49` modularity, imports & test mirroring (`#358`, `#359`, `#152`, `#150`):** Keep non-test source files `<= 150 LOC` soft (`<= 250 LOC` hard ceiling), expose `index.ts` barrels in every `src/` subdirectory, mirror behavioral modules 1:1 in `__tests__/<module>.test.ts` (deterministic exemptions for barrels, types, and pure static catalogs), use Node `package.json` `"imports"` (`#...`) with max relative depth `1`, declare composition-root defaults cleanly without `controllers/` reading `process.env`, keep package/repo docs synced (`#150`), read store state exclusively through `src/selectors/`, keep `navigator.userAgent` out of `src/views/` and `src/controllers/`, and tear down every listener/plugin symmetrically on `unbind()` / `app.stop()`.

---

## 4. AWS Onboarding & CDK Deployment

### A. Authenticate & Bootstrap Your AWS Account

```bash
aws login
# or: aws configure
aws sts get-caller-identity
npx aws-cdk bootstrap aws://<ACCOUNT_ID>/<REGION>
```

### B. CloudFront Verification & Free-Tier Guardrails

- **New AWS Account CloudFront Unlock:** Fresh AWS accounts must complete CloudFront verification via AWS Support before deploying `OpenClientMediaSpa-*` or `OpenClientUnifiedMedia-*` CloudFront distributions. Until unlocked, [GitHub Pages](https://openwebclient.github.io/best-media-software-system-ever/) deploys automatically at `$0`.
- **Zero-Idle-Cost Guardrails:** Stacks enforce zero NAT Gateways, private S3 buckets behind CloudFront OAC, S3 lifecycle expiry on preview prefixes, and idle auto-stop options for self-hosted Jellyfin compute.
- **Git Hygiene:** Never commit `cdk.out/` or AWS credentials.

### C. Deploying SPA-Only Mode (`OpenClientMediaSpa-dev`)

```bash
npm run build
npx aws-cdk synth -c stage=dev -c mode=spa
npx aws-cdk diff -c stage=dev -c mode=spa
npx aws-cdk deploy OpenClientMediaSpa-dev -c stage=dev -c mode=spa
```

### D. Deploying Unified Full-Stack Mode (SPA + Hosted Jellyfin + Security Plane API Origin)

Pass the deployed `OpenClientSecurityPlane-dev` API Gateway domain:

```bash
npm run build
npx aws-cdk synth -c stage=dev -c mode=unified -c securityPlaneApiDomain=<api-id>.execute-api.<region>.amazonaws.com
npx aws-cdk deploy --all -c stage=dev -c mode=unified -c securityPlaneApiDomain=<api-id>.execute-api.<region>.amazonaws.com
```

### E. GitHub Actions OIDC & Teardown

- Configure `.github/workflows/preview-release.yml` using GitHub Actions OIDC (`AWS_DEPLOY_ROLE_ARN` repo secret scoped to `openwebclient/best-media-software-system-ever`) — never static AWS keys.
- Tear down test stacks when finished:

```bash
npx aws-cdk destroy OpenClientMediaSpa-dev -c stage=dev -c mode=spa
```

---

## 5. Dual-Mode Verification & Pull Request Checklist

Run full local verification before opening a PR:

```bash
npm run typecheck
npm run lint
npm run build
npm run build:all-targets
npm run test:coverage:gate
npm run test:cdk
npm run quality:check
npm run rfc:score
```

- **Executable RFC Compliance Gate (RFC-001 Section 10.5 — Executable RFC Sync):** `.github/workflows/rfc-compliance.yml` scores every PR diff `0–100` against pinned **`v2.49`** (`98` total rules: `43` static mechanical / `55` semantic, overrideable via `vars.RFC_REPO` / `--rfc-source`) while enforcing `FM-1`..`FM-5` guardrails (pinned tags, non-blocking `--ai-advisory`, diff scoping, offline fallback, spec-to-manifest parity).

Optional live/visual verification commands:

```bash
# Headless Chromium visual + SSR hydration E2E suite:
npm run test:e2e

# Refresh intentional visual baselines after an approved UI redesign:
UPDATE_VISUAL_BASELINES=1 node --test tests/e2e/e2eVisual.e2e.test.ts

# Run live wire tests against a real Jellyfin instance:
JELLYFIN_LIVE_URL=http://127.0.0.1:8096 npm run test:jellyfin-live
```

- Complete every section of `.github/PULL_REQUEST_TEMPLATE.md` (`npm run quality:check` enforces it).
- Coverage floors (`80%` lines / `75%` branches / `80%` functions) must pass cleanly.


---

## AI-Assisted Contributions (`RFC-004`)

AI assistants are welcome under [**RFC-004 — AI Usage, Agentic Governance & Verification Invariants ↗**](https://github.com/bbcawodu/engineering-rfcs/blob/main/rfcs/rfc-004/README.md):
- **Human Ownership & Post-Edit Proof (`MUST`):** Review every AI-generated line, execute all local checks *after* your final edit, and confirm the AI verification checkbox in `.github/PULL_REQUEST_TEMPLATE.md`.
- **Zero Placeholder Stubs & Zero Fabrication (`MUST`):** Zero `TODO: implement` / `Not implemented` stubs in production code and zero fabricated URLs, benchmarks, or UI labels.
- **Data Privacy (`MUST`):** Never paste credentials, `.env` files, PII, or proprietary former-employer code into external prompts or commits.
- **Single-Source Agent Contract (`SHOULD`):** Follow [`AGENTS.md`](./AGENTS.md) and keep blocking CI checks strictly deterministic (`FM-2`).

---

## Where to Go Next

- **Status:** You now have local setup, 6-role verification standards, AWS CDK deployment, and `v2.49` (`98`-rule) RFC compliance requirements.
- **Next Logical Steps:** [**📖 Back to README →**](./README.md) &nbsp;·&nbsp; [**🎬 Visual Demo & Boundary Proof (`DEMO.md`) →**](./DEMO.md) &nbsp;·&nbsp; [**🧭 Codebase Tour →**](./CODEBASE_TOUR.md) &nbsp;·&nbsp; [**🧪 Testing & CI Guide →**](./docs/how-to/testing-and-ci.md)
