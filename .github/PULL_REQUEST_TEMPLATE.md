## PR Checklist

> **Architecture / Release Gate:** Target manifest changes, staged bootstrap changes, or hosting construct changes must be verified against both the local edge simulator and target release packs.

- [ ] **Overview Added**
- [ ] **Issue / Ticket Linked**
- [ ] **Description Write-up Completed** (decisions, investigations, rejected approaches, and release impact)
- [ ] **Testing Instructions Added** (reproducible against the deployed ephemeral preview URL, not just `localhost`)
- [ ] **Unit, Release-Composition & Live Edge Integration Tests Added / Updated**
- [ ] **Zero React / Zero Vue & Zero Build-Once Re-Implementation Invariants Preserved**

## Linked Issue / Ticket

- Closes #

## Overview

<!-- One-line summary of what this PR changes. -->

## Description

<!-- What changed, why, investigations performed, approaches rejected, and release/runtime impact. -->

## Reviewer Roles

- **Major Reviewer (Domain Expert):** `@handle` — Verify happy & sad testing instructions on the deployed preview + deep architecture review.
- **Minor Reviewer:** `@handle` — Code review (clarity, naming, target manifests, docs).

## Testing Instructions

**Deployed Ephemeral Preview URL:** `https://<preview-domain>/previews/pr-<number>/`

### Happy Paths
1. Open the deployed preview URL above and hard-refresh a nested deep link (`/previews/pr-<number>/items/feature-001`).
2. Verify multi-target release composition (`npm run build:all-targets`).

### Sad Paths / Edge Cases
1. Verify preview gating (`403` without token), SHA mismatch catch, and missing asset `404` handling.

## Operational Readiness Checklist (Universal Operational Readiness Floor)

- [ ] **1. Build, Typecheck & Automated Tests Green:** `npm run typecheck`, `npm run build:all-targets`, `npm run bench:tv` (`<= 35 KB` gzipped), and `npm test` pass with zero failures.
- [ ] **2. Quality, Governance & Publish-Safety Gates Clean:** `npm run quality:check` and `audit_publish_safety.py --strict` pass with zero leaked secrets or policy violations.
- [ ] **3. Live/Ephemeral Preview & Headless Browser Verification Clean:** Verified via headless browser probe (0 console/page/HTTP>=400 errors, hydrated DOM, 0px horizontal overflow across desktop & mobile, packaged TV manifests `config.xml`/`appinfo.json` + `version.json` valid).
- [ ] **4. AI-Assisted Review, Verification & Rollback Ready (`RFC-004`):** Any AI-assisted code was reviewed line-by-line by the PR author, verified post-edit, contains zero fabricated claims or placeholder stubs, and has a clear rollback path.
