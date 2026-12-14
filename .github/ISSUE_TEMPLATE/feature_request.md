---
name: Feature Request
about: Propose a new target profile, route workflow, or release packaging capability
title: "[Feature]: "
labels: enhancement
---

## Problem Statement
What concrete limitation, platform gap, or operational cost does this proposal solve?

## Proposed Solution
Describe the desired route, view wiring, target profile (`targets/*.json`), or release composition behavior.

## Scope Check
- [ ] Does this belong in `best-media-software-system-ever` (composition/wiring/target packaging) rather than `shared-browser-client-components` (reusable components/media/adapters) or `build-once-spa-platform` (base-path/CDK/deploy CLI)?
- [ ] Framework-agnostic (zero React, zero Vue)
- [ ] Strictly typed TypeScript (zero `any`, zero `@ts-*`)
- [ ] Works across both Jellyfin DI and Streaming OTT DI backends
- [ ] Respects RFC-001 modularity (`<= 150 LOC`, selector-only reads, symmetric `unbind()` cleanup)
