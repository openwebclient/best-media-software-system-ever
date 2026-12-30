<div align="center">

# Live Streaming (Low-Latency Live Broadcast, Playback & Real-Time Chat) Walkthrough

**Step-by-step guide to broadcasting from OBS Studio into OpenClient Media across Desktop, Mobile, LG webOS, Samsung Tizen, Xbox, and PlayStation — from a `$0/mo` self-hosted MediaMTX container to global AWS IVS scale**

[![OBS Studio → LL-HLS](https://img.shields.io/badge/Ingest-OBS%20Studio%20%E2%86%92%20LL--HLS-e50914.svg)](#part-1-go-live-in-5-minutes-self-hosted-0mo-with-obs--mediamtx)
[![Latency: 2–4s LL-HLS](https://img.shields.io/badge/Latency-2--4s%20LL--HLS%20%7C%20%3C500ms%20WHEP-22c55e.svg)](#architecture-overview)
[![AWS IVS Cloud Scale](https://img.shields.io/badge/Cloud%20Scale-Amazon%20IVS%20%2B%20KMS%20ES256-f59e0b.svg)](#part-2-scaling-to-10000-concurrent-viewers-amazon-ivs--openclient-security-plane)

**Jump to:** &nbsp; [**← Repo Home**](../../README.md) &nbsp;·&nbsp; [**🏗️ Architecture & Cost →**](#architecture-overview) &nbsp;·&nbsp; [**🎥 Go Live in 5 Min (OBS + MediaMTX) →**](#part-1-go-live-in-5-minutes-self-hosted-0mo-with-obs--mediamtx) &nbsp;·&nbsp; [**☁️ Global Scale (Amazon IVS) →**](#part-2-scaling-to-10000-concurrent-viewers-amazon-ivs--openclient-security-plane) &nbsp;·&nbsp; [**💬 Real-Time Live Chat & Presence →**](#part-3-adding-low-latency-live-chat--viewer-presence) &nbsp;·&nbsp; [**📋 Configuration & Data Contracts →**](#configuration--data-contracts-rfc-001-section-1010) &nbsp;·&nbsp; [**📺 Multi-Target TV Playback →**](#part-4-watching-your-live-stream-on-desktop-mobile--smart-tvs)

</div>

> [!NOTE]
> **Plain-Language Key Terms:** **RTMP (Real-Time Messaging Protocol)** = the standard push protocol OBS Studio uses to upload your camera/game capture to a live video server · **LL-HLS (Low-Latency HTTP Live Streaming)** = chunked `.m3u8` streaming that trims traditional 20-second broadcast delay down to `2–4 seconds` while staying compatible with Safari, Chrome, LG webOS, and Samsung Tizen · **WebRTC / WHEP** = sub-second (`< 500ms`) browser-native live video delivery · **Ingest** = receiving and packaging the broadcaster's raw video feed before fanning it out to viewers.

---

## Architecture Overview

OpenClient Media already ships live HLS playback (`ShakaPlaybackEngine` + `<sbc-video-player>`), live channel switching (`<sbc-live-tv-guide>`), and `sbc-live-ended` auto-exit. Turning that into a low-latency live broadcast & real-time chat platform only adds **ingest**, **low-latency fan-out**, and a **WebSocket chat/presence layer**:

```mermaid
flowchart LR
    OBS["OBS Studio (RTMP / SRT / WHIP Push)"] --> Ingest["Ingest & Packager (MediaMTX Self-Hosted OR Amazon IVS)"]
    Ingest --> Video["LL-HLS (.m3u8) / WebRTC-WHEP Stream"]
    Auth["openclient-security-plane (KMS ES256 Signed Playback & Chat JWTs)"] --> Video
    Auth --> ChatGW["WebSocket Chat & Viewer Presence (API Gateway WS + DynamoDB TTL)"]
    Video --> Clients["OpenClient Media Apps (Desktop, Mobile, LG webOS, Samsung Tizen, Xbox, PlayStation)"]
    ChatGW --> Clients
```

### Quantitative Cost & Trade-Off Comparison (Baseline: 100 hrs/mo Live, 50 vs. 2,000 Peak Concurrent Viewers)

| Approach | Glass-to-Glass Latency | Est. Monthly Infra Cost (50 Viewers) | Est. Monthly Infra Cost (2,000 Viewers) | Ops Burden (`eng-hrs/mo`) | Where **Not** to Adopt |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Option A: Self-Hosted MediaMTX (Docker / `t4g.small`)** | `2–4s` (LL-HLS) / `< 0.5s` (WHEP) | `$0` (home LAN) – `$15/mo` (single VPS) | `$60–$140/mo` (bandwidth-bound; needs CDN/origin shield) | `2–4 eng-hrs/mo` | Unsuitable for sudden 10k+ viewer spikes without adding CloudFront origin shield or multi-region relays |
| **Option B: Managed Amazon IVS Low-Latency** | `2–3s` global | `~$260/mo` (`100 hrs` HD ingest + `5,000 viewer-hrs`) | `~$3,200–$8,500/mo` (usage-metered global edge) | `< 1 eng-hr/mo` | Overkill for hobby/small-community streams (`< 100` viewers) where a `$10/mo` MediaMTX server suffices |
| **Industry Comparison (Status Quo): Third-Party Live Platforms (e.g., Twitch / YouTube Embedded Iframes)** | `3–6s` | `$0` direct (50% sub revenue split + forced platform ads) | `$0` direct (zero UI/brand/data ownership; blocked on Smart TVs) | `0 eng-hrs/mo` | Fails when you need white-label Smart TV apps (Tizen/webOS), private/HIPAA/enterprise streams, or custom monetization |

*Assumptions: 100 broadcast hours/month at 1080p60 (`6 Mbps`), average 1 hr watch session per viewer, blended infra pricing in `us-east-1` (`Est. Pending Benchmark` for custom multi-region CDN relays).*

---

## Part 1: Go Live in 5 Minutes (Self-Hosted `$0/mo` with OBS + MediaMTX)

Verified against the official [Bluenviron MediaMTX documentation](https://github.com/bluenviron/mediamtx).

### Step 1A — Start MediaMTX with One Command (CORS & LL-HLS Pre-Configured)

This repository ships a ready-to-run [`docker-compose.livestream.yml`](../../docker-compose.livestream.yml) paired with [`docker/mediamtx.yml`](../../docker/mediamtx.yml) (`hlsVariant: lowLatency`, `hlsPartDuration: 200ms`, `hlsAllowOrigin: '*'`, RTMP `1935`, SRT `8890/udp`, WebRTC/WHEP `8889`, and LL-HLS `8888`):

```bash
docker compose -f docker-compose.livestream.yml up -d
```

To verify your local MediaMTX or remote LL-HLS endpoint with the repo's dual-mode wire suite:

```bash
LIVESTREAM_LIVE_URL=http://127.0.0.1:8888/live/bradley/index.m3u8 node --test tests/integration/liveStreamingChatIntegration.integration.test.ts
```

### Step 1B — Configure OBS Studio to Stream to MediaMTX

1. Open **OBS Studio** → **Settings** → **Stream**.
2. Set **Service** to **`Custom...`**.
3. Set **Server** to `rtmp://<YOUR_LAN_OR_VPS_IP>:1935/live` (use `rtmp://localhost:1935/live` if OBS and Docker are on the same machine).
4. Set **Stream Key** to your channel slug (for example, `bradley`).
5. Under **Settings → Output → Streaming**:
   - **Video Encoder:** `x264` or hardware (`Apple VT H264` / `NVENC H.264`)
   - **Keyframe Interval:** **`2 s`** (critical for fast `2–4s` LL-HLS join time!)
   - **Tune / Profile:** `zerolatency` (if using `x264`), `high` profile, `4500–6000 Kbps`
6. Click **Apply** → **OK** → **Start Streaming**.

### Step 1C — Watch Instantly Inside OpenClient Media (Zero Code Changes!)

MediaMTX immediately publishes your live LL-HLS playlist at:

http://<YOUR_LAN_OR_VPS_IP>:8888/live/bradley/index.m3u8

Open your OpenClient Media app (or Workbench):
1. Navigate to **Open Media** (`/open-media`) or **Live TV** (`/live-tv`).
2. Paste the MediaMTX playlist URL from Step 1C above into the stream URL field (or add it to an `.m3u` playlist).
3. Press **Play** — `ShakaPlaybackEngine` tunes directly to the live edge with real-time ABR, live indicator badge, and WebVTT captions support.

> [!TIP]
> **HTTPS Mixed-Content Rule:** If your OpenClient web app is hosted over HTTPS (CloudFront / GitHub Pages), browsers block plain HTTP HLS playlists unless served over HTTPS (or tested locally on `localhost`). Put Caddy, nginx, or Cloudflare Tunnel in front of port `8888` so your live stream URL uses TLS.

---

## Part 2: Scaling to 10,000+ Concurrent Viewers (Amazon IVS + `openclient-security-plane`)

When moving from a single-server stream to global low-latency broadcasts with private/subscriber-only playback:

1. **Create an Amazon IVS Low-Latency Channel** (`aws ivs create-channel --name openclient-live --latency-mode LOW --type STANDARD`).
   - Copy the returned **Ingest Server** (`rtmps://...global-contribute.live-video.net:443/app/`) and **Stream Key** into OBS Studio.
   - Copy the returned **Playback URL** (HTTPS `.m3u8` endpoint).
2. **Gate Subscriber / Private Streams with `openclient-security-plane`:**
   - Mint short-lived (`5–15 min`) `ES256` playback JWTs using your existing AWS KMS asymmetric signing key (`/.well-known/jwks.json`) and attach the token as `?token=<jwt>` to the IVS playback URL when Private Channel Authorization is enabled.
3. **Register the Channel in Your Backend Adapter:**
   - Return the channel from `backend.liveTv.getChannels()` with `isLive: true`, `streamFormat: 'hls'`, and `streamUrl: '<IVS_PLAYBACK_URL>'`. Every target (Desktop, Mobile, LG webOS, Samsung Tizen, Consoles) discovers and plays it automatically.

---

## Part 3: Adding Low-Latency Live Chat & Viewer Presence

Implemented in [`src/live/`](../../src/live/index.ts) (exported from the package root and kept under the `38 KB` gzipped Smart TV shell budget):

1. **Real-Time Live Chat & Viewer Presence Engine (`createLiveChatEngine` in [`src/live/liveChatEngine.ts`](../../src/live/liveChatEngine.ts)):**
   - Hard **150-message bounded ring buffer** (`maxMessages`, default `150`, tracking `droppedCount`) so Smart TV heap never grows unbounded during a 6-hour stream.
   - Configurable slow-mode rate limit (`slowModeSec`, exempting `broadcaster` and `mod` roles), moderator `deleteMessage(id)` and `timeoutUser(userId, durationSec)` with automatic message purging and expiry pruning, `5s` viewer-presence heartbeat cadence, injectable WebSocket seam (`createSocket`), and deterministic `destroy()` teardown (`0` leaked listeners or unclosed sockets verified across 50 connect/destroy cycles).
2. **Live Channel Header, Live-Edge Lag Recovery & Amazon IVS Adapter (`createLiveChannelController` & `buildIvsPlaybackUrl` in [`src/live/liveChannelController.ts`](../../src/live/liveChannelController.ts)):**
   - Tracks `isLive`, `viewerCount`, `startedAtMs` → `uptimeLabel` (`HH:MM:SS`), coupled `toggleFollow()` / `toggleNotifications()` actions, `computeLiveEdgeLagSec()` + `jumpToLiveEdge()` low-latency recovery, offline/raid handoff (`triggerRaid`), and validated `?token=` signing via `buildIvsPlaybackUrl`.
3. **WebSocket Room Gateway (`openclient-security-plane` extension):**
   - AWS API Gateway WebSocket API (`$connect`, `$disconnect`, `sendMessage`, `heartbeat`) backed by DynamoDB (`PK: CHANNEL#<id>`, `SK: CONN#<connId>` with `ttlEpoch` auto-pruning) authenticating `$connect` with the same KMS `ES256` JWT flow; verified locally via a zero-dependency RFC 6455 WebSocket + LL-HLS wire server in [`tests/integration/liveStreamingChatIntegration.integration.test.ts`](../../tests/integration/liveStreamingChatIntegration.integration.test.ts).

---

## Configuration & Data Contracts (RFC-001 Section 10.10)

### 1. `docker-compose.livestream.yml` & `docker/mediamtx.yml` Ports and Environment Variables

**Resolution Precedence:** Shell / Compose environment variables (`MTX_*` via `docker-compose.livestream.yml`) **>** [`docker/mediamtx.yml`](../../docker/mediamtx.yml) **>** MediaMTX built-in defaults.

| Variable | Type / Format | Default | Port / Protocol | Purpose & Merge Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `MEDIAMTX_RTMP_PORT` | Host TCP port (`1–65535`) | `1935` | `1935/tcp` (RTMP) | OBS Studio RTMP push ingest (`rtmp://host:1935/live/<key>`). Replace. |
| `MEDIAMTX_SRT_PORT` | Host UDP port (`1–65535`) | `8890` | `8890/udp` (SRT) | Loss-resilient SRT ingest for mobile/cellular encoders. Replace. |
| `MEDIAMTX_WEBRTC_PORT` | Host TCP port (`1–65535`) | `8889` | `8889/tcp` (WHEP) | Sub-second (`< 500ms`) WebRTC/WHEP browser playback. Replace. |
| `MEDIAMTX_HLS_PORT` | Host TCP port (`1–65535`) | `8888` | `8888/tcp` (LL-HLS) | Low-latency `.m3u8` playback for Web, LG webOS & Samsung Tizen. Replace. |
| `MEDIAMTX_CORS_ORIGIN` | Origin string (`*` or URL) | `*` | `MTX_HLSALLOWORIGIN` / `MTX_WEBRTCALLOWORIGIN` | Browser/TV CORS header for playlist & WHEP requests. Replace. |
| `MEDIAMTX_HLS_VARIANT` | `'lowLatency' \| 'fmp4' \| 'mpegts'` | `lowLatency` | `MTX_HLSVARIANT` | Selects LL-HLS partial segment muxing (`EXT-X-PART`). Replace. |
| `MEDIAMTX_HLS_PART_DURATION` | Go duration string (`100ms–1s`) | `200ms` | `MTX_HLSPARTDURATION` | Partial CMAF chunk duration balancing latency vs. overhead. Replace. |
| `LIVESTREAM_LIVE_URL` | Full `.m3u8` HTTP(S) URL | `''` (local wire server) | Test runner env var | Dual-mode override for [`tests/integration/liveStreamingChatIntegration.integration.test.ts`](../../tests/integration/liveStreamingChatIntegration.integration.test.ts). |

### 2. `createLiveChatEngine(options: LiveChatEngineOptions)` Data Contract

| Option Field | TypeScript Type | Default | Valid Range / Enum | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `channelId` | `string` *(required)* | — | Non-empty trimmed string | Room identifier appended as `?channel=`. Throws `Error` if blank. |
| `endpointUrl` | `string \| undefined` | `undefined` | Valid `ws://` or `wss://` URL | WebSocket room gateway URL; `connect()` is a no-op if omitted. |
| `authToken` | `string \| undefined` | `undefined` | Non-empty JWT string | Appended as `?token=` when connecting unless already present in URL. |
| `userId` | `string \| undefined` | `'viewer-local'` | Non-empty string | Local sender ID checked against active moderation timeouts. |
| `username` | `string \| undefined` | `userId` | Non-empty string | Display handle attached to outbound chat messages. |
| `role` | `'broadcaster' \| 'mod' \| 'sub' \| 'viewer'` | `'viewer'` | Enum above | `'broadcaster'` and `'mod'` bypass client-side `slowModeSec` throttling. |
| `maxMessages` | `number \| undefined` | `150` | Integer `>= 1` | Bounded ring-buffer cap; evicts oldest messages and increments `droppedCount`. |
| `slowModeSec` | `number \| undefined` | `0` | Number `>= 0` | Minimum seconds between consecutive viewer messages; mutable via `setSlowMode()`. |
| `presenceIntervalMs` | `number \| undefined` | `5000` | Integer `>= 0` (`0` disables) | Periodic `{ type: 'heartbeat' }` cadence while WebSocket is open. |
| `createSocket` | `(url: string) => LiveChatSocketLike` | Native `WebSocket` | Injectable transport factory | Enables deterministic unit tests and custom runtimes without global `WebSocket`. |
| `now` | `() => number` | `Date.now` | Epoch ms provider | Deterministic clock seam for slow-mode, timeout expiry, and presence timestamps. |

**`sendMessage(text)` Failure / Rejection Modes (`LiveChatSendResult.reason`):**
- `'empty'` — Message contained only whitespace (`accepted: false`).
- `'slow_mode'` — Non-exempt viewer sent within `slowModeSec` window (`retryAfterMs` reports remaining cooldown).
- `'timed_out'` — Local `userId` has an active moderation timeout (`retryAfterMs` reports remaining lockout).
- `'destroyed'` — Engine was already torn down via `destroy()`.

**Wire Frame Protocol (`LiveChatServerFrame`):**
- Inbound: `{ type: 'chat', message }`, `{ type: 'delete', messageId }`, `{ type: 'timeout', userId, durationSec, expiresAtMs? }`, `{ type: 'presence', viewerCount, updatedAtMs? }`, `{ type: 'error', code, message }`. Malformed JSON frames are safely ignored without throwing.
- Outbound: `{ type: 'chat', channelId, message }`, `{ type: 'delete', channelId, messageId }`, `{ type: 'timeout', channelId, userId, durationSec, expiresAtMs }`, `{ type: 'heartbeat', channelId, userId, timestampMs }`.

### 3. `createLiveChannelController(options: LiveChannelControllerOptions)` Data Contract

| Option Field | TypeScript Type | Default | Valid Range | Behavior |
| :--- | :--- | :--- | :--- | :--- |
| `channelId` | `string` *(required)* | — | Non-empty trimmed string | Channel identifier. Throws `Error` if blank. |
| `title` | `string \| undefined` | `channelId` | String | Stream title displayed in channel header. |
| `isLive` | `boolean \| undefined` | `false` | `boolean` | Initial live broadcast flag; when `false`, `uptimeLabel` is `'00:00:00'`. |
| `viewerCount` | `number \| undefined` | `0` | Integer `>= 0` | Concurrent viewer count (clamped to `>= 0`, non-finite coerced to `0`). |
| `startedAtMs` | `number \| null \| undefined` | `now()` if live, else `null` | Epoch ms or `null` | Anchor for `formatUptimeLabel()` (`HH:MM:SS`). |
| `following` | `boolean \| undefined` | `false` | `boolean` | `toggleFollow()` to `false` automatically clears `notificationsEnabled`. |
| `notificationsEnabled` | `boolean \| undefined` | `false` | `boolean` | `toggleNotifications()` to `true` automatically sets `following = true`. |
| `liveEdgeThresholdSec` | `number \| undefined` | `4` | Number `>= 0.5` | Max lag (seconds) for `atLiveEdge === true` before prompting "Jump to Live". |
| `playbackUrl` | `string \| null \| undefined` | `null` | URL string or `null` | Active LL-HLS / IVS URL; updated automatically if `triggerRaid()` supplies `targetPlaybackUrl`. |
| `onSeekToLiveEdge` | `(liveEdgeSec: number) => void` | `undefined` | Callback | Invoked synchronously by `jumpToLiveEdge()` to seek the underlying video player. |
| `now` | `() => number` | `Date.now` | Epoch ms provider | Deterministic clock seam for `uptimeLabel` and `raidTarget.triggeredAtMs`. |

### 4. `buildIvsPlaybackUrl(options: IvsPlaybackTokenOptions)` Data Contract & Failure Modes

| Field | TypeScript Type | Required | Validation & Failure Modes |
| :--- | :--- | :--- | :--- |
| `playbackUrl` | `string` | Yes | Must be a valid `http:` or `https:` URL. Throws `Error` on blank string, unparseable URL, or disallowed protocol (e.g., `javascript:`, `file:`). |
| `signedToken` | `string \| undefined` | No | When provided, must be non-empty with zero whitespace; set via `url.searchParams.set('token', token)` preserving all existing query parameters. Throws `Error` if blank or malformed. |

---

## Part 4: Watching Your Live Stream on Desktop, Mobile & Smart TVs

- **Desktop & Mobile Web:** Side-by-side cinema layout (`16:9` player left, collapsible `340px` live chat panel right on desktop; stacked player-top + chat-bottom on mobile).
- **LG webOS & Samsung Tizen Smart TVs:** Full-bleed `10-foot` cinema player with optional translucent right-edge chat overlay toggled via remote OK/Menu button — see the **[Target Device Installation Guide](../how-to/device-installation-guide.md)** to sideload directly onto your TV.

---

### Where to Go Next

You now have everything required to go live from OBS Studio into OpenClient Media today and scale to low-latency global live broadcasts with real-time chat.

- **← Previous:** [Target Device Installation Guide (LG webOS & Samsung Tizen)](../how-to/device-installation-guide.md)
- **Next →** [Hosted Jellyfin Migration Guide](../how-to/jellyfin-local-to-hosted-migration.md)
- **Repo Home:** [Best Media Software System Ever](../../README.md)
