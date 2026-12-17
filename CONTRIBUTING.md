<div align="center">

# Contributing to `best-media-software-system-ever`

**End-to-end onboarding for strict-TypeScript multi-target composition, consuming `@openwebclient/*` from `npmjs.org`, GitHub Pages, and AWS CDK deployment.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![RFC-001 v2.6](https://img.shields.io/badge/Standard-RFC--001%20v2.6-0ea5e9.svg)](https://github.com/bbcawodu/engineering-rfcs)
[![Live App](https://img.shields.io/badge/Demo-GitHub%20Pages%20Composer-22c55e.svg)](https://openwebclient.github.io/best-media-software-system-ever/)
[![AWS CDK](https://img.shields.io/badge/AWS%20CDK-SPA%20%2B%20Unified%20Host-FF9900.svg)](#4-aws-onboarding--cdk-deployment)

**Jump to:** &nbsp; [**🧰 Full Stack Onboarding ↗**](https://github.com/bbcawodu/engineering-rfcs/blob/main/docs/TECH_STACK_ONBOARDING.md) &nbsp;·&nbsp; [**📖 README →**](./README.md) &nbsp;·&nbsp; [**🧭 Codebase Tour →**](./CODEBASE_TOUR.md) &nbsp;·&nbsp; [**🎬 Visual Demo →**](./DEMO.md) &nbsp;·&nbsp; [**🏛️ Architecture →**](./docs/architecture.md) &nbsp;·&nbsp; [**🧪 Testing & CI →**](./docs/testing-and-ci.md) &nbsp;·&nbsp; [**🔒 Security Policy →**](./SECURITY.md) &nbsp;·&nbsp; [**🤝 Code of Conduct →**](./CODE_OF_CONDUCT.md)

</div>

> [!IMPORTANT]
> If you are proposing a new device target (`targets/*.json`), route, or backend capability, open an issue first to align on `MediaBackendContract` and shared `@openwebclient/*` ownership before writing code.

---

## Key Terms (Formal & Plain Language)

- **Build-Once Artifact Promotion:** Building the web app bundle once (`dist/`) and stamping target metadata (`<meta name="app-base-path">`, `404.html`, `version.json`) at deploy time so the exact same artifact serves GitHub Pages, AWS CloudFront, or preview environments.
- **Declarative Target Manifest (`targets/*.json`):** JSON configuration declaring platform capabilities (desktop web, mobile web, Smart TV, console, Tizen/webOS/Roku packaging) without branching business logic inside UI views.
- **Backend Dependency Injection (DI):** Switching live between `Jellyfin` and `Streaming OTT` adapters at runtime without changing a single view component.
- **AWS CDK Bootstrap:** One-time setup (`CDKToolkit` stack) required per AWS account and region before `cdk deploy`.
- **CloudFront Origin Access Control (OAC):** Security mechanism ensuring S3 buckets stay 100% private while serving assets exclusively through CloudFront HTTPS.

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

- **Executable RFC Compliance Gate (`RFC-001 §10.5`):** `.github/workflows/rfc-compliance.yml` scores every PR diff `0–100` against pinned `v2.6` (overrideable via `vars.RFC_REPO` / `--rfc-source`) while enforcing `FM-1`..`FM-4` guardrails (pinned tags, non-blocking `--ai-advisory`, diff scoping, offline fallback).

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

## 3. Engineering & Composer Standards (`RFC-001 v2.5` & `RFC-003 v1.5`)

- **Strict TypeScript (`0 any`):** Never use `: any`, `as any`, `@ts-ignore`, `@ts-expect-error`, or `@ts-nocheck`.
- **Zero React and zero Vue:** Compose `sbc-*` Custom Elements directly via standard DOM APIs and `CustomEvent` listeners.
- **Zero re-implementation of upstream layers:**
  - Reusable UI components, theme primitives, media/DRM/ad/QoE controllers, and backend adapters belong in `openwebclient/openwebclient`.
  - Runtime base-path resolution, static stamping (`stamp-static`), npm publishing, and AWS CloudFront/S3 preview constructs belong in `build-once-spa/Build-Once-SPA-Platform`.
- **Full interactive shell parity:** Every view must remain functional across all 4 theme presets (Golden Wind default + 3 live-swappable themes), all device targets (`Desktop`, `Mobile`, `10-Foot TV`), and both backend sources (`Jellyfin` and `Streaming OTT`).
- **RFC-001 modularity & state hygiene:** Keep non-test source files `<= 150 LOC` soft (`<= 250 LOC` hard ceiling), expose `index.ts` barrels in every `src/` subdirectory, read store state exclusively through `src/selectors/`, keep `navigator.userAgent` out of `src/views/` and `src/controllers/`, and tear down every listener/plugin symmetrically on `unbind()` / `app.stop()`.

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

- **New AWS Account CloudFront Unlock:** Fresh AWS accounts must complete CloudFront verification via AWS Support before deploying `OpenClientMediaSpa-*` or `OpenClientUnifiedMedia-*` CloudFront distributions. Until unlocked, GitHub Pages (`https://openwebclient.github.io/best-media-software-system-ever/`) deploys automatically at `$0`.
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

- **Executable RFC Compliance Gate (`RFC-001 §10.5`):** `.github/workflows/rfc-compliance.yml` scores every PR diff `0–100` against pinned `v2.6` (overrideable via `vars.RFC_REPO` / `--rfc-source`) while enforcing `FM-1`..`FM-4` guardrails (pinned tags, non-blocking `--ai-advisory`, diff scoping, offline fallback).

Optional live/visual verification commands:

```bash
# Headless Chromium visual + SSR hydration E2E suite:
npm run test:e2e

# Refresh intentional visual baselines after an approved UI redesign:
UPDATE_VISUAL_BASELINES=1 node --test tests/e2eVisual.test.ts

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
