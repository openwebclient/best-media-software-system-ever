import { defineGovernanceConfig } from '@build-once-spa/governance';

export default defineGovernanceConfig({
  presets: ['rfc-001', 'spa-app'],
  lint: {
    noFrameworks: true,
  },
  coverage: {
    minLines: 80,
    minBranches: 75,
    minFuncs: 80,
    includes: ['src/**'],
    excludes: ['**/__tests__/**', '**/__fixtures__/**'],
  },
  rfcScore: {
    rfcRepo: 'bbcawodu/engineering-rfcs',
    rfcRef: 'v2.17',
    baseRef: 'origin/main',
    failUnder: 85,
    warnUnder: 95,
  },
  pr: {
    requireTicket: true,
    requireConventionalTitle: true,
  },
});
