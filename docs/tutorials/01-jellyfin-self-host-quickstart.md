<div align="center">

# 30-Second Jellyfin Self-Host & Drop-In `--webdir` Quickstart

**Run OpenClient Media alongside Jellyfin `10.10+` with one Docker command—or replace Jellyfin's built-in web client in under 2 minutes with zero build tools via `openclient-jellyfin-web.zip`.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](../../LICENSE)
[![Jellyfin 10.10+](https://img.shields.io/badge/Jellyfin-10.10%2B-00a4dc.svg)](https://jellyfin.org/)

**Jump to:** [**Option A: One-Command Docker →**](#option-a--30-second-one-command-docker-stack) · [**Option B: Drop-In ZIP →**](#option-b--zero-build-tools-drop-in-openclient-jellyfin-webzip) · [**Cold Walk-In Login →**](#cold-walk-in-login-password-quickconnect--multi-server) · [**Data Contracts →**](#configuration--data-contracts)

</div>

---

## Option A — 30-Second One-Command Docker Stack

Pairs official **Jellyfin `10.10`** (`:8096`) with **OpenClient Media** (`:8080`) pre-wired over a same-origin `/jellyfin/` reverse proxy (zero CORS setup, WebSocket `/socket` upgrades enabled):

```bash
git clone https://github.com/openwebclient/best-media-software-system-ever.git
cd best-media-software-system-ever
JELLYFIN_MEDIA_DIR=/path/to/your/media docker compose up -d
```

1. Open **[http://localhost:8080](http://localhost:8080)** in any browser (or pass `OPENCLIENT_UI_MODE=tv` for 10-foot Smart TV layout).
2. Complete Jellyfin's first-run wizard (if using a fresh volume) or sign in directly via **Password** or **6-digit QuickConnect**.
3. To stop cleanly: `docker compose down` *(media and Jellyfin SQLite volumes are preserved)*.

---

## Option B — Zero-Build-Tools Drop-In `openclient-jellyfin-web.zip`

Already running Jellyfin `10.10+` on Linux, macOS, NAS, or Docker? Download the prebuilt, immutable release archive directly from GitHub Releases—**Node.js and npm are not required**:

```bash
# 1. Download the latest drop-in bundle and its SHA-256 checksum
curl -fsSLO https://github.com/openwebclient/best-media-software-system-ever/releases/latest/download/openclient-jellyfin-web.zip
curl -fsSLO https://github.com/openwebclient/best-media-software-system-ever/releases/latest/download/openclient-jellyfin-web.zip.sha256

# 2. Verify cryptographic integrity (must print "openclient-jellyfin-web.zip: OK")
sha256sum -c openclient-jellyfin-web.zip.sha256

# 3. Extract into a clean directory
unzip -q openclient-jellyfin-web.zip -d /opt/openclient-web
```

Point Jellyfin's `--webdir` (or `JELLYFIN_WEB_DIR`) at `/opt/openclient-web`:

- **Existing Docker Jellyfin:** mount `-v /opt/openclient-web:/openclient-web:ro` and set `-e JELLYFIN_WEB_DIR=/openclient-web`.
- **Linux (`systemd`) / macOS CLI:** start Jellyfin with `jellyfin --webdir /opt/openclient-web`.
- **Local source build (optional):** `npm run package:jellyfin-dropin` emits `dist/openclient-jellyfin-web.zip` and `dist/openclient-jellyfin-web.zip.sha256`.

Because the drop-in archive ships `openclient-config.js` configured with `serverUrl: "same-origin"`, every API call and `/socket` WebSocket automatically targets the exact Jellyfin origin serving the page—zero rebuilds and zero hardcoded hostnames.

---

## Cold Walk-In Login (Password, QuickConnect & Multi-Server)

1. **Username & Password:** Click **Sign In**, enter your Jellyfin username and password. OpenClient authenticates via `POST /Users/AuthenticateByName` using the standard `MediaBrowser` authorization header and loads your libraries immediately.
2. **6-Digit QuickConnect (Smart TV / Living-Room Friendly):** Click **QuickConnect** to call `POST /QuickConnect/Initiate` and display a 6-digit code. Approve the code in your existing Jellyfin dashboard (**Dashboard → Quick Connect** or mobile app); OpenClient polls `GET /QuickConnect/Connect` and completes `POST /Users/AuthenticateWithQuickConnect` automatically.
3. **Multi-Server Switching:** Open the server selector in the header (or pass `?backend=jellyfin-live&server=https://your-second-server`) to add, health-check (`/System/Info/Public`), and switch between multiple home/cloud Jellyfin servers without clearing existing sessions.

---

## Configuration & Data Contracts

### 1. Runtime Browser Contract (`window.__OPENCLIENT_CONFIG__` / `openclient-config.js`)

Resolved at boot by `resolveRuntimeBootConfig()` (`src/bootstrap/runtimeConfig.ts`) with strict precedence:
**URL query (`?backend`, `?server`, `?ui`) → `window.__OPENCLIENT_CONFIG__` → SSR initial state → default (`backendMode: 'jellyfin'`, `uiMode: 'web'`)**.

| Field | Type | Default | Valid Values / Semantics |
| :--- | :--- | :--- | :--- |
| `backendMode` | `string \| undefined` | `'jellyfin'` *(or `'jellyfin-live'` if `serverUrl` is set)* | `'jellyfin'` (in-memory demo), `'jellyfin-live'` (real HTTP + `/socket` Jellyfin server), `'ott'` (commercial OTT adapter). |
| `serverUrl` | `string \| undefined` | `null` | `'same-origin'` (resolves to `window.location.origin`), relative proxy path (e.g. `'/jellyfin'`), or full origin URL (`'https://media.example.com'`). |
| `uiMode` | `'web' \| 'tv' \| undefined` | `'web'` | `'web'` (desktop/mobile floating top bar + responsive grid) or `'tv'` (10-foot collapsed focus rail + spatial LRUD D-pad navigation). Any other value falls back safely to `'web'`. |

### 2. Docker Compose & Container Environment Variables (`docker-compose.yml`, `docker/entrypoint.sh`)

| Variable | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `JELLYFIN_MEDIA_DIR` | Host path | `./.local-media` | Host directory mounted read-only (`:ro`) into Jellyfin at `/media`. |
| `JELLYFIN_PORT` | TCP port | `8096` | Host port mapped to Jellyfin's native HTTP port `8096`. |
| `OPENCLIENT_PORT` | TCP port | `8080` | Host port mapped to OpenClient's Nginx container port `80`. |
| `JELLYFIN_UPSTREAM_URL` | Internal URL | Docker internal port `8096` (`jellyfin` service) | Upstream Jellyfin origin proxied under `/jellyfin/` by `docker/nginx.conf.template`. |
| `JELLYFIN_PUBLIC_URL` | URL / path | `/jellyfin` | Value written to `openclient-config.js` `serverUrl` at container startup (no image rebuild required). |
| `OPENCLIENT_UI_MODE` | `'web' \| 'tv'` | `web` | Value written to `openclient-config.js` `uiMode` at container startup; unknown values fall back to `'web'`. |

### 3. Drop-In Packager CLI Contract (`scripts/build-jellyfin-dropin.ts`)

| Flag | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `--target <id>` | Target ID | `desktop-web` | Target manifest under `targets/` (`desktop-web`, `mobile-web`, `tizen`, `webos`, `vidaa`, `playstation`, `xbox`). |
| `--out <dir>` | Path | `dist` | Output directory for composed bundle + `openclient-config.js` + `version.json`. |
| `--same-origin` | Boolean | `false` | Forces `serverUrl: "same-origin"` for direct Jellyfin `--webdir` hosting (overrides `--server` and `JELLYFIN_SERVER_URL`). |
| `--server <url>` | URL / path | `JELLYFIN_SERVER_URL` or `'/jellyfin'` | Custom Jellyfin base URL written into `openclient-config.js` when `--same-origin` is not set. |
| `--ui <mode>` | `'web' \| 'tv'` | `web` | Initial `uiMode` written into `openclient-config.js`. |
| `--zip <path>` | Path | `undefined` | When set, packages `--out` into a flat `.zip` archive and writes a companion `<path>.sha256` checksum file. |

---

## Where to Go Next

- [← Repository Hub (`README.md`)](../../README.md)
- [Local-to-Hosted Jellyfin Cloud Migration (`$0` Hybrid & AWS CDK) →](../how-to/jellyfin-local-to-hosted-migration.md)
- [Install on LG webOS & Samsung Tizen Smart TVs →](../how-to/device-installation-guide.md)
