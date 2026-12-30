<div align="center">

# Full Anime & Media Playback Engine (`src/playback/`)

**60fps WASM `JASSUB` (`libass`) ASS/SSA dual-subtitle rendering with `±ms` offset & font fallback, Jellyfin-synced per-series track/speed memory, tiled JPEG Trickplay hover scrubbing, and one-shot `MediaSegments` intro/outro auto-skip.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](../../LICENSE)
[![Jellyfin 10.10+](https://img.shields.io/badge/Jellyfin-10.10%2B-00a4dc.svg)](https://jellyfin.org/)

**Jump to:** [**JASSUB Subtitle Contract →**](#1-jassub-subtitle-engine-createjassubsubtitleengine) · [**Series Preferences Contract →**](#2-per-series-preferences-store-createseriespreferencesstore) · [**Trickplay & MediaSegments Contract →**](#3-tiled-jpeg-trickplay--mediasegments-skip)

</div>

---

## 1. JASSUB Subtitle Engine (`createJassubSubtitleEngine`)

Supports an injectable official WASM `JASSUB` (`libass`) worker for pixel-accurate anime signs/songs/karaoke, plus a deterministic styled ASS/SSA fallback parser (`{\an8}` top-signs, multi-line cues, dual subtitles) for Node tests, headless CI, and constrained Smart TVs.

### `JassubSubtitleEngineOptions` Data Contract

| Field | Type | Default | Semantics |
| :--- | :--- | :--- | :--- |
| `video` | `unknown` | `undefined` | Target `<video>` element passed to JASSUB worker. |
| `canvas` | `unknown` | `undefined` | Optional dedicated overlay `<canvas>` element. |
| `workerUrl` | `string` | `'/assets/jassub/jassub-worker.js'` | Self-hosted or CDN URL for JASSUB web worker script. |
| `wasmUrl` | `string` | `'/assets/jassub/jassub-worker.wasm'` | Self-hosted or CDN URL for compiled `libass` WASM binary. |
| `fontAttachmentUrls` | `readonly string[]` | `[]` | MKV/Jellyfin font attachment URLs (deduplicated automatically). |
| `fallbackFontUrl` | `string` | `'/fonts/NotoSans-Regular.woff2'` | Guaranteed Unicode/CJK fallback font appended to `getResolvedFonts()`. |
| `initialOffsetMs` | `number` | `0` | Subtitle timing offset in milliseconds, clamped to `[-10000, +10000]`. Non-finite values reset to `0`. |
| `jassubConstructor` | `JassubConstructorLike \| null` | `null` | When provided, sets `engineMode: 'jassub-wasm'`; when omitted, uses `'ass-fallback'`. |

---

## 2. Per-Series Preferences Store (`createSeriesPreferencesStore`)

Persists per-series audio language, primary/secondary subtitle tracks, `±ms` subtitle offset, and playback speed locally and synchronizes bi-directionally with Jellyfin `10.10+` via `GET/POST /DisplayPreferences/{id}?userId={userId}&client={client}`.

### `SeriesPreferencesStoreOptions` & `SeriesPlaybackPreference` Data Contract

| Field | Type | Default | Constraints / Semantics |
| :--- | :--- | :--- | :--- |
| `storage` | `PreferenceStorageLike \| null` | `null` | Synchronous storage (`localStorage` or custom adapter). Corrupt JSON is ignored safely. |
| `storageKey` | `string` | `'openclient:series-playback-prefs:v1'` | Key used inside `storage`. |
| `jellyfinSync.serverUrl` | `string` | *(required if syncing)* | Base URL of the target Jellyfin server. |
| `jellyfinSync.userId` | `string` | *(required if syncing)* | Authenticated Jellyfin user ID. |
| `jellyfinSync.accessToken` | `string` | *(required if syncing)* | Jellyfin `MediaBrowser` access token. |
| `jellyfinSync.clientName` | `string` | `'openclient'` | Client identifier passed to `/DisplayPreferences`. |
| `jellyfinSync.displayPreferencesId` | `string` | `'openclient-series-prefs'` | DisplayPreferences record ID on the server. |
| `preference.playbackRate` | `number` | `1.0` | Clamped deterministically to `[0.25, 4.0]` (2 decimal places). |
| `preference.subtitleOffsetMs` | `number` | `0` | Sync offset in milliseconds restored on next episode load. |

---

## 3. Tiled JPEG Trickplay & `MediaSegments` Skip

### `TrickplayManifest` (`resolveTrickplayTile`)

| Field | Type | Constraints / Semantics |
| :--- | :--- | :--- |
| `serverUrl` | `string` | Jellyfin server base URL; trailing slashes are stripped. |
| `itemId` | `string` | Target media item ID (`GET /Videos/{itemId}/Trickplay/{width}/{sheetIndex}.jpg`). |
| `width` / `height` | `number` | Pixel dimensions of a single thumbnail tile (e.g. `320` × `180`). |
| `tileWidth` / `tileHeight` | `number` | Grid dimensions per sprite sheet (e.g. `10` × `10` = 100 tiles/sheet). |
| `thumbnailCount` | `number` | Total thumbnails across all sheets; hover timestamps past the end clamp safely to `thumbnailCount - 1`. |
| `intervalMs` | `number` | Milliseconds between tiles (minimum `100ms`, typically `10000ms`). |
| `mediaSourceId` | `string \| undefined` | Optional `?mediaSourceId=` query parameter appended to `spriteUrl`. |

### `SegmentSkipPolicy` (`evaluateMediaSegmentSkip`)

| Field | Type | Default | Semantics |
| :--- | :--- | :--- | :--- |
| `autoSkipIntro` | `boolean` | `false` | Automatically jumps to `segment.endSec` once when entering an `Intro` segment. |
| `autoSkipOutro` | `boolean` | `false` | Automatically jumps to `segment.endSec` once when entering an `Outro` segment. |
| `autoSkipRecap` | `boolean` | `false` | Automatically jumps to `segment.endSec` once when entering a `Recap` segment. |

> [!NOTE]
> **Anti-Loop Guarantee:** Pass a `skippedSegmentIds: Set<string>` to `evaluateMediaSegmentSkip()`. Once an intro/outro segment ID has been auto-skipped, manual user rewinds into that segment display the manual `Skip Intro` / `Skip Outro` button without trapping the user in an infinite skip loop.

---

## Where to Go Next

- [← Repository Hub (`README.md`)](../../README.md)
- [30-Second Self-Host & Drop-In ZIP Quickstart →](../tutorials/01-jellyfin-self-host-quickstart.md)
- [Live Streaming (Low-Latency Live Broadcast & Real-Time Chat) Walkthrough →](../tutorials/02-live-streaming-broadcast-walkthrough.md)
