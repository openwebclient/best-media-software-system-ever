import fs from 'node:fs/promises';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import {
  createInMemoryBackendAdapter,
  type BuiltInThemeId,
} from 'shared-browser-client-components';
import type { ComposedBackendAdapter, TargetConfig } from '../types.ts';
import { renderSsrRoute } from './renderSsrRoute.ts';

export interface SsrServerOptions {
  readonly distDir?: string;
  readonly basePath?: string;
  readonly origin?: string;
  readonly targetConfig: TargetConfig;
  readonly createBackend?: (mode: string) => ComposedBackendAdapter;
}

const MIME_BY_EXT: Readonly<Record<string, string>> = Object.freeze({
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.wasm': 'application/wasm',
  '.html': 'text/html; charset=utf-8',
});

function sendText(res: ServerResponse, status: number, body: string): void {
  res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' });
  res.end(body);
}

function defaultCreateBackend(mode: string): ComposedBackendAdapter {
  return createInMemoryBackendAdapter({ flavor: mode === 'ott' ? 'ott' : 'jellyfin' });
}

function isStaticAssetPath(pathname: string): boolean {
  const ext = path.extname(pathname).toLowerCase();
  return ext.length > 0 && ext !== '.html';
}

function resolveSafeDistFile(distDir: string, pathname: string): string | null {
  const normalized = pathname.replace(/^\/+/, '');
  const resolvedRoot = path.resolve(distDir);
  const candidate = path.resolve(resolvedRoot, normalized);
  if (!candidate.startsWith(`${resolvedRoot}${path.sep}`)) return null;
  return candidate;
}

/**
 * Web-Standard Fetch handler (`(Request) => Promise<Response>`) for Cloudflare
 * Workers, Deno Deploy, Bun, and AWS Lambda@Edge SSR deployments.
 */
export function createEdgeFetchHandler(options: SsrServerOptions) {
  const backendFactory = options.createBackend ?? defaultCreateBackend;
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    const mode = url.searchParams.get('backend') || 'jellyfin';
    const theme = (url.searchParams.get('theme') || 'jellyfin-dark') as BuiltInThemeId;
    const lang = url.searchParams.get('lang') || 'en-US';
    const result = await renderSsrRoute({
      urlPath: url.pathname,
      origin: options.origin || url.origin,
      basePath: options.basePath || '/',
      backend: backendFactory(mode),
      targetConfig: options.targetConfig,
      lang,
      themeId: theme,
    });
    return new Response(result.html, { status: result.status, headers: result.headers });
  };
}

/**
 * Minimal Node `node:http` reference SSR server serving static `dist/` assets
 * alongside SEO-rendered HTML routes with `window.__OPENCLIENT_INITIAL_STATE__`.
 */
export function createSsrHttpServer(options: SsrServerOptions) {
  const backendFactory = options.createBackend ?? defaultCreateBackend;

  async function handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const host = req.headers.host || '127.0.0.1';
    const rawUrl = req.url || '/';
    const url = new URL(rawUrl, `http://${host}`);

    if (url.pathname.includes('..') || rawUrl.includes('..')) return sendText(res, 403, 'Forbidden');

    if (options.distDir && isStaticAssetPath(url.pathname)) {
      const filePath = resolveSafeDistFile(options.distDir, url.pathname);
      if (!filePath) return sendText(res, 403, 'Forbidden');
      try {
        const body = await fs.readFile(filePath);
        const contentType = MIME_BY_EXT[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
        res.writeHead(200, { 'content-type': contentType });
        res.end(body);
      } catch {
        sendText(res, 404, 'Not Found');
      }
      return;
    }

    const mode = url.searchParams.get('backend') || 'jellyfin';
    const theme = (url.searchParams.get('theme') || 'jellyfin-dark') as BuiltInThemeId;
    const lang = url.searchParams.get('lang') || 'en-US';
    const result = await renderSsrRoute({
      urlPath: url.pathname,
      origin: options.origin || url.origin,
      basePath: options.basePath || '/',
      backend: backendFactory(mode),
      targetConfig: options.targetConfig,
      lang,
      themeId: theme,
    });
    res.writeHead(result.status, { ...result.headers });
    res.end(result.html);
  }

  const server = http.createServer((req, res) => {
    void handleRequest(req, res).catch((err: unknown) => {
      sendText(res, 500, err instanceof Error ? err.message : String(err));
    });
  });

  return {
    server,
    listen(port = 0, hostname = '127.0.0.1'): Promise<{ url: string; port: number }> {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, hostname, () => {
          const addr = server.address();
          const boundPort = typeof addr === 'object' && addr ? addr.port : port;
          resolve({ url: `http://${hostname}:${boundPort}`, port: boundPort });
        });
      });
    },
    close(): Promise<void> {
      return new Promise((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
        server.closeAllConnections?.();
      });
    },
  };
}
