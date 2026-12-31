/** Viewport preset evaluated by the UX Quality Floor qualification probe. */
export interface UxFloorViewport {
  readonly name: 'desktop-dark' | 'desktop-light' | 'mobile';
  readonly width: number;
  readonly height: number;
  readonly colorScheme: 'dark' | 'light';
  readonly isMobile: boolean;
  readonly minTargetPx: number;
}

/** Raw DOM snapshot returned from the browser evaluation expression. */
export interface UxFloorDomSnapshot {
  readonly hasMainLandmark: boolean;
  readonly hasSkipLink: boolean;
  readonly hasActiveNavOrLiveRegion: boolean;
  readonly unlabeledSelectors: readonly string[];
  readonly undersizedTargets: readonly { readonly selector: string; readonly width: number; readonly height: number }[];
  readonly containerClips: readonly { readonly selector: string; readonly detail: string }[];
  readonly bodyFontPx: number;
  readonly horizontalOverflowPx: number;
  readonly cls: number;
}

/** Individual UX Quality Floor violation emitted for a route/viewport check. */
export interface UxFloorViolation {
  readonly category: 'usability' | 'ergonomics' | 'containment' | 'hydration' | 'runtime';
  readonly code: string;
  readonly selector?: string;
  readonly detail: string;
}

/** Qualification result for one `(route, viewport)` check. */
export interface UxFloorRouteResult {
  readonly route: string;
  readonly viewport: UxFloorViewport['name'];
  readonly ok: boolean;
  readonly cls: number;
  readonly bodyFontPx: number;
  readonly horizontalOverflowPx: number;
  readonly violations: readonly UxFloorViolation[];
}

/** Canonical 12-route matrix audited by the Best Media UX Floor gate. */
export const QUALIFY_ROUTES: readonly string[] = Object.freeze([
  '/', '/browse', '/libraries', '/live-tv', '/comics', '/watchlist',
  '/open-media', '/search', '/settings', '/plans', '/auth', '/calendar',
]);

/** Built-in desktop (dark/light) and mobile viewport presets. */
export const QUALIFY_VIEWPORTS: readonly UxFloorViewport[] = Object.freeze([
  { name: 'desktop-dark', width: 1280, height: 800, colorScheme: 'dark', isMobile: false, minTargetPx: 24 },
  { name: 'desktop-light', width: 1280, height: 800, colorScheme: 'light', isMobile: false, minTargetPx: 24 },
  { name: 'mobile', width: 390, height: 844, colorScheme: 'dark', isMobile: true, minTargetPx: 44 },
]);

/** Builds the browser-evaluated JS expression collecting UX Floor metrics and containment geometry. */
export const buildUxFloorProbeExpression = (minTargetPx: number): string => `(() => {
  const isVis = (el) => {
    const s = window.getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return !el.hidden && s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0;
  };
  const selOf = (el, i) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + '[' + i + ']';
  const hasMainLandmark = Boolean(document.querySelector('main, [role="main"]'));
  const hasSkipLink = Boolean(document.querySelector('a[href^="#"], [data-skip-link]'));
  const hasActiveNavOrLiveRegion = Boolean(document.querySelector('[aria-live], [aria-current], nav .active, [role="status"]'));
  const nodes = Array.from(document.querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"]'));
  const unlabeledSelectors = [];
  const undersizedTargets = [];
  const containerClips = [];
  nodes.forEach((el, i) => {
    if (!isVis(el)) return;
    const s = selOf(el, i);
    const label = (el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('alt') || el.textContent || '').trim();
    if (!label && !el.getAttribute('aria-labelledby')) unlabeledSelectors.push(s);
    const r = el.getBoundingClientRect();
    if (r.width < ${minTargetPx} || r.height < ${minTargetPx}) {
      undersizedTargets.push({ selector: s, width: Math.round(r.width), height: Math.round(r.height) });
    }
    const p = el.parentElement ? el.parentElement.getBoundingClientRect() : null;
    if (p && (r.left < p.left - 1 || r.right > p.right + 1 || r.top < p.top - 1 || r.bottom > p.bottom + 1)) {
      containerClips.push({ selector: s, detail: 'Element "' + s + '" overflows or is clipped by its parent container.' });
    }
  });
  const bodyFontPx = document.body ? parseFloat(window.getComputedStyle(document.body).fontSize) || 0 : 0;
  const docEl = document.documentElement;
  const horizontalOverflowPx = docEl ? Math.max(0, docEl.scrollWidth - docEl.clientWidth) : 0;
  const cls = Number(window.__bmsseCls || 0);
  return JSON.stringify({ hasMainLandmark, hasSkipLink, hasActiveNavOrLiveRegion, unlabeledSelectors, undersizedTargets, containerClips, bodyFontPx, horizontalOverflowPx, cls });
})()`;

/** Evaluates a `UxFloorDomSnapshot` plus runtime error counts into structured violations. */
export const evaluateUxFloorSnapshot = (input: {
  readonly route: string;
  readonly viewport: UxFloorViewport;
  readonly dom: UxFloorDomSnapshot;
  readonly consoleErrorCount: number;
  readonly pageErrorCount: number;
  readonly httpErrorCount: number;
}): UxFloorRouteResult => {
  const { dom, viewport } = input;
  const violations: UxFloorViolation[] = [];

  if (!dom.hasMainLandmark) violations.push({ category: 'usability', code: 'missing-main-landmark', detail: 'Missing <main> or [role="main"] landmark.' });
  if (!dom.hasSkipLink) violations.push({ category: 'usability', code: 'missing-skip-link', detail: 'Missing skip-to-content anchor link.' });
  if (!dom.hasActiveNavOrLiveRegion) violations.push({ category: 'usability', code: 'missing-status-indicator', detail: 'Missing visible active nav or aria-live/status indicator.' });

  for (const s of dom.unlabeledSelectors) violations.push({ category: 'usability', code: 'unlabeled-control', selector: s, detail: `Control "${s}" lacks an accessible name.` });
  for (const t of dom.undersizedTargets) violations.push({ category: 'ergonomics', code: 'undersized-target', selector: t.selector, detail: `Target "${t.selector}" (${t.width}x${t.height}px) is below ${viewport.minTargetPx}px.` });
  if (dom.bodyFontPx > 0 && dom.bodyFontPx < 16) violations.push({ category: 'ergonomics', code: 'small-body-font', detail: `Body font-size (${dom.bodyFontPx}px) is below 16px.` });

  if (dom.horizontalOverflowPx > 0) violations.push({ category: 'containment', code: 'horizontal-overflow', detail: `Horizontal overflow ${dom.horizontalOverflowPx}px exceeds 0px.` });
  for (const c of dom.containerClips) violations.push({ category: 'containment', code: 'container-clip', selector: c.selector, detail: c.detail });
  if (dom.cls > 0.05) violations.push({ category: 'hydration', code: 'high-cls', detail: `CLS ${dom.cls} exceeds 0.05.` });

  if (input.consoleErrorCount > 0 || input.pageErrorCount > 0) violations.push({ category: 'runtime', code: 'console-or-page-errors', detail: `Console=${input.consoleErrorCount}, Page=${input.pageErrorCount}.` });
  if (input.httpErrorCount > 0) violations.push({ category: 'runtime', code: 'http-errors', detail: `Failed HTTP responses: ${input.httpErrorCount}.` });

  return {
    route: input.route, viewport: viewport.name, ok: violations.length === 0,
    cls: dom.cls, bodyFontPx: dom.bodyFontPx, horizontalOverflowPx: dom.horizontalOverflowPx, violations,
  };
};
