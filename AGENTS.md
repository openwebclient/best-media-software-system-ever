<div align="center">

# AGENTS.md — OpenClient Media Composer

**AI agent operating contract for the multi-target, zero-framework OTT media application composer (Web, PWA, Tizen, webOS, VIDAA, PlayStation, Xbox, Jellyfin drop-in).**

**Jump to:** &nbsp; [**🏠 README →**](./README.md) &nbsp;·&nbsp; [**🗺️ Codebase Tour →**](./CODEBASE_TOUR.md) &nbsp;·&nbsp; [**🎬 Demo →**](./DEMO.md) &nbsp;·&nbsp; [**🏗️ Architecture →**](./docs/explanation/architecture.md)

</div>

---

## Governing Standards & Mechanical Invariants

Follow **RFC-001 v2.5**, **RFC-002 v1.5**, and **RFC-003 v1.5** across every edit:

- **Thin View Composition & Zero Platform Leaks (`MUST`):** Keep views declarative — zero raw `fetch()`, zero `eval()`/`new Function()`, zero `navigator.userAgent` or OEM globals outside `platform/`, zero React/Vue imports, and zero direct `store.getState().*` reads outside selectors.
- **Build-Once & Multi-Target Determinism (`MUST` / `SHOULD`):** Never bake environment URLs or subpath prefixes at compile time; resolve base paths at runtime via `@build-once-spa/runtime-base-path`, route intra-app transitions via SPA/hash navigation, bundle neutral ad-blocker-safe asset names, and keep `.nvmrc` aligned with `package.json` `"engines"`.
- **Strict TypeScript, Defensive Boundaries & Testing (`MUST`):** Zero `: any` or `@ts-*` suppressions; zero silent empty `catch {}` blocks; handle empty user collections (`[]` / `undefined`) gracefully without blocking mount; `<= 150 LOC` soft / `<= 250 LOC` hard ceiling; RFC-001 §7.5 contract JSDoc & semantic paragraphing; behavioral `describe -> it('should ... when ...')` specs with zero `autoUpdate: true` coverage drift and zero mega-snapshot bloat.
- **Cold-Start UX & Verified Onboarding Walkthroughs (`MUST` / `SHOULD`):** Never fabricate or over-compress manual UI setup steps (AWS Console, Jellyfin server wizard, npmjs tokens) — verify current official docs and walk through every screen/field/success cue explicitly; close docs with **Where to Go Next** footers.
- **Quantitative Comparative Analysis — Adoption & Pedagogical (`SHOULD` — RFC-001 Section 10.7):** Pair Before-vs-After comparative analysis (including explicit trade-offs / where *not* to adopt) with assumption-stated dollar (`$/mo`, `$/yr`), engineering-time (`eng-hrs/yr`), and concrete operational/pedagogical metrics (e.g., RAM ceiling, CLS `0.00`, frame latency) in adoption docs and demos.
- **AI Governance & Zero-Stub/Zero-Fabrication Discipline (`MUST` — [RFC-004](https://github.com/bbcawodu/engineering-rfcs/blob/main/rfcs/rfc-004/README.md)):** Never claim build/test/deploy checks pass without running them *after* the final edit; zero unimplemented `TODO: implement` / `Not implemented` stubs in production code; zero fabricated URLs, benchmarks, or UI labels; keep blocking CI gates strictly deterministic (`FM-2`) and irreversible actions human-gated.

## Required Verification Before Completing Changes

```bash
npm run typecheck && npm run lint && npm run build && npm run build:legacy && npm test && npm run coverage:gate && npm run quality:check && npm run build:all-targets
```
