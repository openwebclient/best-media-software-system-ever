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

**Deployed Ephemeral Preview URL:** `https://<preview-host>/` *(automatically backfilled by `build-once-gov sync-preview` once the PR preview deploys; client-side PRs fail `check-changeset` if this placeholder remains unreplaced)*
**Build Provenance Manifest:** `https://<preview-host>/version.json` *(confirm `commitSha` matches PR head)*

### Happy Paths
1. Open the deployed preview URL above and hard-refresh a nested deep link (`/previews/pr-<number>/items/feature-001`).
2. Verify multi-target release composition (`npm run build:all-targets`).

### Sad Paths / Edge Cases
1. Verify preview gating (`403` without token), SHA mismatch catch, and missing asset `404` handling.

## Operational Readiness Checklist

### Universal Floor
- [ ] **Rollback / Revert Path:** Rollback: revert PR or roll back deployment/version cleanly without data loss
- [ ] **Compatibility & SemVer:** Backward compatibility: additive evolution, SemVer/changeset, or planned sunset verified
- [ ] **Monitoring & Post-Merge Verification:** Monitoring: post-merge CI, live verification, or smoke checks green after merge
- [ ] **Deterministic Gates & Safety:** Safety: deterministic gates (`npm run typecheck`, `npm run quality:check`, `npm run build:all-targets`, `npm run bench:tv`, `npm test`), publish safety, post-edit verification, release notes, and AI-assisted review (`RFC-004`) completed

### Context Extensions
- [ ] **UI Surface:** UI Surface: zero console/page/HTTP>=400 errors, responsive 0px overflow, packaged TV manifests (`config.xml`, `appinfo.json`, `version.json`), and RFC-005 visual evidence verified
