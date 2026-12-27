<div align="center">

# Reference — 6-Role Stakeholder Deep Dive, ROI & Interactive Walkthroughs

**Complete 6-role evaluation matrix, Before-vs-After cost-benefit assumptions, and step-by-step `Shift+D` Layout Inspector & Cinema `<sbc-video-player>` walkthroughs.**

[![Back to README](https://img.shields.io/badge/Docs-README-0ea5e9.svg)](../../README.md)
[![Reference Home](https://img.shields.io/badge/Diataxis-Reference-6366f1.svg)](./README.md)
[![Visual Demo](https://img.shields.io/badge/Docs-DEMO-22c55e.svg)](../../DEMO.md)

**Jump to:** &nbsp; [**← Root README**](../../README.md) &nbsp;·&nbsp; [**1. `Shift+D` & Cinema Player →**](#1-interactive-walkthrough-shiftd-layout-inspector--cinema-sbc-video-player) &nbsp;·&nbsp; [**2. 6-Role Deep Dive →**](#2-6-role-stakeholder-deep-dive) &nbsp;·&nbsp; [**3. Before vs. After ROI →**](#3-before-vs-after-quantitative--qualitative-cost-benefit-analysis)

</div>

---

## 1. Interactive Walkthrough: `Shift+D` Layout Inspector & Cinema `<sbc-video-player>`

Verify both responsive multi-device craft and cinema playback directly in the **[live app](https://openwebclient-media.web.app/)** (or locally via `npm run build && npm run dev:edge`) in under 60 seconds:

### A. `Shift+D` 4-Control Layout & Device Inspector
1. **Open the Inspector:** Press **`Shift+D`** anywhere in the app (outside text inputs) to reveal the floating **Layout & Device Inspector** panel—it stays completely hidden (`0px` footprint) during normal viewing and adds `0 KB` to the Smart TV JavaScript shell.
2. **Unlock `Strict Binding`:** Click **`Strict Binding: ON`** to switch it to **`OFF`** (this unlocks live programmatic & container-dimension overrides without reloading the page).
3. **Simulate `TV 720p D-Pad` (7 Real Presets):** Click **`TV 720p D-Pad`** (or any of the 7 `DeviceContext` presets: `Desktop 1440p`, `Desktop 1280p`, `Tablet 768p`, `Mobile 390p`, `TV 1080p D-Pad`, `TV 720p D-Pad`, `Console 720p`) and watch the navigation chrome morph live between desktop top bar, mobile drawer, and 10-foot collapsed TV rail—plus swap orientation anytime with **`⇄ Rotate`**.
4. **Scrub `0 → 1` & Run Automated Sweep:** Drag the **`0 → 1` continuous scale slider** (`320px → 1920px`) to inspect every breakpoint transition smoothly, then click **`Run 0→1 Sweep`** to execute an automated full-range sweep reporting exact stop coverage and `0px overflow` live in the inspector readout.

### B. Cinema `<sbc-video-player>` (`shared-browser-client-components@^0.1.21`)
1. **Launch Playback:** Click **Play** on any hero banner or catalog card (navigates to `/player/:id`) to mount the zero-framework `<sbc-video-player>` with its integrated top/bottom cinema HUD, auto-hide idle fade, and caption-glide overlay.
2. **Drive Playback with Keyboard or TV Remote LRUD:**
   - **`Space` / `K`**: Play / Pause (with instant center action toast)
   - **`J` / `L`** or **`←` / `→`**: Rewind / Fast-Forward `10s` (with BIF thumbnail scrub preview when hovering or scrubbing the timeline)
   - **`M`**: Mute / Unmute · **`0`–`9`**: Jump directly to `0%`–`90%` of the timeline
   - **`C`**: Toggle Captions / Subtitles (VTT + JASSUB ASS/SSA anime bridge) · **`F`**: True edge-to-edge Fullscreen · **`PiP`**: Picture-in-Picture
   - **`I`** (or click **`Stats`**): Toggle the live **Playback Stats / QoS HUD** (bitrate, buffer health, dropped frames)
   - **Click `Open URL`**: Paste any direct HLS (`.m3u8`), DASH (`.mpd`), MP4, or gateway stream URL (`Esc` closes the bar)
   - **TV Remote Focus:** Use Left/Right/Up/Down arrows to rove focus cleanly across the integrated player control row without losing focus behind Shadow DOM boundaries.

---

## 2. 6-Role Stakeholder Deep Dive

Different stakeholders evaluate a multi-target streaming client through distinct lenses:

- **Product Designer (Visual Craft, Accessibility & Responsive Dogfooding):**
  - **Deterministic Container Display Matrix:** Navigation chrome adapts live from `(DeviceContext × ContainerDimensions)` (`top-bar` on desktop, `drawer` on tablet/mobile, `collapsed-rail` on 10-ft TV) without reloads, backed by element-level box-containment E2E (`0px` overflow across `390px` → `1440px`).
  - **Progressive-Disclosure `Shift+D` Layout & Device Inspector:** Press `Shift+D` in the live app to toggle **`Strict Binding`**, click any of **7 `DeviceContext` presets** (including **`TV 720p D-Pad`**), enter exact `W × H` + **`⇄ Rotate`**, scrub the continuous **`0 → 1` scale bar** (`320px → 1920px`), or click **`Run 0→1 Sweep`**—keeping normal viewing chrome uncluttered (`0px` visual footprint when closed).
  - **Cinema `<sbc-video-player>` & Gated Muted Hero Previews:** Full-bleed hero artwork gates muted preview `<video>` strictly on `!prefersReducedMotion && !lowMemoryMode && !saveData && clientClass !== 'tv'`, while `<sbc-video-player>` delivers integrated auto-hiding HUD overlays, caption glide, BIF scrub previews, and `prefers-reduced-motion` / `forced-colors` compliance.
- **Staff Engineer (Runtime Hygiene, Contracts & Zero-Leak Rigor):**
  - **Strict `<= 38.00 KB` Smart TV Shell Budget & JS + TS Consumability:** Authored in maximum-strict TypeScript (consumable by both plain JS and strict TS apps) with zero React/Vue runtime overhead; the entire 7-target composer client shell (`dist-lib/`, excluding Node `ssr/` & `release/`) is CI-gated under `38 KB` gzip (`36.68 KB` measured), with the browser Layout Inspector template isolated cleanly in `public/index.html` (`0 KB` added to TV JS).
  - **50-Cycle Zero-Leak Lifecycle Gate & Shadow-DOM Safety:** Automated `bench:tv` proves `0` leaked DOM listeners and `0` dangling EventBus plugins across 50 full `boot() → navigate → stop()` cycles; global keyboard/LRUD listeners resolve `composedPath()[0]` so Shadow DOM inputs never steal focus or trigger shortcuts.
  - **Backend & Security-Plane DI:** Swapping Jellyfin vs. commercial OTT requires zero UI edits; `createZeroTrustSessionController` handles RFC 8628 QR activation, single-flight `401` refresh rotation, replay-revocation isolation, and server-authoritative `BEX-*` playback gates.
- **Engineering Manager / Product Manager (Delivery Velocity & Predictability):**
  - **Single-PR Multi-Platform Parity:** Features, localization (including RTL), and bug fixes ship across Web, Mobile Web, Tizen `.wgt`, webOS `.ipk`, VIDAA, PlayStation, and Xbox from one PR—eliminating cross-platform release drift and 7-way QA backlog skew.
  - **Ephemeral Gated Previews & Executable RFC Gates:** Every PR gets an isolated `/previews/pr-N/` CloudFront build (edge-gated `403` → `302` cookie unlock) and an automated `rfc:score` (`v2.49`, `98` rules: `43` static / `55` semantic) scorecard + `spec/product-spec.json` contract bound `1:1` to E2E tags.
- **VP Engineering / CTO (TCO, Risk Posture & Strategic Optionality):**
  - **Eliminates Vendor & Framework Lock-In:** Standard W3C Custom Elements (`<sbc-*>`) + `MediaBackendContract` DI protect multi-year media investments against framework churn (React/Vue major migrations) and backend vendor lock-in.
  - **Closed-Loop Production Verification:** Post-deploy live-origin regression polls `<canonical-url>/version.json` for exact commit SHA parity and runs headless Chromium CDP smoke + box-containment checks after merge—eliminating silent broken deploys on live origins.
- **Founder / CEO (Time-to-Market, Capital Efficiency & Platform Reach):**
  - **7-Screen Distribution on a Seed-Stage Budget:** Launches Day-1 on Desktop Web, Mobile Web, Samsung Tizen, LG webOS, Hisense VIDAA, PlayStation, and Xbox from one small team (`$0` GitHub Pages demo hosting or zero-NAT AWS CDK OAC stacks) instead of funding 3–4 separate platform squads.
  - **Commercial Optionality Without Rewrites:** Start self-hosted (Jellyfin DI) or direct-to-consumer SVOD/AVOD (Streaming OTT DI + `BEX-*` concurrent-stream leases + OEM IAP) on the exact same MIT-licensed client core—preserving IP ownership and avoiding `6–12` month re-platforming taxes before fundraising or enterprise deals.
- **Academic / CS Researcher (Formal Invariants, Determinism & Reproducible Benchmarks):**
  - **Deterministic Layout State Function & Executable Governance:** Formalizes responsive UI layout as a pure total function `f(DeviceContext, ContainerDimensions, OverridePolicy) → LayoutMode` verified across bidirectional container resize transitions and element-level bounding-box invariants, alongside a machine-verifiable `v2.49` (`98`-rule: `43` static / `55` semantic) RFC compliance scorecard (`RFC-001`–`RFC-007`).
  - **Reproducible Memory, Complexity & Protocol Proofs:** Ships deterministic zero-dependency test harnesses for 50-cycle lifecycle heap/listener leak bounds (`npm run bench:tv`), RFC 6455 WebSocket push & single-flight `401` token-refresh state machines, RGBA PNG pixel-diff verification, and live Shadow-DOM WCAG 2.1 AA audits.

---

## 3. Before-vs-After Quantitative & Qualitative Cost-Benefit Analysis

> **Baseline Assumptions (Conservative Mid-Size Streaming Team):** `6` frontend/TV engineers · `$150/hr` fully-loaded blended engineering cost · bi-weekly release cadence (`26` releases/yr) across `7` targets (`desktop-web`, `mobile-web`, `tizen`, `webos`, `vidaa`, `playstation`, `xbox`) · status-quo baseline = `3–4` fragmented SPA/TV repos (React Web + legacy TV forks + manual staging deploys). Ranges are conservative engineering estimates, not guaranteed SLA numbers.

| Capability Pillar | Status-Quo Baseline ("Before") | OpenClient Composer ("After") | Quantified Engineering & Cost Delta | Qualitative Impact & Trade-Offs |
| :--- | :--- | :--- | :--- | :--- |
| **7 Targets from 1 `<= 38 KB` Core** | Separate Web, Mobile, Tizen, webOS, and Console forks (`180–450 KB` React/Vue bundles; 5–7× duplicated bug fixes & OEM builds) | 1 core authored in maximum-strict TS (consumable by JS + TS apps) + declarative `targets/*.json` emitting all 7 targets + `.wgt`/`.ipk` manifests (`36.68 KB` gzip client shell) | **Saves ~`140–240 eng-hrs/mo`** (**`$21k–$36k/mo`**, **`$252k–$432k/yr`**) in duplicated feature/QA/packaging labor; **~`80–90%` smaller JS parse footprint** on 2019–2021 Smart TVs | **Gain:** Single-PR parity across 7 platforms + `0` leaked listeners across 50 boot cycles. **Trade-off / When NOT to adopt:** Teams targeting only modern Desktop Chrome with heavy React-only third-party widget dependencies may prefer React over zero-framework Custom Elements. |
| **Display Matrix + `Shift+D` `0 → 1` Dogfooding** | Ad-hoc CSS media queries + manual DevTools resizing + physical TV lab cycles for every layout tweak | Deterministic `(DeviceContext × ContainerDimensions)` Display Matrix + `Shift+D` 4-control Inspector (`Strict Binding`, 7 presets incl. `TV 720p D-Pad`, `W×H` + `⇄ Rotate` + `0→1` scrub, 1-click `Run 0→1 Sweep`) + gated muted hero preview | **Saves ~`20–35 eng-hrs/mo`** (**`$3k–$5.25k/mo`**) in responsive/TV layout QA & regression triage; `0 KB` added to TV JS shell | **Gain:** Designers & engineers reproduce `TV 720p D-Pad` and narrow-container bugs in `< 10s` locally. **Trade-off:** Emulated container simulation complements—but does not replace—final physical OEM DRM/hardware-key certification. |
| **Zero-Trust QR Auth & `BEX-*` Leases** | Ad-hoc password screens on TVs, race-prone token refreshes causing random logouts during transient `5xx` blips, client-side paywall checks | RFC 8628 QR activation (`createZeroTrustSessionController`), single-flight `401` refresh isolating transient `5xx`/`429` from replay revocation, server-authoritative `BEX-*` UI gates (`mapBexUiGate`) | **Saves ~`15–25 eng-hrs/mo`** (**`$2.25k–$3.75k/mo`**) in auth incident triage & support escalations; reduces avoidable mid-stream session drops on transient network blips | **Gain:** Prevents concurrent-stream abuse and token-replay leakage with deterministic UI remediation CTAs. **Trade-off:** Requires a server implementing the OpenAPI 3.1 Security Plane contract (optional via DI for local Jellyfin self-hosting). |
| **Post-Deploy Live Origin Regression** | Treating "PR CI green + merged" as done; stale CDN caches or live subpath/CORS errors discovered by end users | Automated `version.json` SHA polling + headless Chromium CDP smoke (`0` console/page/HTTP `>= 400` errors, hydrated DOM, 5-viewport box containment & `Shift+D` inspector E2E) | **Saves ~`10–20 eng-hrs/mo`** (**`$1.5k–$3k/mo`**) in post-release hotfixes & rollback coordination; catches live-origin drift in **`< 2 min`** post-merge | **Gain:** Turns "merged" into verifiable live-origin proof. **Trade-off:** Adds `~60–90s` to post-merge CI workflows (`$0` extra cloud cost on GitHub-hosted runners). |

---

## Where to Go Next

- **Status:** You have the full 6-role evaluation, cost-benefit assumptions, and interactive `Shift+D` / `<sbc-video-player>` walkthrough reference.
- **Next Logical Steps:** [**← Root README**](../../README.md) &nbsp;·&nbsp; [**🎬 Visual Demo (`DEMO.md`) →**](../../DEMO.md) &nbsp;·&nbsp; [**🔐 Zero-Trust Session Contract →**](./zero-trust-session-contract.md)
