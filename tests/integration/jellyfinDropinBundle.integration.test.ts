import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServerRegistry } from '@openwebclient/backend-contract';
import { createJellyfinBackendAdapter } from '@openwebclient/backend-jellyfin';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");

interface MockServerHandle {
  url: string;
  serverName: string;
  approveQuickConnect(): void;
  close(): Promise<void>;
}

async function startQuickConnectJellyfinServer(serverName: string, version: string): Promise<MockServerHandle> {
  let qcApproved = false;
  let lastSecret = '';

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(typeof c === 'string' ? Buffer.from(c) : c);
    const bodyText = Buffer.concat(chunks).toString('utf8');
    const body = bodyText ? (JSON.parse(bodyText) as Record<string, unknown>) : {};

    const json = (status: number, data: unknown): void => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(data));
    };

    if (req.method === 'GET' && url.pathname === '/System/Info/Public') {
      return json(200, { ServerName: serverName, Version: version, StartupWizardCompleted: true });
    }
    if (req.method === 'POST' && url.pathname === '/Users/AuthenticateByName') {
      return json(200, {
        AccessToken: `pw-token-${serverName}`,
        User: { Id: 'u-pw-1', Name: String(body['Username'] || 'admin') },
      });
    }
    if (req.method === 'POST' && url.pathname === '/QuickConnect/Initiate') {
      lastSecret = `qc-secret-${serverName}`;
      return json(200, { Code: '482910', Secret: lastSecret });
    }
    if (req.method === 'GET' && url.pathname === '/QuickConnect/Connect') {
      const secret = url.searchParams.get('secret');
      return json(200, { Authenticated: qcApproved && secret === lastSecret });
    }
    if (req.method === 'POST' && url.pathname === '/Users/AuthenticateWithQuickConnect') {
      if (body['Secret'] !== lastSecret || !qcApproved) {
        return json(401, { error: 'QuickConnect not approved' });
      }
      return json(200, {
        AccessToken: `qc-token-${serverName}`,
        User: { Id: 'u-qc-1', Name: 'LivingRoomTV', Policy: { IsAdministrator: false } },
      });
    }

    return json(200, { Items: [] });
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Expected TCP address');

  return {
    url: `http://127.0.0.1:${addr.port}`,
    serverName,
    approveQuickConnect() {
      qcApproved = true;
    },
    async close() {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
    },
  };
}

describe('Jellyfin Drop-In Release Bundle, Docker Stack & Multi-Server QuickConnect (#3)', () => {
  it('should build openclient-jellyfin-web.zip + .sha256 with same-origin config and zero external URLs', async () => {
    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'openclient-dropin-'));
    const outDir = path.join(tmpRoot, 'webdir');
    const zipPath = path.join(tmpRoot, 'openclient-jellyfin-web.zip');

    try {
      const stdout = execFileSync(
        process.execPath,
        [
          path.join(REPO_ROOT, 'scripts/build-jellyfin-dropin.ts'),
          '--same-origin',
          '--out',
          outDir,
          '--zip',
          zipPath,
        ],
        { cwd: REPO_ROOT, encoding: 'utf8' },
      );

      const summary = JSON.parse(stdout) as { ok: boolean; sha256?: string; serverUrl?: string };
      assert.equal(summary.ok, true);
      assert.equal(summary.serverUrl, 'same-origin');
      assert.match(summary.sha256 || '', /^[a-f0-9]{64}$/);

      const configJs = await fs.readFile(path.join(outDir, 'openclient-config.js'), 'utf8');
      assert.ok(configJs.includes('"backendMode":"jellyfin-live"'));
      assert.ok(configJs.includes('"serverUrl":"same-origin"'));
      assert.ok(!/https?:\/\//i.test(configJs), 'Same-origin drop-in config must contain zero hardcoded hostnames');

      const zipBytes = await fs.readFile(zipPath);
      const computedSha = crypto.createHash('sha256').update(zipBytes).digest('hex');
      const checksumFile = (await fs.readFile(`${zipPath}.sha256`, 'utf8')).trim();
      assert.equal(checksumFile, `${computedSha}  openclient-jellyfin-web.zip`);

      const entries = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8' });
      assert.ok(entries.includes('index.html'), 'ZIP must contain index.html at root');
      assert.ok(entries.includes('version.json'), 'ZIP must contain version.json at root');
      assert.ok(entries.includes('openclient-config.js'), 'ZIP must contain openclient-config.js at root');
    } finally {
      await fs.rm(tmpRoot, { recursive: true, force: true });
    }
  });

  it('should ship zero-config root docker-compose.yml pairing Jellyfin 10.10 with OpenClient and entrypoint config', async () => {
    const compose = await fs.readFile(path.join(REPO_ROOT, 'docker-compose.yml'), 'utf8');
    const entrypoint = await fs.readFile(path.join(REPO_ROOT, 'docker/entrypoint.sh'), 'utf8');

    assert.ok(compose.includes('jellyfin/jellyfin:10.10'), 'Root docker-compose.yml must pin Jellyfin 10.10+');
    assert.ok(compose.includes('/System/Info/Public'), 'Jellyfin service should include healthcheck');
    assert.ok(compose.includes('JELLYFIN_UPSTREAM_URL'), 'OpenClient service must configure JELLYFIN_UPSTREAM_URL');
    assert.ok(compose.includes('OPENCLIENT_UI_MODE'), 'OpenClient service must expose OPENCLIENT_UI_MODE');
    assert.ok(entrypoint.includes('openclient-config.js'), 'Entrypoint must write openclient-config.js at runtime');
  });

  it('should authenticate cold walk-in via Password, 6-digit QuickConnect, and switch across multiple servers', async () => {
    const liveUrl = process.env['JELLYFIN_LIVE_URL'];
    if (liveUrl) {
      const registry = createServerRegistry();
      const ping = await registry.pingServer(liveUrl);
      assert.equal(ping.ok, true, `Expected reachable live Docker Jellyfin at ${liveUrl}`);
      assert.ok(ping.version, 'Expected live Jellyfin version from /System/Info/Public');
      return;
    }

    const homeNas = await startQuickConnectJellyfinServer('Home NAS', '10.10.3');
    const cloudBox = await startQuickConnectJellyfinServer('Remote Cloud', '10.10.6');

    try {
      const registry = createServerRegistry();
      const [pingA, pingB] = await Promise.all([
        registry.pingServer(homeNas.url),
        registry.pingServer(cloudBox.url),
      ]);
      assert.equal(pingA.serverName, 'Home NAS');
      assert.equal(pingB.serverName, 'Remote Cloud');

      const savedA = registry.upsertServer({
        id: 'srv-home-nas',
        url: homeNas.url,
        name: pingA.serverName || 'Home NAS',
        flavor: 'jellyfin',
        ...(pingA.version !== undefined ? { version: pingA.version } : {}),
      });
      const savedB = registry.upsertServer({
        id: 'srv-remote-cloud',
        url: cloudBox.url,
        name: pingB.serverName || 'Remote Cloud',
        flavor: 'jellyfin',
        ...(pingB.version !== undefined ? { version: pingB.version } : {}),
      });
      assert.equal(registry.listServers().length, 2);

      // 1. Password authentication on Server A
      const backendA = createJellyfinBackendAdapter({ serverUrl: savedA.url });
      const pwAuth = await backendA.auth.signInWithPassword({ username: 'brad', password: 'secret' });
      assert.equal(pwAuth.authenticated, true);
      assert.equal(pwAuth.accessToken, 'pw-token-Home NAS');

      // 2. Multi-server switch to Server B + 6-digit QuickConnect initiate -> pending -> approve -> authenticated
      registry.setActiveServer(savedB.id);
      assert.equal(registry.getActiveServer()?.url, cloudBox.url);

      const backendB = createJellyfinBackendAdapter({ serverUrl: savedB.url });
      const initiated = await backendB.auth.initiateQuickConnect?.();
      assert.ok(initiated && /^\d{6}$/.test(initiated.code), 'Expected 6-digit QuickConnect code');

      const beforeApprove = await backendB.auth.pollQuickConnect?.(initiated.secret);
      assert.equal(beforeApprove?.authenticated, false, 'QuickConnect must remain pending before approval');

      cloudBox.approveQuickConnect();
      const afterApprove = await backendB.auth.pollQuickConnect?.(initiated.secret);
      assert.equal(afterApprove?.authenticated, true);
      assert.equal(afterApprove?.accessToken, 'qc-token-Remote Cloud');
      assert.equal(afterApprove?.user?.name, 'LivingRoomTV');
    } finally {
      await Promise.all([homeNas.close(), cloudBox.close()]);
    }
  });
});
