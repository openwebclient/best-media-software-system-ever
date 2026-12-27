<div align="center">

# Target Device Installation Guide (LG webOS, Samsung Tizen, Consoles & Mobile)

**Verified step-by-step build, signing, and sideloading instructions to install OpenClient Media onto real retail LG webOS TVs (`.ipk`), Samsung Tizen TVs (`.wgt`), Hisense VIDAA, Xbox, PlayStation, and Mobile PWAs**

[![LG webOS: @webos-tools/cli](https://img.shields.io/badge/LG%20webOS-ares--cli%20(.ipk)-A50034.svg)](#1-lg-webos-tv-ipk-sideloading)
[![Samsung Tizen: sdb + tizen](https://img.shields.io/badge/Samsung%20Tizen-sdb%20%2B%20tizen%20(.wgt)-1428A0.svg)](#2-samsung-tizen-tv-wgt-sideloading)
[![Consoles & VIDAA](https://img.shields.io/badge/VIDAA%20%7C%20Xbox%20%7C%20PlayStation-Hosted%20HTTPS-6366f1.svg)](#3-hisense-vidaa-xbox--playstation)
[![Mobile & Desktop PWA](https://img.shields.io/badge/Desktop%20%26%20Mobile-HTTPS%20%2F%20PWA-0ea5e9.svg)](#4-desktop--mobile-web-pwa-install)

**Jump to:** &nbsp; [**← Repo Home**](../../README.md) &nbsp;·&nbsp; [**🔨 Step 0: Build Packages →**](#step-0-build-the-packaged-tv-bundles) &nbsp;·&nbsp; [**📺 LG webOS →**](#1-lg-webos-tv-ipk-sideloading) &nbsp;·&nbsp; [**📺 Samsung Tizen →**](#2-samsung-tizen-tv-wgt-sideloading) &nbsp;·&nbsp; [**🎮 Consoles & VIDAA →**](#3-hisense-vidaa-xbox--playstation) &nbsp;·&nbsp; [**📱 Mobile PWA →**](#4-desktop--mobile-web-pwa-install) &nbsp;·&nbsp; [**🧪 Troubleshooting →**](#5-common-tv-sideloading-pitfalls)

</div>

> [!NOTE]
> **Plain-Language Key Terms:** **Sideloading** = installing an app package (`.ipk` on LG TVs, `.wgt` on Samsung TVs) directly from your computer onto your TV over your home Wi-Fi/Ethernet network using Developer Mode, without going through a public app store · **DUID** = Device Unique Identifier (a Samsung TV hardware ID bound into your personal signing certificate) · **Build-Once Promotion** = compiling one application bundle and deploying it both hosted over HTTPS (`desktop-web`, `mobile-web`, consoles) and packaged offline over `file://` (`tizen`, `webos`).

---

## Step 0: Build the Packaged TV Bundles

Run `npm run package:tv` from the repository root. Pass `--server` to point the TV build directly at your own Jellyfin server (use your server's LAN IP or HTTPS domain — never `localhost`):

```bash
npm install
npm run package:tv -- --server http://192.168.1.100:8096
```

*(Omit `--server` to build an offline-ready in-memory demo package.)*

This emits two complete, icon-bearing OEM staging directories:
- `dist/tv-packages/staging/webos/` — includes `appinfo.json` (`id: "org.openclient.media.webos"`), `icon.png` (80×80), `largeIcon.png` (130×130), `index.html`, hashed JS, `openclient-config.js`, and `vendor/shaka-player/`
- `dist/tv-packages/staging/tizen/` — includes `config.xml` (`packageId: "org.openclient.media.tizen"`), `icon.png` (117×117), `index.html`, hashed JS, `openclient-config.js`, and `vendor/shaka-player/`

---

## 1. LG webOS TV (`.ipk` Sideloading)

Verified against LG's official [webOS TV CLI documentation](https://webostv.developer.lge.com/develop/tools/cli-installation).

### Step 1A — Install the Official LG webOS CLI

```bash
npm install -g @webos-tools/cli
ares -V
```

*(Note: `@webos-tools/cli` replaces the legacy `@webosose/ares-cli` package.)*

### Step 1B — Enable Developer Mode on Your LG TV

1. Create a free developer account at the [LG webOS TV Developer Portal](https://webostv.developer.lge.com/).
2. On your LG TV, open **LG Content Store** (or **Apps**), search for **Developer Mode**, and install it.
3. Launch the **Developer Mode** app on the TV and sign in with your LG Developer credentials.
4. Toggle **Dev Mode Status** to **ON**. The TV will automatically reboot.
5. After reboot, reopen the **Developer Mode** app and toggle **Key Server** to **ON**.
6. Write down the TV's **IP Address** (e.g., `192.168.1.42`) and the 6-character **Passphrase** displayed on screen.

### Step 1C — Pair Your Laptop with the LG TV

Make sure your laptop and LG TV are on the same local network, then run:

```bash
ares-setup-device
```

Enter the prompted fields:
- Action: `add`
- Device name: `lg-tv`
- Device IP address: `<TV_IP>` (e.g., `192.168.1.42`)
- Device port: `9922`
- SSH user: `prisoner`
- Authentication: `key` (press Enter to configure key auth)
- Set as default device: `yes`

Fetch the TV's SSH private key using the Passphrase shown in the Developer Mode app:

```bash
ares-novacom --device lg-tv --getkey
```

Confirm the connection succeeds:

```bash
ares-device-info --device lg-tv
```

### Step 1D — Package, Install, Launch & Inspect

```bash
# 1. Build the official webOS .ipk archive
ares-package dist/tv-packages/staging/webos -o dist/tv-packages

# 2. Sideload onto your LG TV
ares-install --device lg-tv dist/tv-packages/org.openclient.media.webos_0.1.0_all.ipk

# 3. Launch immediately on the TV screen
ares-launch --device lg-tv org.openclient.media.webos

# 4. (Optional) Attach remote Chromium DevTools to the live TV WebView
ares-inspect --device lg-tv org.openclient.media.webos
```

> [!IMPORTANT]
> **Session Timer Renewal:** LG Developer Mode automatically disables itself and wipes sideloaded apps when its countdown timer reaches `00:00:00` (usually 999 hours). Open the **Developer Mode** app on the TV occasionally and press **Extend**.

---

## 2. Samsung Tizen TV (`.wgt` Sideloading)

Verified against Samsung's official [Smart TV Device Deployment documentation](https://developer.samsung.com/smarttv/develop/getting-started/using-sdk/tv-device.html).

### Step 2A — Install Tizen Studio + Samsung Certificate Extension

1. Download **Tizen Studio** (or Tizen Studio CLI) from [Tizen Studio Downloads](https://developer.tizen.org/development/tizen-studio/download).
2. Open **Tizen Studio Package Manager** → **Main SDK** and install **TV Extensions**.
3. Open the **Extension SDK** tab and install **Samsung Certificate Extension** (retail Samsung TVs reject unsigned or generic Tizen certificates).
4. Ensure `sdb` and `tizen` are on your `PATH` (typically `~/tizen-studio/tools` and `~/tizen-studio/tools/ide/bin`).

### Step 2B — Enable Developer Mode on Your Samsung TV

1. Press the Home button on your Samsung remote and navigate to **Smart Hub** → **Apps**.
2. On the Apps screen, press **`12345`** on the remote keypad (or on-screen number pad).
3. In the **Developer mode** modal, toggle **Developer mode** to **On**.
4. Enter your laptop's local **Host PC IP** address and click **OK**.
5. **Cold-reboot the TV** (hold the Power button on the remote until the TV restarts, or unplug power for 10 seconds).
6. Reopen **Apps** and verify **Develop Mode** is shown in red at the top of the screen.

### Step 2C — Connect with `sdb` & Sign a Samsung Certificate Profile

1. Connect to your TV from your terminal:

```bash
sdb connect <TV_IP>
sdb devices
```

Verify the output shows `<TV_IP>:26101   device   <TV_DEVICE_NAME>`.

2. In **Tizen Studio**, open **Tools** → **Certificate Manager** → **+** → **Samsung** → **TV**:
   - Sign in to your Samsung Account to create an **Author Certificate**.
   - Create a **Distributor Certificate** (`Public` privilege); your connected TV's **DUID** populates automatically.
   - Save the profile as `openclient-tv`.
3. In **Tizen Studio Device Manager**, right-click your connected Samsung TV and click **Permit to install applications**.

### Step 2D — Package, Sign, Install & Launch

```bash
# 1. Build and sign the retail-accepted .wgt archive
tizen package -t wgt -s openclient-tv -o dist/tv-packages -- dist/tv-packages/staging/tizen

# 2. Install onto the connected Samsung TV
tizen install -n dist/tv-packages/org.openclient.media.tizen.wgt -t <TV_DEVICE_NAME>

# 3. Launch directly on the Samsung TV
tizen run -p org.openclient.media.tizen.app -t <TV_DEVICE_NAME>
```

The app now lives permanently under **Apps → My Apps** with 10-foot LRUD D-pad navigation, collapsed icon rail, `32px` overscan safe-area inset, and `F2` / `Shift+D` DevTools.

---

## 3. Hisense VIDAA, Xbox & PlayStation

Compose all 7 platform targets at once:

```bash
npm run build:all-targets
```

- **Hisense VIDAA (`dist/targets/vidaa/`):** Host the composed static directory over HTTPS (S3 + CloudFront or LAN HTTPS) and register its URL in the VIDAA Developer Portal / USB test launcher.
- **Xbox Series X|S / One (`dist/targets/xbox/`):** Switch the console into **Xbox Dev Mode**, wrap your hosted HTTPS release URL in a minimal UWP WebView2 host (`package.appxmanifest`), and sideload via the Xbox Device Portal (port `11443` over HTTPS). Controller sticks, D-pad, and A/B buttons map directly to `SpatialDomNavigator`.
- **PlayStation 4 / 5 (`dist/targets/playstation/`):** Point your Sony SIE WebMAF/partner web shell at the hosted HTTPS release URL; the `playstation` profile applies `48px` overscan safe-area insets and DualSense/DualShock button bindings automatically.

---

## 4. Desktop & Mobile Web (PWA Install)

OpenClient Media ships with an offline-capable service worker (`sw.js`) and responsive mobile drawer navigation:

- **Desktop Chrome / Edge / Brave:** Visit the hosted HTTPS URL → click the **Install** icon in the address bar.
- **iOS Safari:** Visit the hosted HTTPS URL → tap **Share** → **Add to Home Screen**.
- **Android Chrome:** Visit the hosted HTTPS URL → tap **⋮** → **Install app** / **Add to Home screen**.

---

## 5. Common TV Sideloading Pitfalls

- **TV cannot reach local Jellyfin (`Connection refused`):** Never pass `--server` pointing at `localhost` — on a TV, `localhost` resolves to the TV itself. Always pass your host machine's LAN IP (port `8096`) or public HTTPS domain, and allow remote connections in Jellyfin Dashboard → Networking.
- **Samsung `tizen install` fails with `CERT_NOT_MATCHED` or error `-12`:** Confirm you selected **Samsung** (not generic Tizen) in Certificate Manager, your TV's exact **DUID** is registered, and you clicked **Permit to install applications** in Device Manager.
- **LG `ares-install` reports `ECONNREFUSED` on port `9922`:** Reopen the **Developer Mode** app on the LG TV and confirm both **Dev Mode Status** and **Key Server** are **ON** (and that your laptop is on the same Wi-Fi/VLAN as the TV).

---

### Where to Go Next

You now have verified installation instructions for every supported Smart TV, console, desktop, and mobile target.

- **← Previous:** [Best Media Software System Ever Home](../../README.md)
- **Next →** [Hosted Jellyfin Migration Guide](../how-to/jellyfin-local-to-hosted-migration.md)
- **Visual Walkthrough:** [`DEMO.md`](../../DEMO.md)
