<div align="center">

# Codebase Tour — `best-media-software-system-ever`

**10-minute guided map across staged bootstrap, DI backend hydration (Jellyfin & OTT), zero-trust `BEX-*` leases, live channel/player wiring, and multi-target packaging.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Live App](https://img.shields.io/badge/Live-Media%20App%20↗-22c55e.svg)](https://openwebclient-media.web.app/)

**Jump to:** &nbsp; [**← Root README**](./README.md) &nbsp;·&nbsp; [**📚 Docs Hub →**](./docs/README.md) &nbsp;·&nbsp; [**🏛️ Architecture →**](./docs/explanation/architecture.md) &nbsp;·&nbsp; [**🤖 AI Playbook →**](./docs/how-to/ai-assisted-development.md) &nbsp;·&nbsp; [**🎬 Demo →**](./DEMO.md)

</div>

---

## Read These 6 Load-Bearing Source Areas in Order

| Step | Area | Path | What to Look For |
| :-: | :--- | :--- | :--- |
| **1** | App Bootstrap | [`src/bootstrap/`](./src/bootstrap/) | Staged init pipeline, `bexGateMapper.ts`, `zeroTrustTypes.ts`, DI backend selection |
| **2** | Live Streaming | [`src/live/`](./src/live/) | `liveChannelController.ts`, broadcast chat & live player orchestration |
| **3** | Views & Routing | [`src/views/`](./src/views/) | PushState multi-page views consuming `@openwebclient/*` Custom Elements |
| **4** | Target Packagers | [`targets/`](./targets/) | Web, Mobile, Samsung Tizen `.wgt`, LG webOS `.ipk`, SSR, and Jellyfin drop-in ZIP |
| **5** | Build & Verify Scripts | [`scripts/`](./scripts/) | Multi-target assembly, `version.json` stamping, and drop-in verification |
| **6** | Behavioral Tests | [`tests/`](./tests/) | Unit, zero-trust wire protocol, and headless Chromium E2E suites |

---

## Where Do I Edit?

- **Update zero-trust `BEX-*` gate mapping or session refresh:** Edit `src/bootstrap/` and verify against [`docs/reference/zero-trust-session-contract.md`](./docs/reference/zero-trust-session-contract.md).
- **Add or refine a reusable UI component:** Author it upstream in `openwebclient` first, then wire it into `src/views/` here.

---

## Where to Go Next

- **Status:** You have the composer file map and dependency spine.
- **Next Logical Steps:** [**🏛️ Composer Architecture →**](./docs/explanation/architecture.md) &nbsp;·&nbsp; [**🤖 AI Playbook →**](./docs/how-to/ai-assisted-development.md) &nbsp;·&nbsp; [**📚 Docs Hub →**](./docs/README.md)
