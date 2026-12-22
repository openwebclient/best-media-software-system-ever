<div align="center">

# Smart TV OEM Certification & Device-Lab Hardening (`src/bootstrap/tvDeviceLabGuard.ts`)

**Deterministic, dependency-injected composer guards preventing the top Samsung Tizen Seller Office, LG webOS Seller Lounge, Safari/iOS, and console device-lab rejection failures.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](../../LICENSE)
[![Standards: Tizen · webOS · W3C](https://img.shields.io/badge/Standards-Tizen%20%7C%20webOS%20%7C%20W3C-0ea5e9.svg)](#before-vs-after-oem-certification-impact)

**Jump to:** [**Problems Solved & Before/After →**](#before-vs-after-oem-certification-impact) · [**Tizen Hardware Keys Contract →**](#1-tizen-hardware-media-keys-registertizenhardwarekeys) · [**Root-Back Exit Guard Contract →**](#2-root-back-exit-confirmation-guard-createtvexitconfirmationguard) · [**App Visibility Suspend/Resume Contract →**](#3-app-visibility-suspendresume-guard-bindappvisibilitylifecycle)

</div>

> **Plain-Language Key Terms:** **OEM Certification** = pre-publication testing required by Samsung Tizen Seller Office and LG webOS Seller Lounge before an app can list in TV stores · **Hardware Media Key Registration** = telling Samsung Tizen's TV firmware which dedicated remote buttons (`Play`, `Pause`, `Rewind`, `FastForward`) should route to your app instead of being ignored · **W3C Page Visibility / `pagehide`** = standard browser lifecycle signals fired when a Smart TV switches inputs, a user returns to the TV Home launcher, or iOS Safari backgrounds a tab.

---

## Before-vs-After OEM Certification Impact

Shipping a web media player to Smart TV stores without explicit hardware-key, root-back, and suspend/resume contracts causes predictable certification rejections during device-lab QA.

*Baseline assumptions: 1 release train/month targeting Samsung Tizen + LG webOS + Safari/iOS + Console WebViews; 1 store resubmission cycle = 3–5 business days calendar delay and 6–10 eng-hrs of device-lab triage/re-packaging at $120/hr blended.*

| Certification Failure Mode (Public OEM Standard) | Before (Unprotected Web SPA) | After (`tvDeviceLabGuard.ts`) | Quantified Engineering / QA Impact |
| :--- | :--- | :--- | :--- |
| **Samsung Tizen Seller Office — Unresponsive Remote Transport Keys** | Dedicated `Play`/`Pause`/`Stop`/`RW`/`FF` remote keys silently do nothing because `tizen.tvinputdevice.registerKeyBatch` was never called. | `registerTizenHardwareKeys()` registers all 6 transport keys via `registerKeyBatch` with per-key `registerKey` fallback for legacy Tizen firmware, plus idempotent `unregister()`. | Eliminates 1–2 store rejection cycles/yr (**~12–20 eng-hrs/yr**, **$1.4k–$2.4k/yr** saved) and prevents legacy firmware boot crashes. |
| **Samsung Tizen (`keyCode 10009`) & LG webOS (`keyCode 461`) — Silent Root-Back Exit** | Pressing `Back` / `Return` on `/` either hangs with no effect or abruptly terminates the app without asking the user. | `createTvExitConfirmationGuard()` closes modals first, navigates back on nested routes, opens an Exit Confirmation prompt on `/`, restores focus on cancel, and delegates exit to `tizen.application.getCurrentApplication().exit()` or `webOS.platformBack()`. | Closes the #1 automated & manual TV store rejection reason (**~8–16 eng-hrs/yr**, **$1.0k–$1.9k/yr** saved per target). |
| **W3C Page Visibility / TV Multitasking / Safari iOS — Audio Leak & Dead Focus** | Switching TV HDMI inputs, pressing Home, or backgrounding Safari/iOS leaves audio playing, fires duplicate teardown beacons, or drops spatial focus on return. | `bindAppVisibilityLifecycle()` listens to `visibilitychange` and `pagehide`, deduplicating `onSuspend()` to exactly once per suspend cycle and `onResume()` to once per resume cycle, with `0` leaked listeners after `destroy()`. | Cuts duplicate suspend beacons by **100%** (1 call vs. 2–3 redundant events per backgrounding) and guarantees **0** leaked listeners across teardown cycles. |

> **Where *not* to use these guards:** Desktop-only internal tools without Smart TV / Safari background-audio requirements do not need Tizen key registration or TV exit modals (`registerTizenHardwareKeys` and `createTvExitConfirmationGuard` degrade cleanly to no-op / `'none'` on standard browsers).

---

## 1. Tizen Hardware Media Keys (`registerTizenHardwareKeys`)

Registers Samsung Tizen hardware transport keys via `tizen.tvinputdevice.registerKeyBatch`, falling back to legacy per-key `registerKey` when batch registration is unavailable.

### Options (`RegisterTizenHardwareKeysOptions`)

| Field | Type | Default | Semantics / Merge Behavior |
| :--- | :--- | :--- | :--- |
| `runtimeGlobal` | `TvRuntimeGlobalLike` | `globalThis` | Injectable runtime namespace containing optional `tizen.tvinputdevice`. Avoids direct vendor global coupling. |
| `keys` | `readonly string[]` | `DEFAULT_TIZEN_MEDIA_KEYS` (`['MediaPlay', 'MediaPause', 'MediaPlayPause', 'MediaStop', 'MediaRewind', 'MediaFastForward']`) | Replaces default key list; empty strings are stripped and duplicate names are deduplicated automatically. |
| `onError` | `(error: unknown, key?: string) => void` | `undefined` | Optional error observer invoked if a specific firmware model throws on registration or unregistration (never swallowed silently). |

### Resolution Precedence & Return Contract (`TizenHardwareKeysHandle`)

1. If `runtimeGlobal.tizen?.tvinputdevice` is missing or `keys` is empty -> returns `{ mode: 'noop', registeredKeys: [], unregister }`.
2. If `registerKeyBatch` exists -> registers all deduplicated keys in one call (`mode: 'batch'`).
3. Otherwise, if `registerKey` exists -> registers keys one by one (`mode: 'single'`), isolating per-key firmware errors so supported keys still register.
4. `unregister()` is **idempotent**: calls `unregisterKeyBatch` when available (falling back to per-key `unregisterKey` if absent or if batch unregistration throws), and subsequent calls are no-ops.

---

## 2. Root-Back Exit Confirmation Guard (`createTvExitConfirmationGuard`)

Implements the Samsung Tizen (`TV_BACK_KEY_CODES.tizen === 10009`) and LG webOS (`TV_BACK_KEY_CODES.webos === 461`) Back-button state machine.

### Options (`TvExitConfirmationGuardOptions`)

| Field | Type | Default | Semantics |
| :--- | :--- | :--- | :--- |
| `rootRoute` | `string` | `'/'` | Normalized root route where Back opens the Exit Confirmation dialog instead of navigating back. |
| `runtimeGlobal` | `TvRuntimeGlobalLike` | `globalThis` | Injectable runtime namespace used by `confirmExit()` to invoke Tizen or webOS native exit APIs. |
| `exitApp` | `() => void` | `undefined` | Optional custom exit callback taking highest precedence over vendor exit APIs. |
| `onRestoreFocus` | `() => void` | `undefined` | Invoked once when `cancelExit()` (or a second Back press) dismisses an open Exit Confirmation dialog so TV spatial focus returns cleanly. |

### Action Precedence (`handleBack(currentRoute, hasOpenModal = false)`)

1. **`hasOpenModal === true`** -> `{ action: 'close-modal', exitDialogOpen }`.
2. **Normalized `currentRoute !== rootRoute`** -> `{ action: 'navigate-back', exitDialogOpen }`.
3. **On `rootRoute` and `exitDialogOpen === false`** -> sets `exitDialogOpen = true`, returns `{ action: 'open-exit-dialog', exitDialogOpen: true }`.
4. **On `rootRoute` and `exitDialogOpen === true`** -> calls `cancelExit()`, returns `{ action: 'cancel-exit-dialog', exitDialogOpen: false }`.

### Exit Dispatch Precedence (`confirmExit()`)

Closes the exit dialog (`exitDialogOpen = false`) and dispatches to the first available target:
1. `options.exitApp()` -> returns `'custom'`
2. `runtimeGlobal.tizen.application.getCurrentApplication().exit()` -> returns `'tizen'`
3. `runtimeGlobal.webOS.platformBack()` -> returns `'webos'`
4. No TV runtime present -> returns `'none'`

---

## 3. App Visibility Suspend/Resume Guard (`bindAppVisibilityLifecycle`)

Binds W3C `visibilitychange` on `documentTarget` and `pagehide` on `windowTarget` to deduplicate suspend/resume transitions across Smart TV multitasking, Safari/iOS backgrounding, and console overlays.

### Options (`AppVisibilityLifecycleOptions`)

| Field | Type | Default | Semantics |
| :--- | :--- | :--- | :--- |
| `documentTarget` | `VisibilityDocumentLike \| null` | global `document` (or `null` in Node SSR) | Target exposing `hidden`/`visibilityState` and `addEventListener`/`removeEventListener` for `visibilitychange`. Pass `null` explicitly to disable document binding. |
| `windowTarget` | `VisibilityWindowLike \| null` | global `window` (or `null` in Node SSR) | Target exposing `addEventListener`/`removeEventListener` for `pagehide`. Pass `null` explicitly to disable window binding. |
| `onSuspend` | `() => void` | *(required)* | Invoked at most once per suspend cycle (e.g., pause active media, flush playback telemetry beacons). |
| `onResume` | `() => void` | *(required)* | Invoked at most once per resume cycle when returning from suspended state (e.g., restore TV focus ring, resume playback state). |

### Return Contract (`AppVisibilityLifecycleHandle`) & Failure Modes

- `isSuspended(): boolean` — reports current deduplicated suspend state (initializes to `true` if `documentTarget` is already hidden at bind time).
- `destroy(): void` — idempotently removes both `visibilitychange` and `pagehide` listeners and blocks any late callbacks (`0` listener leaks).

---

## Where to Go Next

- **Status:** You have the full OEM certification rationale, before-vs-after impact, and Data Contracts for all 3 Smart TV device-lab guards.
- **Next Logical Steps:** [← Repository Hub (`README.md`)](../../README.md) &nbsp;·&nbsp; [📺 Install on LG / Samsung TV →](../how-to/device-installation-guide.md) &nbsp;·&nbsp; [✅ Testing & CI Guide →](../how-to/testing-and-ci.md)
