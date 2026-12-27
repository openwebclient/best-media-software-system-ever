import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from 'shared-browser-client-components';
import { createTargetConfigFixture } from '#test-fixtures';
import { createEdgeFetchHandler, createSsrHttpServer } from '../createSsrHttpServer.ts';

describe('createSsrHttpServer and createEdgeFetchHandler', () => {
  it('should serve Web-Standard Edge requests with resolved theme and backend query params', async () => {
    const targetConfig = createTargetConfigFixture();
    const edgeHandler = createEdgeFetchHandler({ targetConfig });
    const backend = createInMemoryBackendAdapter({ flavor: 'jellyfin' });
    const item = (await backend.catalog.getHomeFeed()).hero;
    assert.ok(item);

    const edgeRes = await edgeHandler(
      new Request(`https://edge.example.com/details/${encodeURIComponent(item.id)}?backend=jellyfin&theme=purple-haze`),
    );
    assert.equal(edgeRes.status, 200);
    assert.equal(edgeRes.headers.get('x-openclient-ssr'), '1');
    const edgeHtml = await edgeRes.text();
    assert.ok(edgeHtml.includes('"@type":"TVSeries"'));
    assert.ok(edgeHtml.includes('#9333ea'));

    const ottEdgeRes = await edgeHandler(new Request('https://edge.example.com/?backend=ott'));
    assert.equal(ottEdgeRes.status, 200);
    assert.ok((await ottEdgeRes.text()).includes('"backendMode":"ott"'));
  });

  it('should serve Node HTTP SSR routes, static assets, 404s, traversal blocks, and 500 error boundaries', async () => {
    const targetConfig = createTargetConfigFixture();
    const item = (await createInMemoryBackendAdapter({ flavor: 'jellyfin' }).catalog.getHomeFeed()).hero;
    assert.ok(item);

    const tmpDist = await fs.mkdtemp(path.join(os.tmpdir(), 'bmsse-ssr-'));
    await fs.writeFile(path.join(tmpDist, 'probe.js'), 'export const ok = true;\n', 'utf8');
    await fs.writeFile(path.join(tmpDist, 'data.bin'), Buffer.from([1, 2, 3]));
    const httpServer = createSsrHttpServer({ distDir: tmpDist, targetConfig });
    const { url } = await httpServer.listen(0);
    try {
      const homeRes = await fetch(`${url}/`);
      assert.equal(homeRes.status, 200);
      assert.ok((await homeRes.text()).includes('window.__OPENCLIENT_INITIAL_STATE__='));

      const itemRes = await fetch(`${url}/details/${encodeURIComponent(item.id)}`);
      assert.equal(itemRes.status, 200);
      assert.ok((await itemRes.text()).includes('"@type":"TVSeries"'));

      const assetRes = await fetch(`${url}/probe.js`);
      assert.equal(assetRes.status, 200);
      assert.ok(assetRes.headers.get('content-type')?.includes('text/javascript'));
      assert.ok((await assetRes.text()).includes('export const ok = true'));

      const binRes = await fetch(`${url}/data.bin`);
      assert.equal(binRes.status, 200);
      assert.equal(binRes.headers.get('content-type'), 'application/octet-stream');

      assert.equal((await fetch(`${url}/does-not-exist.js`)).status, 404);
      const traversalStatus = (await fetch(`${url}/..%2fpackage.json`)).status;
      assert.equal(traversalStatus === 403 || traversalStatus === 404, true);
    } finally {
      await httpServer.close();
      await fs.rm(tmpDist, { recursive: true, force: true });
    }

    const failingServer = createSsrHttpServer({
      targetConfig,
      createBackend() { throw new Error('backend factory boom'); },
    });
    const failingListen = await failingServer.listen(0);
    try {
      const errRes = await fetch(`${failingListen.url}/`);
      assert.equal(errRes.status, 500);
      assert.ok((await errRes.text()).includes('backend factory boom'));
    } finally {
      await failingServer.close();
    }
  });
});
