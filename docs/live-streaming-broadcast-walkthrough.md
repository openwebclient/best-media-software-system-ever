<div align="center">

# Live Streaming (Twitch-Style Broadcast, Low-Latency Playback & Live Chat) Walkthrough

**Step-by-step guide to broadcasting from OBS Studio into OpenClient Media across Desktop, Mobile, LG webOS, Samsung Tizen, Xbox, and PlayStation — from a `$0/mo` self-hosted MediaMTX container to global AWS IVS scale**

[![OBS Studio → LL-HLS](https://img.shields.io/badge/Ingest-OBS%20Studio%20%E2%86%92%20LL--HLS-e50914.svg)](#part-1-go-live-in-5-minutes-self-hosted-0mo-with-obs--mediamtx)
[![Latency: 2–4s LL-HLS](https://img.shields.io/badge/Latency-2--4s%20LL--HLS%20%7C%20%3C500ms%20WHEP-22c55e.svg)](#architecture-overview)
[![AWS IVS Cloud Scale](https://img.shields.io/badge/Cloud%20Scale-Amazon%20IVS%20%2B%20KMS%20ES256-f59e0b.svg)](#part-2-scaling-to-10000-concurrent-viewers-amazon-ivs--openclient-security-plane)

**Jump to:** &nbsp; [**← Repo Home**](../README.md) &nbsp;·&nbsp; [**🏗️ Architecture & Cost →**](#architecture-overview) &nbsp;·&nbsp; [**🎥 Go Live in 5 Min (OBS + MediaMTX) →**](#part-1-go-live-in-5-minutes-self-hosted-0mo-with-obs--mediamtx) &nbsp;·&nbsp; [**☁️ Global Scale (Amazon IVS) →**](#part-2-scaling-to-10000-concurrent-viewers-amazon-ivs--openclient-security-plane) &nbsp;·&nbsp; [**💬 Real-Time Live Chat & Presence →**](#part-3-adding-twitch-style-live-chat--viewer-presence) &nbsp;·&nbsp; [**📺 Multi-Target TV Playback →**](#part-4-watching-your-live-stream-on-desktop-mobile--smart-tvs)

</div>

> [!NOTE]
> **Plain-Language Key Terms:** **RTMP (Real-Time Messaging Protocol)** = the standard push protocol OBS Studio uses to upload your camera/game capture to a live video server · **LL-HLS (Low-Latency HTTP Live Streaming)** = chunked `.m3u8` streaming that trims traditional 20-second broadcast delay down to `2–4 seconds` while staying compatible with Safari, Chrome, LG webOS, and Samsung Tizen · **WebRTC / WHEP** = sub-second (`< 500ms`) browser-native live video delivery · **Ingest** = receiving and packaging the broadcaster's raw video feed before fanning it out to viewers.

---

## Architecture Overview

OpenClient Media already ships live HLS playback (`ShakaPlaybackEngine` + `<sbc-video-player>`), live channel switching (`<sbc-live-tv-guide>`), and `sbc-live-ended` auto-exit. Turning that into a Twitch-style live creator platform only adds **ingest**, **low-latency fan-out**, and a **WebSocket chat/presence layer**:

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
| **Status Quo: Hosting on Twitch / YouTube Embedded Iframes** | `3–6s` | `$0` direct (50% sub revenue split + forced platform ads) | `$0` direct (zero UI/brand/data ownership; blocked on Smart TVs) | `0 eng-hrs/mo` | Fails when you need white-label Smart TV apps (Tizen/webOS), private/HIPAA/enterprise streams, or custom monetization |

*Assumptions: 100 broadcast hours/month at 1080p60 (`6 Mbps`), average 1 hr watch session per viewer, blended infra pricing in `us-east-1` (`Est. Pending Benchmark` for custom multi-region CDN relays).*

---

## Part 1: Go Live in 5 Minutes (Self-Hosted `$0/mo` with OBS + MediaMTX)

Verified against the official [Bluenviron MediaMTX documentation](https://github.com/bluenviron/mediamtx).

### Step 1A — Start MediaMTX with CORS Enabled for Browser & TV Clients

Create a `mediamtx.yml` file so OpenClient's web and Smart TV apps can fetch the LL-HLS playlist cleanly across origins:

```yaml
hls: yes
hlsVariant: lowLatency
hlsSegmentDuration: 1s
hlsPartDuration: 200ms
hlsAllowOrigin: '*'
```

Launch MediaMTX in Docker exposing port `1935` (RTMP ingest) and port `8888` (LL-HLS playback):

```bash
docker run --rm -it \
  -p 1935:1935 \
  -p 8888:8888 \
  -v "$(pwd)/mediamtx.yml:/mediamtx.yml:ro" \
  bluenviron/mediamtx:latest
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
1. Navigate to **Open Media** (`/source`) or **Live TV** (`/live-tv`).
2. Paste `http://<YOUR_LAN_OR_VPS_IP>:8888/live/bradley/index.m3u8` into the stream URL field (or add it to an `.m3u` playlist).
3. Press **Play** — `ShakaPlaybackEngine` tunes directly to the live edge with real-time ABR, live indicator badge, and WebVTT captions support.

> [!TIP]
> **HTTPS Mixed-Content Rule:** If your OpenClient web app is hosted on `https://` (CloudFront / GitHub Pages), browsers block `http://` HLS playlists unless served over `https://` (or tested on `http://localhost`). Put Caddy, nginx, or Cloudflare Tunnel in front of port `8888` so your live stream URL is `https://stream.yourdomain.com/live/bradley/index.m3u8`.

---

## Part 2: Scaling to 10,000+ Concurrent Viewers (Amazon IVS + `openclient-security-plane`)

When moving from a single-server stream to global low-latency broadcasts with private/subscriber-only playback:

1. **Create an Amazon IVS Low-Latency Channel** (`aws ivs create-channel --name openclient-live --latency-mode LOW --type STANDARD`).
   - Copy the returned **Ingest Server** (`rtmps://...global-contribute.live-video.net:443/app/`) and **Stream Key** into OBS Studio.
   - Copy the returned **Playback URL** (`https://...m3u8`).
2. **Gate Subscriber / Private Streams with `openclient-security-plane`:**
   - Mint short-lived (`5–15 min`) `ES256` playback JWTs using your existing AWS KMS asymmetric signing key (`/.well-known/jwks.json`) and attach the token as `?token=<jwt>` to the IVS playback URL when Private Channel Authorization is enabled.
3. **Register the Channel in Your Backend Adapter:**
   - Return the channel from `backend.liveTv.getChannels()` with `isLive: true`, `streamFormat: 'hls'`, and `streamUrl: '<IVS_PLAYBACK_URL>'`. Every target (Desktop, Mobile, LG webOS, Samsung Tizen, Consoles) discovers and plays it automatically.

---

## Part 3: Adding Twitch-Style Live Chat & Viewer Presence

Tracked in the live-streaming implementation roadmap issue:

1. **WebSocket Room Gateway (`openclient-security-plane` extension):**
   - AWS API Gateway WebSocket API (`$connect`, `$disconnect`, `sendMessage`, `heartbeat`) backed by DynamoDB (`PK: CHANNEL#<id>`, `SK: CONN#<connId>` with `ttlEpoch` auto-pruning so zero zombie connections linger).
   - Authenticate `$connect` using the same KMS `ES256` JWT flow; enforce per-user rate limiting (slow mode), moderator delete/timeout events, and live viewer count broadcasts every `5s`.
2. **Zero-Framework `<sbc-live-chat>` Component (`@openwebclient/ui-ecosystem`):**
   - Bounded DOM ring buffer (keeps max `150` visible chat messages so Smart TV heap never grows unbounded during a 6-hour stream!).
   - Auto-scroll with "Pause on scroll-up + Jump to latest" pill, username badges (`BROADCASTER`, `MOD`, `SUB`), custom emotes, and full teardown in `disconnectedCallback()`.
3. **Stream Header & Go-Live Alerts (`<sbc-stream-channel-header>`):**
   - Live red dot + real-time concurrent viewer counter, uptime clock, Follow/Notify toggle, and `sbc-live-ended` Raid / Offline screen handoff.

---

## Part 4: Watching Your Live Stream on Desktop, Mobile & Smart TVs

- **Desktop & Mobile Web:** Side-by-side cinema layout (`16:9` player left, collapsible `340px` live chat panel right on desktop; stacked player-top + chat-bottom on mobile).
- **LG webOS & Samsung Tizen Smart TVs:** Full-bleed `10-foot` cinema player with optional translucent right-edge chat overlay toggled via remote OK/Menu button — see the **[Target Device Installation Guide](./device-installation-guide.md)** to sideload directly onto your TV.

---

### Where to Go Next

You now have everything required to go live from OBS Studio into OpenClient Media today and scale to Twitch-grade global streams with live chat.

- **← Previous:** [Target Device Installation Guide (LG webOS & Samsung Tizen)](./device-installation-guide.md)
- **Next →** [Hosted Jellyfin Migration Guide](./jellyfin-local-to-hosted-migration.md)
- **Repo Home:** [Best Media Software System Ever](../README.md)
