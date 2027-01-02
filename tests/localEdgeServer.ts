import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { trimLeadingSlashes } from '#utils';

const CONTENT_TYPES: Readonly<Record<string, string>> = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
});

/** Configuration for the local CloudFront+S3 preview/release simulator server. */
export interface LocalEdgeServerOptions {
  stableRoot?: string;
  previewRoot?: string;
  previewAccessControl?: {
    allowedTokens?: ReadonlyArray<string>;
  };
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) cookies[key] = val;
  }
  return cookies;
}

function resolveCacheControl(relPath: string, isPreview: boolean): string {
  if (relPath === 'index.html') {
    return isPreview ? 'public, max-age=60, must-revalidate' : 'public, max-age=300, must-revalidate';
  }
  if (relPath === 'version.json') return 'public, max-age=60, must-revalidate';
  return isPreview ? 'public, max-age=1800' : 'public, max-age=31536000, immutable';
}

export function createLocalEdgeServer(options: LocalEdgeServerOptions = {}): http.Server {
  const stableRoot = path.resolve(options.stableRoot ?? path.join(process.cwd(), 'dist'));
  const previewRoot = path.resolve(options.previewRoot ?? stableRoot);
  const allowedTokens = new Set(options.previewAccessControl?.allowedTokens ?? []);

  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      const pathname = url.pathname;
      const segments = pathname.split('/').filter(Boolean);
      const isSubpath = segments.length >= 2 && (segments[0] === 'previews' || segments[0] === 'releases');
      const isPreview = segments[0] === 'previews';
      const mountPrefix = isSubpath ? `/${segments[0]}/${segments[1]}/` : '/';

      if (isPreview && allowedTokens.size > 0) {
        const queryToken = url.searchParams.get('preview_token');
        const cookies = parseCookies(req.headers.cookie);

        if (queryToken && allowedTokens.has(queryToken)) {
          const remaining = new URLSearchParams(url.searchParams);
          remaining.delete('preview_token');
          const targetPath = pathname === mountPrefix.slice(0, -1) ? mountPrefix : pathname;
          const qs = remaining.toString();
          res.writeHead(302, {
            location: qs ? `${targetPath}?${qs}` : targetPath,
            'set-cookie': `preview_token=${encodeURIComponent(queryToken)}; Path=/previews/; HttpOnly; SameSite=Lax`,
          });
          res.end();
          return;
        }

        if (!cookies['preview_token'] || !allowedTokens.has(decodeURIComponent(cookies['preview_token']))) {
          res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
          res.end('Preview token required');
          return;
        }
      }

      if (isSubpath && pathname === mountPrefix.slice(0, -1)) {
        res.writeHead(302, { location: mountPrefix });
        res.end();
        return;
      }

      const rawRel = isSubpath ? pathname.slice(mountPrefix.length) : trimLeadingSlashes(pathname);
      const hasExt = path.extname(rawRel).length > 0;
      const relPath = !rawRel || !hasExt ? 'index.html' : rawRel;
      const baseDir = isPreview ? previewRoot : stableRoot;
      const filePath = path.resolve(baseDir, relPath);

      if (filePath !== baseDir && !filePath.startsWith(`${baseDir}${path.sep}`)) {
        res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('Forbidden');
        return;
      }

      const content = await fs.readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      const headers: Record<string, string> = {
        'content-type': CONTENT_TYPES[ext] || 'application/octet-stream',
        'cache-control': resolveCacheControl(relPath, isPreview),
      };
      if (isPreview) headers['x-robots-tag'] = 'noindex, nofollow';

      res.writeHead(200, headers);
      res.end(content);
    } catch (err) {
      if (err && typeof err === 'object' && 'code' in err && err.code === 'ENOENT') {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(err instanceof Error ? err.message : String(err));
    }
  });
}
