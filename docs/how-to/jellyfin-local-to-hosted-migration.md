<div align="center">

# Local-to-Hosted Jellyfin Server Migration Guide

**Step-by-step runbook to expose an existing local Jellyfin server over HTTPS (`$0/mo`) or migrate your entire local Jellyfin database, watch history, plugins, and media library to a completely hosted cloud server**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](../../LICENSE)
[![AWS CDK](https://img.shields.io/badge/AWS%20CDK-Zero%20NAT%20%7C%20Zero%20ALB-FF9900.svg)](../infra/jellyfinHostStack.ts)
[![Cost](https://img.shields.io/badge/Hosting-$0%20Hybrid%20%7C%20Low--Cost%20Cloud-22c55e.svg)](#choosing-your-hosting-tier)

[<kbd>&nbsp;README&nbsp;</kbd>](../../README.md) [<kbd>&nbsp;Demo&nbsp;</kbd>](../../DEMO.md) [<kbd>&nbsp;Architecture&nbsp;</kbd>](../explanation/architecture.md) [<kbd>&nbsp;Testing & CI&nbsp;</kbd>](../how-to/testing-and-ci.md) [<kbd>&nbsp;Contributing&nbsp;</kbd>](../../CONTRIBUTING.md)

</div>

> [!TIP]
> **Start with Path 1 (`$0/mo`, 5 minutes)** if your media files already live on a local Mac/PC/NAS, and upgrade to **Path 2 (Completely Hosted)** when you want 24/7 cloud uptime independent of your home network.

<details>
<summary><b>Table of Contents</b></summary>

- [Choosing Your Hosting Tier](#choosing-your-hosting-tier)
- [Path 1 — `$0/mo` Hosted Client + Local Jellyfin Over HTTPS](#path-1--0mo-hosted-client--local-jellyfin-over-https)
- [Path 2 — Convert Your Local Jellyfin Server to Completely Hosted](#path-2--convert-your-local-jellyfin-server-to-completely-hosted)
  - [Step 1: Back Up Your Local Jellyfin Config, DBs & Watch History](#step-1-back-up-your-local-jellyfin-config-dbs--watch-history)
  - [Step 2: Provision Your Cloud Host (AWS Private VPC Origin or `$0` Oracle ARM VM)](#step-2-provision-your-cloud-host-aws-private-vpc-origin-or-0-oracle-arm-vm)
  - [Step 3: Transfer Config, Watch History & Media Library](#step-3-transfer-config-watch-history--media-library)
  - [Step 4: Configure Base URL, Reverse Proxy & Hardware Transcoding](#step-4-configure-base-url-reverse-proxy--hardware-transcoding)
  - [Step 5: Point Your Hosted Client at the Live Server & Verify](#step-5-point-your-hosted-client-at-the-live-server--verify)

</details>

---

## Choosing Your Hosting Tier

| Hosting Tier | Client Host | Jellyfin Server Host | Monthly Cost | Best For |
| :--- | :--- | :--- | :---: | :--- |
| **Path 1 — Hybrid `$0/mo`** | GitHub Pages (`bbcawodu.github.io/best-media-software-system-ever/`) or AWS CloudFront Always-Free | Your existing Mac/PC/NAS exposed via **Cloudflare Tunnel** or **Tailscale Serve** | **`$0.00/mo`** | Zero media upload; watch your full existing home library from an HTTPS cloud client in 5 minutes |
| **Path 2A — Completely Hosted (`$0/mo` Oracle ARM)** | GitHub Pages or AWS CloudFront Always-Free | Oracle Cloud Always-Free ARM Ampere VM (`4 OCPU / 24 GB RAM` + Docker Jellyfin + Caddy HTTPS) | **`$0.00/mo`** | 24/7 standalone cloud server with zero home-PC dependency |
| **Path 2B — Completely Hosted (All-in-AWS Unified Stack)** | AWS CloudFront OAC (`UnifiedMediaPlatformStack`) | Private ARM64 EC2 (`JellyfinHostStack`, `$0` NAT GW, `$0` ALB, CloudFront VPC Origin, nightly auto-stop) | **`~$8–15/mo`** *(+ EBS media storage)* | Single-origin CloudFront `/jellyfin/` proxy with zero CORS, zero public EC2 IP, and enterprise IAM |

---

## Path 1 — `$0/mo` Hosted Client + Local Jellyfin Over HTTPS

Browsers block an HTTPS client from calling a plain HTTP LAN Jellyfin server (Mixed Content) and require Chrome Private Network Access (`Access-Control-Allow-Private-Network: true`) plus rewritten HLS/DASH/WebSocket URLs:

### Option 0 — Same-Machine Loopback Bridge (`openclient-bridge`, Zero TLS Setup)

Run the zero-dependency bridge locally, then enter **`http://127.0.0.1:8787`** (or click **Use Bridge** in **Settings → Connect Jellyfin**):

```bash
npx @openwebclient/middleware --target http://<lan-jellyfin-host>:8096 --port 8787
```

### Options A & B — All-Device HTTPS Tunnel Fronting `openclient-bridge`

Run `openclient-bridge` on `:8787` for CORS/PNA, byte-range video, manifest rewriting, and `/socket` WebSockets, then wrap `:8787` in free TLS:

```bash
# Option A: Public quick HTTPS tunnel (works on any browser, phone, or Smart TV)
brew install cloudflared
cloudflared tunnel --url http://localhost:8787

# Option B: Private-only HTTPS (accessible solely to your own Tailscale devices)
tailscale serve --bg 8787
```

Then open your hosted client with `?backend=jellyfin-live&server=https://<your-https-url>` (append `&ui=tv` for 10-foot Smart TV mode).

---

## Path 2 — Convert Your Local Jellyfin Server to Completely Hosted

### Step 1: Back Up Your Local Jellyfin Config, DBs & Watch History

Stop your local Jellyfin instance first so SQLite WAL files (`jellyfin.db`, `library.db`) flush cleanly without corruption:

| Local Platform | Default Jellyfin Data / Config Directory |
| :--- | :--- |
| **macOS (App)** | `~/.local/share/jellyfin` & `~/.config/jellyfin` |
| **Docker** | Your mounted `/config` volume (e.g., `./jellyfin-config`) |
| **Linux (systemd)** | `/var/lib/jellyfin` & `/etc/jellyfin` |

Create a clean, portable archive of your users, watch history, playlists, plugins, and metadata:

```bash
# 1. Stop local Jellyfin cleanly (macOS app / systemd / docker stop jellyfin)
# 2. Archive config + SQLite databases (excluding ephemeral transcode cache)
tar --exclude='transcodes' --exclude='cache' -czf jellyfin-state-backup.tar.gz \
  -C /path/to/local/jellyfin/config .
```

### Step 2: Provision Your Cloud Host (AWS Private VPC Origin or `$0` Oracle ARM VM)

- **Option 2A — All-in-AWS (`UnifiedMediaPlatformStack` + `JellyfinHostStack`):**
  ```bash
  brew install awscli && aws configure
  npx aws-cdk bootstrap
  npx aws-cdk deploy --all -c mode=unified -c stage=dev
  ```
  Provisions a private isolated-subnet ARM64 EC2 (`t4g.small`), encrypted `gp3` EBS volume, CloudFront VPC Origin (zero NAT Gateway, zero ALB, zero public IPv4), and nightly auto-stop scheduler. Connect privately via AWS EC2 Instance Connect Endpoint (`aws ec2-instance-connect ssh`).
- **Option 2B — `$0/mo` Oracle Cloud Always-Free ARM VM (`Ubuntu 24.04`):**
  ```bash
  # Install Docker + Caddy (automatic Let's Encrypt HTTPS reverse proxy)
  curl -fsSL https://get.docker.com | sh
  sudo apt-get update && sudo apt-get install -y caddy
  ```

### Step 3: Transfer Config, Watch History & Media Library

```bash
# Transfer Jellyfin SQLite DBs & watch history (preserving permissions)
scp jellyfin-state-backup.tar.gz ubuntu@<cloud-host>:~/
ssh ubuntu@<cloud-host> "mkdir -p ~/jellyfin/config ~/jellyfin/cache ~/jellyfin/media && tar -xzf ~/jellyfin-state-backup.tar.gz -C ~/jellyfin/config"

# Resumable, bandwidth-controlled sync of your media library
rsync -avh --progress --partial /path/to/local/media/ ubuntu@<cloud-host>:~/jellyfin/media/
```

*(For AWS private EC2 without a public IP, stage via your encrypted S3 bootstrap bucket: `aws s3 sync /path/to/local/media s3://<bootstrap-bucket>/media` and pull inside EC2 over the free S3 Gateway Endpoint.)*

### Step 4: Configure Base URL, Reverse Proxy & Hardware Transcoding

Run Jellyfin in Docker with your migrated `/config` and `/media` mounts:

```bash
docker run -d --name jellyfin --restart unless-stopped \
  -p 127.0.0.1:8096:8096 \
  -v ~/jellyfin/config:/config \
  -v ~/jellyfin/cache:/cache \
  -v ~/jellyfin/media:/media:ro \
  jellyfin/jellyfin:latest
```

- **If mounting under `/jellyfin` behind CloudFront (`UnifiedMediaPlatformStack`):** Set **Dashboard → Networking → Base URL** to `/jellyfin` so WebSocket (`/jellyfin/socket`) and Trickplay/subtitle URLs stay single-origin with zero CORS issues.
- **If using Caddy HTTPS on a standalone VM:** Add `/etc/caddy/Caddyfile`:
  ```caddyfile
  media.yourdomain.com {
    reverse_proxy 127.0.0.1:8096
  }
  ```
- **Verify media paths:** In **Dashboard → Libraries**, update any old local folder paths (e.g., `/Users/.../Media`) to `/media/...` and trigger a library scan — your SQLite `UserData` watch history stays linked automatically via provider IDs (TMDB/TVDB/AniDB).

### Step 5: Point Your Hosted Client at the Live Server & Verify

1. **Build & deploy your hosted client** pointing directly at the migrated server:
   ```bash
   # Single-origin CloudFront (UnifiedMediaPlatformStack):
   npm run build:jellyfin-dropin -- --server /jellyfin

   # Or standalone CloudFront / GitHub Pages pointing at your hosted HTTPS URL:
   npm run build:jellyfin-dropin -- --server https://media.yourdomain.com
   npx build-once-spa deploy --mode root --dist dist --bucket <S3_BUCKET> --distribution-id <CF_DIST_ID>
   ```
2. **Run the dual-mode live wire verification suite against your hosted Jellyfin server:**
   ```bash
   JELLYFIN_LIVE_URL="https://media.yourdomain.com" npm run test:jellyfin-live
   ```
3. **Verify in browser:** Sign in with your migrated account, confirm Continue Watching / Watch History carried over, open a video, and verify `<sbc-qos-hud>` reports `DirectPlay` (or exact `TranscodeReasons`) plus `Skip Intro` (`MediaSegments`) and `JASSUB` ASS subtitles.
