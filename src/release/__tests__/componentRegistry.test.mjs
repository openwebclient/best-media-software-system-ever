import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, it } from 'node:test';

import {
  buildPublishPlan,
  executePublishPlan,
} from '@build-once-spa/npm-publisher';
import {
  buildComponentRegistryProvenance,
  renderComposerNpmrc,
  resolveComposerComponentRegistry,
} from '../componentRegistry.ts';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHARED_ROOT = path.resolve(__dirname, '../../../../shared-browser-client-components');
const DIST_PACKAGES = path.join(SHARED_ROOT, 'dist-packages');

describe('Composer Integration with Published @openclient Component Packages & Injectable Registry', () => {
  it('publishes shared component packages to a custom npm registry and resolves them cleanly in the composer layer', async () => {
    await execFileAsync(process.execPath, ['scripts/prepare-component-packages.ts'], {
      cwd: SHARED_ROOT,
    });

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
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const customRegistryUrl = `http://127.0.0.1:${server.address().port}/`;

    try {
      // 1. Before publishing, composer registry verification reports all 14 missing
      const before = await resolveComposerComponentRegistry({
        registryUrl: customRegistryUrl,
        verifyOnRegistry: true,
      });
      assert.equal(before.ok, false);
      assert.equal(before.missingOnRegistry.length, 14);

      // 2. Publish all 6 component packages in topological order via @build-once-spa/npm-publisher
      const plan = await buildPublishPlan({
        packagesDir: DIST_PACKAGES,
        registryUrl: customRegistryUrl,
        scope: '@openclient',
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

      // 3. Composer resolves & verifies all 6 packages against the injected custom registry
      const after = await resolveComposerComponentRegistry({
        registryUrl: customRegistryUrl,
        verifyOnRegistry: true,
      });
      assert.equal(after.ok, true);
      assert.equal(after.missingOnRegistry.length, 0);
      assert.equal(after.dependencies['@openclient/sbc-core'], '^0.1.0');
      assert.equal(after.dependencies['@openclient/sbc-atoms'], '^0.1.0');
      assert.equal(after.dependencies['@openclient/sbc-player'], '^0.1.0');
      assert.equal(after.dependencies['@openclient/sbc-components'], '^0.1.0');
      assert.ok(after.npmrc.includes(`@openclient:registry=${customRegistryUrl}`));

      // 4. Local-file offline mode and provenance helpers work cleanly
      const localMode = await resolveComposerComponentRegistry({ mode: 'local-file' });
      assert.ok(localMode.dependencies['@openclient/sbc-components'].startsWith('file:'));

      const npmrc = renderComposerNpmrc({
        registryUrl: 'https://npm.pkg.github.com',
        authTokenEnv: 'GITHUB_TOKEN',
      });
      assert.ok(npmrc.includes('@openclient:registry=https://npm.pkg.github.com/'));
      assert.ok(npmrc.includes('${GITHUB_TOKEN}'));

      const provenance = buildComponentRegistryProvenance({ registryUrl: customRegistryUrl });
      assert.equal(provenance.scope, '@openclient');
      assert.equal(provenance.packages.length, 14);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
