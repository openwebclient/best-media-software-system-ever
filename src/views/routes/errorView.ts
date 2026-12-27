import type { ErrorScreenInfo } from 'shared-browser-client-components';
import { isRecord, readOptString } from '#utils';
import { mountEl, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

const ERR_CATS: Readonly<Record<string, ErrorScreenInfo['category']>> = {
  network: 'network', auth: 'auth', drm: 'drm', media: 'media', storage: 'storage',
};

/** Maps a stored `activeError` record or fallback path into `<sbc-error-screen>` info. */
export function toErrorScreenInfo(raw: unknown, fallbackPath: string): ErrorScreenInfo {
  const message = readOptString(raw, 'message');
  if (isRecord(raw) && message !== undefined) {
    const cat = readOptString(raw, 'category');
    return {
      code: readOptString(raw, 'code') ?? 'ERR_UNKNOWN',
      category: (cat ? ERR_CATS[cat] : undefined) ?? 'unknown',
      message,
      retryable: typeof raw['retryable'] === 'boolean' ? raw['retryable'] : false,
    };
  }
  return { code: 'ERR_NOT_FOUND', category: 'unknown', message: `Route not found: ${fallbackPath}`, retryable: false };
}

/** Renders the `/error` and `*` fallback error-recovery screen view. */
export function renderErrorView({ route, state, viewHost }: ViewRendererContext): void {
  mountEl(viewHost, 'sbc-error-screen', { errorInfo: toErrorScreenInfo(state.activeError, route.path) });
}
