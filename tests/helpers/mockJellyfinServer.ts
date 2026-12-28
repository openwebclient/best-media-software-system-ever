import http from 'node:http';
import type { AddressInfo } from 'node:net';

/** Handle for a deterministic loopback mock Jellyfin HTTP server used in wire & E2E tests. */
export interface MockJellyfinServer {
  readonly baseUrl: string;
  readonly requests: string[];
  close(): Promise<void>;
}

/** Starts a CORS-enabled loopback mock Jellyfin server on `127.0.0.1:0`. */
export async function startMockJellyfinServer(options: { readonly serverName?: string; readonly expectedPassword?: string } = {}): Promise<MockJellyfinServer> {
  const serverName = options.serverName ?? 'Mock Bridge NAS';
  const expectedPassword = options.expectedPassword;
  const requests: string[] = [];
  let qcChecks = 0;

  const sendJson = (res: http.ServerResponse, status: number, payload: unknown): void => {
    res.writeHead(status, {
      'content-type': 'application/json',
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET,POST,OPTIONS',
      'access-control-allow-headers': 'Authorization,X-Emby-Authorization,X-Emby-Token,Content-Type',
    });
    res.end(JSON.stringify(payload));
  };

  const srv = http.createServer((req, res) => {
    const rawUrl = req.url ?? '/';
    const pathname = rawUrl.split('?')[0] ?? '/';
    requests.push(`${req.method ?? 'GET'} ${rawUrl}`);

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET,POST,OPTIONS',
        'access-control-allow-headers': 'Authorization,X-Emby-Authorization,X-Emby-Token,Content-Type',
      });
      res.end();
      return;
    }

    if (pathname === '/System/Info/Public') {
      sendJson(res, 200, { ServerName: serverName, Version: '10.10.7', Id: 'mock-jf-1' });
    } else if (pathname === '/Users/AuthenticateByName') {
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => { chunks.push(c); });
      req.on('end', () => {
        try {
          const body: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          const u = body && typeof body === 'object' ? Reflect.get(body, 'Username') : null;
          const p = body && typeof body === 'object' ? Reflect.get(body, 'Pw') : null;
          const pwOk = typeof p === 'string' && (expectedPassword !== undefined ? p === expectedPassword : p.length > 0);
          if (u === 'alex' && pwOk) sendJson(res, 200, { AccessToken: 'tok-wire-pw', User: { Id: 'u-wire', Name: 'alex' } });
          else sendJson(res, 401, { error: 'Invalid credentials' });
        } catch {
          sendJson(res, 400, { error: 'Bad JSON' });
        }
      });
    } else if (pathname === '/QuickConnect/Initiate') {
      qcChecks = 0;
      sendJson(res, 200, { Code: '654321', Secret: 'sec-wire', Authenticated: false });
    } else if (pathname === '/QuickConnect/Connect') {
      qcChecks += 1;
      sendJson(res, 200, { Authenticated: qcChecks >= 1, Secret: 'sec-wire' });
    } else if (pathname === '/Users/AuthenticateWithQuickConnect') {
      sendJson(res, 200, { AccessToken: 'tok-wire-qc', User: { Id: 'u-wire', Name: 'alex' } });
    } else if (pathname === '/Users/u-wire/Views') {
      sendJson(res, 200, { Items: [{ Id: 'lib-movies', Name: 'Bridge Movies', CollectionType: 'movies' }] });
    } else if (pathname === '/Users/u-wire/Items/Resume' || pathname === '/Shows/NextUp') {
      sendJson(res, 200, { Items: [] });
    } else if (pathname === '/Users/u-wire/Items/Latest') {
      sendJson(res, 200, [{ Id: 'jf-item-1', Name: 'OpenClient Horizon', Type: 'Movie', Overview: 'Live bridge stream' }]);
    } else if (pathname === '/Users/u-wire/Items/jf-item-1') {
      sendJson(res, 200, { Id: 'jf-item-1', Name: 'OpenClient Horizon', Type: 'Movie', Overview: 'Live bridge stream' });
    } else if (pathname === '/Users/u-wire/Items') {
      sendJson(res, 200, { Items: [{ Id: 'jf-item-1', Name: 'OpenClient Horizon', Type: 'Movie' }], TotalRecordCount: 1 });
    } else if (pathname === '/Search/Hints') {
      sendJson(res, 200, { SearchHints: [{ Id: 'jf-item-1', ItemId: 'jf-item-1', Name: 'OpenClient Horizon', Type: 'Movie' }] });
    } else if (pathname === '/Items/jf-item-1/PlaybackInfo') {
      sendJson(res, 200, { MediaSources: [{ Id: 'src-1', Container: 'mp4', DirectStreamUrl: '/Videos/jf-item-1/stream?Static=true' }] });
    } else if (pathname.startsWith('/Users') && pathname.endsWith('/Users')) {
      sendJson(res, 200, [{ Id: 'u-wire', Name: 'alex' }]);
    } else {
      sendJson(res, 200, { Items: [] });
    }
  });

  await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', () => resolve()));
  const addr = srv.address();
  if (!addr || typeof addr === 'string') throw new Error('Expected numeric loopback server address');
  const { port }: AddressInfo = addr;

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    requests,
    close: () => new Promise<void>((resolve, reject) => srv.close((err) => (err ? reject(err) : resolve()))),
  };
}
