#!/usr/bin/env node
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { trimLeadingSlashes } from '#utils';

const CONTENT_TYPES: Readonly<Record<string, string>> = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
});

/** Resolves `--dist` and `--port` flags for the standalone local static edge server. */
export const parseEdgeServerArgs = (args: readonly string[], cwd = process.cwd()): { distDir: string; port: number } => {
  const distIdx = args.indexOf('--dist');
  const portIdx = args.indexOf('--port');
  const distArg = distIdx !== -1 ? args[distIdx + 1] : undefined;
  const portArg = portIdx !== -1 ? args[portIdx + 1] : undefined;
  return {
    distDir: path.resolve(cwd, distArg || 'dist'),
    port: portArg ? Number(portArg) : 4173,
  };
};

/** Creates a lightweight SPA static server with split-cache headers and index.html fallback. */
export const createStaticEdgeServer = (distDir: string): http.Server => {
  const root = path.resolve(distDir);
  return http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const cleanRel = trimLeadingSlashes(url.pathname);
    const relPath = !cleanRel || !path.extname(cleanRel) ? 'index.html' : cleanRel;
    const candidate = path.resolve(root, relPath);
    if (candidate !== root && !candidate.startsWith(`${root}${path.sep}`)) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    try {
      const body = await fs.readFile(candidate);
      const ext = path.extname(candidate).toLowerCase();
      const cacheControl = relPath === 'index.html' || relPath === 'version.json'
        ? 'public, max-age=60, must-revalidate'
        : 'public, max-age=31536000, immutable';
      res.writeHead(200, { 'content-type': CONTENT_TYPES[ext] || 'application/octet-stream', 'cache-control': cacheControl });
      res.end(body);
    } catch {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
    }
  });
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { distDir, port } = parseEdgeServerArgs(process.argv.slice(2));
  const server = createStaticEdgeServer(distDir);
  server.listen(port, '127.0.0.1', () => {
    const addr = server.address();
    const activePort = typeof addr === 'object' && addr ? addr.port : port;
    console.log(`[openclient-edge] Serving ${distDir} at http://127.0.0.1:${activePort}`);
  });
}
