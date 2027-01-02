import fs from 'node:fs/promises';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import type { BuiltInThemeId } from '@openwebclient/core';
import { BACKEND_FLAVOR, type ComposedBackendAdapter, type TargetConfig } from '../../src/shared/types/index.ts';
import { renderSsrRoute } from './renderSsrRoute.ts';
import { HTTP_STATUS } from './httpStatus.ts';
import { BUILTIN_THEMES, MIME_BY_EXT, resolveSafeDistFile } from './ssrServerHelpers.ts';

/** Configuration for the Node HTTP and Web-Standard Fetch SSR servers serving composed routes and static assets. */
export interface SsrServerOptions {
  readonly distDir?: string;
  readonly basePath?: string;
  readonly origin?: string;
  readonly targetConfig: TargetConfig;
  readonly createBackend?: (mode: string) => ComposedBackendAdapter;
}

const sendText = (res: ServerResponse, status: number, body: string): void => {
  res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' });
  res.end(body);
};

const defaultCreateBackend = (mode: string): ComposedBackendAdapter => {
  return createInMemoryBackendAdapter({ flavor: mode === BACKEND_FLAVOR.OTT ? BACKEND_FLAVOR.OTT : BACKEND_FLAVOR.JELLYFIN });
};

const isStaticAssetPath = (pathname: string): boolean => {
  const ext = path.extname(pathname).toLowerCase();
  return ext.length > 0 && ext !== '.html';
};

const renderUrlRoute = (
  url: URL,
  options: SsrServerOptions,
  backendFactory: (mode: string) => ComposedBackendAdapter,
) => {
  const mode = url.searchParams.get('backend') || 'jellyfin';
  const rawTheme = url.searchParams.get('theme') || 'jellyfin-dark';
  const theme: BuiltInThemeId = BUILTIN_THEMES[rawTheme] ?? 'jellyfin-dark';
  const lang = url.searchParams.get('lang') || 'en-US';

  return renderSsrRoute({
    urlPath: url.pathname,
    origin: options.origin || url.origin,
    basePath: options.basePath || '/',
    backend: backendFactory(mode),
    targetConfig: options.targetConfig,
    lang,
    themeId: theme,
  });
};

/**
 * Web-Standard Fetch handler (`(Request) => Promise<Response>`) for Cloudflare
 * Workers, Deno Deploy, Bun, and AWS Lambda@Edge SSR deployments.
 */
export const createEdgeFetchHandler = (options: SsrServerOptions) => {
  const backendFactory = options.createBackend ?? defaultCreateBackend;
  return async (request: Request): Promise<Response> => {
    const result = await renderUrlRoute(new URL(request.url), options, backendFactory);
    return new Response(result.html, { status: result.status, headers: result.headers });
  };
};

/**
 * Minimal Node `node:http` reference SSR server serving static `dist/` assets
 * alongside SEO-rendered HTML routes with `window.__OPENCLIENT_INITIAL_STATE__`.
 */
export const createSsrHttpServer = (options: SsrServerOptions) => {
  const backendFactory = options.createBackend ?? defaultCreateBackend;

  const handleRequest = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const host = req.headers.host || '127.0.0.1';
    const rawUrl = req.url || '/';
    const url = new URL(rawUrl, `http://${host}`);

    if (url.pathname.includes('..') || rawUrl.includes('..')) return sendText(res, HTTP_STATUS.FORBIDDEN, 'Forbidden');

    if (options.distDir && isStaticAssetPath(url.pathname)) {
      const filePath = resolveSafeDistFile(options.distDir, url.pathname);
      if (!filePath) return sendText(res, HTTP_STATUS.FORBIDDEN, 'Forbidden');
      try {
        const body = await fs.readFile(filePath);
        const contentType = MIME_BY_EXT[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
        res.writeHead(HTTP_STATUS.OK, { 'content-type': contentType });
        res.end(body);
      } catch {
        sendText(res, HTTP_STATUS.NOT_FOUND, 'Not Found');
      }
      return;
    }

    const result = await renderUrlRoute(url, options, backendFactory);

    res.writeHead(result.status, { ...result.headers });
    res.end(result.html);
  };

  const server = http.createServer((req, res) => {
    void handleRequest(req, res).catch((err: unknown) => {
      sendText(res, HTTP_STATUS.INTERNAL_SERVER_ERROR, err instanceof Error ? err.message : String(err));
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
};
