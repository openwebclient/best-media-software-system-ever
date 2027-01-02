import path from 'node:path';
import type { BuiltInThemeId } from '@openwebclient/core';
import { trimLeadingSlashes } from '#utils';

/** Static file MIME content-type lookup table for the reference SSR HTTP server. */
export const MIME_BY_EXT: Readonly<Record<string, string>> = Object.freeze({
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

/** Supported built-in theme identifiers accepted from SSR query parameters. */
export const BUILTIN_THEMES: Readonly<Record<string, BuiltInThemeId>> = Object.freeze({
  midnight: 'midnight',
  'jellyfin-dark': 'jellyfin-dark',
  'purple-haze': 'purple-haze',
  'high-contrast': 'high-contrast',
  light: 'light',
});

/** Resolves a safe static asset file path inside `distDir`, rejecting path traversal attempts. */
export const resolveSafeDistFile = (distDir: string, pathname: string): string | null => {
  const normalized = trimLeadingSlashes(pathname);
  const resolvedRoot = path.resolve(distDir);
  const candidate = path.resolve(resolvedRoot, normalized);

  if (!candidate.startsWith(`${resolvedRoot}${path.sep}`)) return null;
  return candidate;
};
