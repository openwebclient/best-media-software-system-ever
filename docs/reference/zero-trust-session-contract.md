<div align="center">

# Live Zero-Trust Auth, RFC 8628 Smart TV QR Activation & `BEX-*` Stream Leases

**Server-authoritative OAuth 2.1 session lifecycle, single-flight `401` refresh rotation, replay-revocation defense, and `BEX-*` playback entitlement gates wired directly to `OpenClientSecurityPlane`.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](../../LICENSE)
[![Standards: RFC 8628 · OAuth 2.1 · OpenAPI 3.1](https://img.shields.io/badge/Standards-RFC%208628%20%7C%20OAuth%202.1%20%7C%20OpenAPI%203.1-0ea5e9.svg)](#before-vs-after-zero-trust-ott-impact)

**Jump to:** [**Problems Solved & Before/After →**](#before-vs-after-zero-trust-ott-impact) · [**Architecture Flow →**](#live-zero-trust-protocol-flow) · [**Controller Data Contract →**](#1-createzerotrustsessioncontroller-data-contract) · [**`mapBexUiGate` Data Contract →**](#2-mapbexuigate-server-entitlement-gate-contract) · [**Dual-Mode Live Wire Verification →**](#3-dual-mode-live-wire-verification)

</div>

> **Plain-Language Key Terms:** **RFC 8628 Device Flow** = signing into a Smart TV by scanning a QR code or entering a short user code on a phone instead of typing a password with a TV remote · **Single-Flight `401` Refresh** = coalescing simultaneous expired-token retries into one `/v1/tokens/refresh` network call so parallel API requests do not trigger false replay revocations · **Replay Revocation (`TOKEN_REUSE_REVOKED`)** = immediately revoking an entire token family and signing out when a previously rotated refresh token is presented again · **`BEX-*` Entitlement Gate** = server-signed business-rule responses (`403`/`429`) that drive UI gates (stream cap, paywall, maturity PIN, geo-block) with zero client-side bypass.

---

## Before-vs-After Zero-Trust OTT Impact

Ad-hoc client auth implementations on Smart TVs and browsers routinely fail under parallel API traffic, transient CDN/gateway blips, or shared-account abuse.

*Baseline assumptions: 1 commercial OTT streaming app serving web + Smart TV targets; 12 releases/yr; blended engineering rate $120/hr; 2–3 token-race / accidental-logout incidents per quarter before single-flight refresh.*

| Auth & Entitlement Failure Mode | Before (Naive Client Auth & Local Checks) | After (`zeroTrustSessionController.ts` + `bexGateMapper.ts`) | Quantified Engineering & Reliability Impact |
| :--- | :--- | :--- | :--- |
| **Smart TV Password Entry Friction** | Users type complex emails/passwords on D-pad on-screen keyboards, driving high TV sign-in abandonment. | `startDeviceActivation()` + `pollActivationToken()` implements RFC 8628 QR activation (`verificationUriComplete`, `428` pending, `403` denied, `400` expired). | Eliminates TV password entry and cuts TV activation integration duplication (**~16–24 eng-hrs/yr**, **$1.9k–$2.9k/yr** saved across 7 targets). |
| **Parallel `401` Refresh Race Conditions** | 3 concurrent expired requests send 3 parallel refresh calls; requests #2 and #3 reuse a rotated token and trigger accidental family revocation. | Single-flight `refreshSession()` shares one in-flight `POST /v1/tokens/refresh` Promise across all concurrent callers. | Reduces duplicate refresh calls under burst `401` traffic by **67–90%** (`1` wire call vs. `N` concurrent callers) and eliminates false self-revocation incidents (**~20–32 eng-hrs/yr**, **$2.4k–$3.8k/yr**). |
| **Transient `503` / `429` Outage Sign-Outs** | Any non-`200` refresh response wipes local tokens, logging out active viewers during brief upstream blips. | Explicitly separates terminal `401 TOKEN_REUSE_REVOKED` (immediate forced logout + `auth:replay-revoked`) from transient `408`/`429`/`5xx`/network errors (active session preserved). | Prevents mass viewer sign-out storms during brief gateway blips (**0** accidental logouts on `503`/`429` bursts). |
| **Client-Side Entitlement Bypass** | Checking `isPremium`, maturity rating, or stream count in browser state lets modified clients bypass licensing caps. | `authorizePlayback()` delegates all checks to `POST /v1/playback/authorize` and maps server `BEX-*` envelopes through `mapBexUiGate()` into structured UI gates. | **0** client-side entitlement bypasses; deterministic `429`/`403` UX across all 4 SVOD business gates. |

> **Where *not* to use this controller:** Purely self-hosted single-server Jellyfin deployments that rely solely on Jellyfin's native `/Users/AuthenticateByName` + Quick Connect flow should use `createJellyfinBackendAdapter` rather than wiring `OpenClientSecurityPlane`.

---

## Live Zero-Trust Protocol Flow

```mermaid
sequenceDiagram
    participant TV as Smart TV / Browser (ZeroTrustSessionController)
    participant SP as OpenClientSecurityPlane (AWS Lambda + DynamoDB + KMS)
    participant Phone as Second-Screen Phone

    TV->>SP: POST /v1/device-auth/start (deviceId, clientClass)
    SP-->>TV: 201 { deviceCode, userCode, verificationUriComplete }
    Phone->>SP: POST /v1/device-auth/approve (userCode, userId, entitlements)
    SP-->>Phone: 200 Approved
    TV->>SP: POST /v1/device-auth/token (deviceCode)
    SP-->>TV: 200 { accessToken, refreshToken, familyId, generation: 1 }

    Note over TV,SP: Concurrent 401 calls share 1 single-flight refresh
    TV->>SP: POST /v1/tokens/refresh (familyId, refreshToken)
    alt 200 Rotated
        SP-->>TV: 200 { accessToken, refreshToken, generation: 2 }
    else 401 TOKEN_REUSE_REVOKED
        SP-->>TV: 401 { data: { errorCode: "TOKEN_REUSE_REVOKED" } }
        TV->>TV: Clear session + emit auth:replay-revoked
    else 503 / 429 / Network Blip
        SP-->>TV: 503 Service Unavailable
        TV->>TV: Preserve active session + emit auth:refresh-transient-error
    end

    TV->>SP: POST /v1/playback/authorize (Bearer accessToken, mediaId)
    alt 200 Authorized
        SP-->>TV: 200 { leaseId, signedManifestUrl, cloudfrontCookies }
    else 429 / 403 BEX-* Gate
        SP-->>TV: 429/403 { data: { errorCode: "BEX-*" } }
        TV->>TV: mapBexUiGate() -> emit playback:bex-blocked
    end
```

---

## 1. `createZeroTrustSessionController` Data Contract

Exported from `src/bootstrap/zeroTrustSessionController.ts`, `src/bootstrap/index.ts`, and `src/index.ts`.

### Configuration Schema (`ZeroTrustSessionControllerOptions`)

| Field | Type | Default | Merge / Validation Semantics |
| :--- | :--- | :--- | :--- |
| `client` | `SecurityPlaneClient` | `undefined` | Optional pre-constructed DI HTTP client. Highest precedence; bypasses internal `createSecurityPlaneClient()` instantiation. |
| `baseUrl` | `string` | `undefined` | Live AWS or local `OpenClientSecurityPlane` base URL (trailing `/` trimmed). Required unless `client` or `env.SECURITY_PLANE_URL` is supplied. |
| `env` | `Readonly<Record<string, string \| undefined>>` | `undefined` | Injectable environment map read for `SECURITY_PLANE_URL` when `baseUrl` is omitted (avoids hidden `process.env` coupling in browser/SSR builds). |
| `fetchImpl` | `typeof fetch` | `globalThis.fetch` | Optional custom Fetch implementation passed to `createSecurityPlaneClient()`. |
| `deviceId` | `string` | `'openclient-tv'` | Default hardware/device identifier sent to `POST /v1/device-auth/start`. |
| `clientClass` | `string` | `'smart-tv'` | Default client target class (`'smart-tv'`, `'desktop-web'`, `'mobile-web'`, `'console'`). |
| `initialSession` | `ZeroTrustSession \| null` | `null` | Optional hydrated session snapshot (copied defensively; never mutated in place). |
| `onEvent` | `(event: ZeroTrustSessionEvent) => void` | `undefined` | Structured lifecycle hook receiving auth & `BEX-*` events. |

### Resolution Precedence Order

1. `options.client` (injected `SecurityPlaneClient`)
2. `options.baseUrl` (explicit runtime config / URL override)
3. `options.env?.SECURITY_PLANE_URL` (environment injection)
4. Missing all three -> throws synchronous `TypeError` (fail-fast guard).

### Controller Methods & Lifecycle Events

| Method | Wire Endpoint | Return Contract / Error Behavior |
| :--- | :--- | :--- |
| `startDeviceActivation(deviceId?, clientClass?)` | `POST /v1/device-auth/start` | Resolves `DeviceActivationChallenge` (`deviceCode`, `userCode`, `verificationUri`, `verificationUriComplete`, `intervalSec`, `expiresAtEpochSec`). Throws `Error` on HTTP `>= 400` or missing codes. |
| `approveDeviceCode(request)` | `POST /v1/device-auth/approve` | Approves or denies a `userCode` with server entitlements (`isPremium`, `maxConcurrentStreams`, `maxMaturityRating`, `countryCode`). |
| `pollActivationToken(deviceCode)` | `POST /v1/device-auth/token` | Returns `{ status: 'approved', session }` on `200`, `{ status: 'pending' }` on `428` / `AUTHORIZATION_PENDING`, `{ status: 'denied', message }` on `403`, or `{ status: 'expired', message }` on `400`. |
| `refreshSession()` | `POST /v1/tokens/refresh` | Single-flight deduplicated. Returns `RefreshSessionResult` (`outcome`: `'refreshed' \| 'replay-revoked' \| 'signed-out' \| 'transient-error'`). |
| `authorizePlayback(request)` | `POST /v1/playback/authorize` | Fails closed (`401`) if signed out; retries once via single-flight `refreshSession()` on HTTP `401`; returns signed grant (`leaseId`, `signedManifestUrl`, `playbackToken`, `drmLicenseToken`, `cloudfrontCookies`) on `200` or `gate: BexUiGateState` on `BEX-*`. |
| `heartbeatLease(userId, leaseId)` | `POST /v1/playback/heartbeat` | Extends active DynamoDB TTL stream lease. |
| `releaseLease(userId, leaseId)` | `DELETE /v1/playback/leases/:leaseId?userId=...` | Immediately frees the concurrent stream slot for another device. |
| `getSession()` / `setSession(session)` / `signOut(reason?)` | *(in-memory)* | Reads, restores, or clears active `ZeroTrustSession`; `signOut()` emits `auth:signed-out` (or `auth:replay-revoked` when `reason === 'replay-revoked'`). |

### Single-Flight Refresh Status Classification Matrix

| HTTP Status / Condition | `outcome` | Active Session Action | Emitted Event |
| :--- | :--- | :--- | :--- |
| `200` with valid token pair | `'refreshed'` | Replaces session with rotated `generation + 1` pair | `auth:session-updated` |
| `401` + `data.errorCode === 'TOKEN_REUSE_REVOKED'` | `'replay-revoked'` | Immediately clears session (`null`) | `auth:replay-revoked` |
| Other `4xx` (excluding `408`, `429`) | `'signed-out'` | Clears session (`null`) | `auth:signed-out` |
| `408`, `429`, `5xx`, or thrown network exception (`statusCode: 0`) | `'transient-error'` | **Preserves active session intact** | `auth:refresh-transient-error` |

---

## 2. `mapBexUiGate` Server Entitlement Gate Contract

`mapBexUiGate(envelope: SecurityPlaneEnvelope | null | undefined): BexUiGateState | null` maps authoritative `BEX-*` responses into frozen UI gate states with zero client-side entitlement overrides.

| Server `data.errorCode` (`BEX_ERROR_CODES`) | HTTP Status | `ctaAction` | `ctaLabel` | Additional Structured Fields |
| :--- | :---: | :--- | :--- | :--- |
| `BEX-STREAM-LIMIT-REACHED` | `429` | `'release-other-stream'` | `'Release Stream'` | `activeStreams`, `maxConcurrentStreams` (from `data` or parsed from `(N)` in server `message`) |
| `BEX-PREMIUM-REQUIRED` | `403` | `'upgrade-plan'` | `'Upgrade Plan'` | — |
| `BEX-MATURED-CONTENT` | `403` | `'enter-maturity-pin'` | `'Enter PIN'` | `requiresPin: true`, `pinLength: 4` |
| `BEX-GEO-LOCATION` | `403` | `'dismiss-geo-notice'` | `'Region Info'` | — |
| Any non-BEX response (`200`, `500`, `null`, unknown code) | — | *(returns `null`)* | — | Never fabricates a client-side gate |

---

## 3. Dual-Mode Live Wire Verification

[`tests/integration/securityPlaneIntegration.integration.test.ts`](../../tests/integration/securityPlaneIntegration.integration.test.ts) runs two concurrent simulated sessions (Samsung Tizen TV + Desktop Web browser) over real HTTP against:

1. **Live AWS / Docker stage** when `SECURITY_PLANE_LIVE_URL` is set:
   ```bash
   SECURITY_PLANE_LIVE_URL=https://security.example.com node --test tests/integration/securityPlaneIntegration.integration.test.ts
   ```
2. **External Security Plane wire server** when `SECURITY_PLANE_MODULE_PATH` points to a built local Security Plane module.
3. **Standalone zero-dependency CI wire mock (`tests/helpers/securityPlaneWireMock.ts`)** automatically on clean CI runners (or locally via `FORCE_FALLBACK_SECURITY_MOCK=1`).

---

## Where to Go Next

- **Status:** You have the complete zero-trust auth, RFC 8628 QR activation, single-flight refresh, and `BEX-*` stream lease Data Contracts.
- **Next Logical Steps:** [← Repository Hub (`README.md`)](../../README.md) &nbsp;·&nbsp; [🛡️ TV Device-Lab Hardening →](../reference/device-lab-hardening.md) &nbsp;·&nbsp; [✅ Testing & CI Guide →](../how-to/testing-and-ci.md)
