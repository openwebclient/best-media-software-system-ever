import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

import {
  buildPublishPlan,
  executePublishPlan,
} from '@build-once-spa/npm-publisher';
import {
  COMPONENT_PACKAGE_SCOPE,
  buildComponentRegistryProvenance,
  loadComposerComponentPackageSpecs,
  renderComposerNpmrc,
  resolveComposerComponentRegistry,
} from '../componentRegistry.ts';

const COMPOSER_SPECS = loadComposerComponentPackageSpecs();

async function emitTempComponentPackages(rootDir: string, version = '0.1.0') {
  for (const spec of COMPOSER_SPECS) {
    const pkgDir = path.join(rootDir, spec.dirName);
    const distDir = path.join(pkgDir, 'dist');
    await fs.mkdir(distDir, { recursive: true });
    await fs.writeFile(path.join(distDir, 'index.js'), 'export {};\n', 'utf8');
    await fs.writeFile(path.join(distDir, 'index.d.ts'), 'export {};\n', 'utf8');
    const manifest = {
      name: spec.name,
      version,
      type: 'module',
      main: './dist/index.js',
      types: './dist/index.d.ts',
      exports: { '.': { types: './dist/index.d.ts', import: './dist/index.js' } },
      license: 'MIT',
    };
    await fs.writeFile(path.join(pkgDir, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  }
}

describe('Composer Integration with Published @openwebclient Component Packages & Injectable Registry', () => {
  it('publishes shared component packages to a custom npm registry and resolves them cleanly in the composer layer', async () => {
    const tempPackagesDir = await fs.mkdtemp(path.join(os.tmpdir(), 'openwebclient-pkgs-'));
    await emitTempComponentPackages(tempPackagesDir, '0.1.0');

    const registryStore = new Map();
    const server = http.createServer((req, res) => {
      const pkgName = decodeURIComponent((req.url || '/').slice(1));
      const versions = registryStore.get(pkgName);
      if (!versions) {
        res.writeHead(404, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'Not found' }));
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ name: pkgName, versions }));
    });
    await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', () => resolve()); });
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const customRegistryUrl = `http://127.0.0.1:${address.port}/`;

    try {
      // 1. Before publishing, composer registry verification reports all consumed @openwebclient/* packages missing
      const before = await resolveComposerComponentRegistry({
        registryUrl: customRegistryUrl,
        verifyOnRegistry: true,
      });
      assert.equal(before.ok, false);
      assert.equal(before.missingOnRegistry.length, COMPOSER_SPECS.length);

      // 2. Publish all 14 component packages in topological order via @build-once-spa/npm-publisher
      const plan = await buildPublishPlan({
        packagesDir: tempPackagesDir,
        registryUrl: customRegistryUrl,
        scope: COMPONENT_PACKAGE_SCOPE,
      });
      assert.equal(plan.ok, true);
      const publishReport = await executePublishPlan(plan, {
        dryRun: false,
        runner: async (_cmd, _args, opts) => {
          const pkg = JSON.parse(await fs.readFile(path.join(opts.cwd, 'package.json'), 'utf8'));
          registryStore.set(pkg.name, { [pkg.version]: pkg });
          return { ok: true, code: 0, stdout: 'published', stderr: '' };
        },
      });
      assert.equal(publishReport.ok, true);

      // 3. Composer resolves & verifies all packages against the injected custom registry
      const after = await resolveComposerComponentRegistry({
        registryUrl: customRegistryUrl,
        verifyOnRegistry: true,
      });
      assert.equal(after.ok, true);
      assert.equal(after.missingOnRegistry.length, 0);
      assert.equal(after.dependencies['@openwebclient/core'], '^0.1.0');
      assert.equal(after.dependencies['@openwebclient/ui-kit'], '^0.1.0');
      assert.equal(after.dependencies['@openwebclient/ui-player'], '^0.1.0');
      assert.equal(after.dependencies['@openwebclient/ui-player-chrome'], '^0.1.0');
      assert.ok(after.npmrc.includes(`@openwebclient:registry=${customRegistryUrl}`));

      // 4. Local-file offline mode and provenance helpers work cleanly
      const localMode = await resolveComposerComponentRegistry({ mode: 'local-file' });
      assert.ok(localMode.dependencies['@openwebclient/ui-player']?.startsWith('file:'));

      const npmrc = renderComposerNpmrc({
        registryUrl: 'https://npm.pkg.github.com',
        authTokenEnv: 'GITHUB_TOKEN',
      });
      assert.ok(npmrc.includes('@openwebclient:registry=https://npm.pkg.github.com/'));
      assert.ok(npmrc.includes('${GITHUB_TOKEN}'));

      const provenance = buildComponentRegistryProvenance({ registryUrl: customRegistryUrl });
      assert.equal(provenance.scope, '@openwebclient');
      assert.equal(provenance.packages.length, COMPOSER_SPECS.length);
    } finally {
      await new Promise<void>((resolve) => { server.close(() => resolve()); });
      await fs.rm(tempPackagesDir, { recursive: true, force: true });
    }
  });
});
