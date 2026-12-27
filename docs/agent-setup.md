<div align="center">

# Agent Setup — `best-media-software-system-ever` (`public-oss`)

**One-shot AI setup for the multi-target OTT & Jellyfin composer (`Web`, `Mobile`, `Tizen .wgt`, `webOS .ipk`, `SSR`, `Jellyfin drop-in`).**

[![Zero Frameworks](https://img.shields.io/badge/Frameworks-Zero%20React%2FVue-22c55e.svg)](#2-composer-invariants)
[![MCP Floor](https://img.shields.io/badge/MCP%20Budget-%3C%3D600%20Tokens-0ea5e9.svg)](#1-one-block-stdio-mcp-wiring)

**Jump to:** &nbsp; [**← Docs Hub**](./README.md) &nbsp;·&nbsp; [**🤖 AI Operator Playbook →**](./how-to/ai-assisted-development.md) &nbsp;·&nbsp; [**🔐 Zero-Trust Contract →**](./reference/zero-trust-session-contract.md)

</div>

## 1. One-Block Stdio MCP Wiring
```json
{
  "mcpServers": {
    "build-once-gov": {
      "command": "npx",
      "args": ["--yes", "@build-once-spa/governance", "mcp", "--task-class", "ui-surface"]
    }
  }
}
```

## 2. Composer Invariants
- **Shared-First Rule:** Reusable UI primitives belong in `@openwebclient/*`, not duplicated inside this composer.
- **Multi-Target Verification:** Run `npm run typecheck && npm run lint && npm run build && npm run build:legacy && npm run build:all-targets && npm run test:coverage:gate`.
- **Zero React/Vue & Canonical Origin:** Keep provider-neutral naming (`edgeSignedCookies`) and canonical origin [https://openwebclient-media.web.app/](https://openwebclient-media.web.app/).
- **Zone 1 Gate:** Never push to `main` or merge PRs without explicit human approval.

End of setup file.
