<div align="center">

# Security Policy

**`best-media-software-system-ever` — Supported versions, vulnerability reporting & hosting security boundaries**

[![Back to README](https://img.shields.io/badge/Docs-README-0ea5e9.svg)](./README.md)
[![Contributing](https://img.shields.io/badge/Docs-Contributing-6366f1.svg)](./CONTRIBUTING.md)

[<kbd>&nbsp;README&nbsp;</kbd>](./README.md) [<kbd>&nbsp;Codebase Tour&nbsp;</kbd>](./CODEBASE_TOUR.md) [<kbd>&nbsp;Demo&nbsp;</kbd>](./DEMO.md) [<kbd>&nbsp;Architecture&nbsp;</kbd>](./docs/explanation/architecture.md) [<kbd>&nbsp;Contributing&nbsp;</kbd>](./CONTRIBUTING.md) [<kbd>&nbsp;Security&nbsp;</kbd>](./SECURITY.md) [<kbd>&nbsp;Code of Conduct&nbsp;</kbd>](./CODE_OF_CONDUCT.md)

</div>

> [!CAUTION]
> Please do **not** disclose security vulnerabilities in public GitHub issues. Use private vulnerability reporting or contact maintainers directly.

## Supported Versions

Security updates are maintained on the active `main` branch and latest minor release:

| Version | Supported |
| :--- | :--- |
| `0.1.x` / `main` | Yes |
| `< 0.1.0` | No |

---

## Reporting a Vulnerability

**Do not open public GitHub issues for suspected security vulnerabilities.**

Report vulnerabilities privately via GitHub Security Advisories (Repository **Security -> Advisories -> Report a vulnerability**) or direct maintainer contact.

### Required Report Details
1. **Affected area:** Exact file or deployment boundary (e.g., `src/views/bindViewEvents.ts`, `src/release/composeRelease.ts`, `infra/createMediaHostingStack.mjs`, or `targets/*.json`).
2. **Impact assessment:** Concrete exploit scenario (e.g., XSS via route/query parameter injection, preview access-control bypass, credential leakage, or CSP/OAC misconfiguration).
3. **Human-validated Proof of Concept (PoC):** Minimal, reproducible steps or automated test case. Unverified scanner dumps or LLM-generated reports without a working PoC will be closed without triage.
4. **Environment details:** Node.js version, target (`desktop-web`, `tizen`, `webos`, etc.), and backend mode (`jellyfin`, `ott`, or `jellyfin-live`).

---

## Security Boundaries & Hosting Hardening

- **Private S3 + CloudFront OAC:** Production and preview infrastructure (`infra/createMediaHostingStack.mjs`) delegates to `@build-once-spa/cdk-spa-preview`, serving private S3 buckets exclusively through CloudFront Origin Access Control with preview access gating.
- **No Secrets in Composed Artifacts:** Target manifests (`targets/*.json`), OEM packaging descriptors (`config.xml`, `appinfo.json`), and `version.json` contain only public metadata—never API keys or user credentials.
- **Clean Event & Session Teardown:** `app.stop()` destroys all 6 EventBus plugins (releasing concurrent-stream leases and flushing QoE beacons) and unbinds DOM listeners symmetrically.
