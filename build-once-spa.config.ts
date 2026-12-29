import { defineGovernanceConfig } from '@build-once-spa/governance';

export default defineGovernanceConfig({
  presets: ['rfc-001', 'spa-app'],
  lint: {
    noFrameworks: true,
    functions: {
      mode: 'enforce',
      strictness: 1.0,
      newFilesStrictness: 1.0,
    },
    structure: {
      spaSrcTopology: {
        mode: 'enforce',
        roots: ['src'],
      },
      granularImports: {
        mode: 'error',
        scope: 'all',
        checkNoWildcardReexport: true,
        checkNoLocalWildcardReexport: true,
        checkPreferSubpath: false,
        checkNoNamespaceImport: false,
        checkStrictTypeOnlyImports: false,
        checkNoSelfBarrelImport: false,
      },
    },
  },
  coverage: {
    minLines: 80,
    minBranches: 75,
    minFuncs: 80,
    includes: ['src/**', 'server/**', 'scripts/**', 'infra/**'],
    excludes: ['**/__tests__/**', '**/__fixtures__/**'],
  },
  rfcScore: {
    rfcRepo: 'bbcawodu/engineering-rfcs',
    rfcRef: 'v2.49',
    baseRef: 'origin/main',
    failUnder: 85,
    warnUnder: 95,
  },
  changesetPolicy: {
    ticketPolicy: { required: true },
    conventionalTitle: true,
  },
  aiContext: {
    sourceDir: '.ai',
    coreFile: 'core.md',
    modulesDir: 'modules',
    environmentFile: 'modules/environment.md',
    targets: [
      { kind: 'agents-md', path: 'AGENTS.md' },
      { kind: 'claude-md', path: 'CLAUDE.md' },
      { kind: 'gemini-md', path: 'GEMINI.md' },
    ],
    budgets: {
      alwaysLoadedBytes: 16384,
    },
    rfc: {
      ref: 'v2.49',
    },
  },
});
