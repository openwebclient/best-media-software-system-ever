/** Single element-level box-containment or viewport overflow violation detected in Chromium. */
export interface BoxContainmentViolation {
  readonly selector: string;
  readonly reason: string;
  readonly rectRight?: number;
  readonly viewportWidth?: number;
}

/** Snapshot of Display Matrix attributes, nav layout, and box-containment checks at one viewport. */
export interface ViewportContainmentCheck {
  readonly width: number;
  readonly height: number;
  readonly layoutMode: string | null;
  readonly navChrome: string | null;
  readonly sideNavLayout: string | null;
  readonly horizontalOverflowPx: number;
  readonly violations: readonly BoxContainmentViolation[];
  readonly ok: boolean;
}

/** Browser-evaluated script returning viewport overflow, Display Matrix state, and Shadow-DOM box containment. */
export const BOX_CONTAINMENT_EVAL_EXPRESSION = `(() => {
  const vw = window.innerWidth;
  const docOverflow = Math.max(0, Math.round(document.documentElement.scrollWidth - vw));
  const shell = document.querySelector('.bmsse-shell') || document.documentElement;
  const nav = document.querySelector('sbc-side-nav');
  const violations = [];
  if (docOverflow > 1) violations.push({ selector: 'documentElement', reason: 'viewport-overflow', rectRight: document.documentElement.scrollWidth, viewportWidth: vw });

  const walk = (root, inScroller) => {
    for (const el of root.children || []) {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
      if (el.classList?.contains('bmsse-sr-only') || el.classList?.contains('bmsse-skip-link')) continue;

      const rect = el.getBoundingClientRect();
      const scroller = inScroller || style.overflowX === 'auto' || style.overflowX === 'scroll';
      if (!inScroller && rect.width > 1 && rect.height > 1 && (rect.right > vw + 2 || rect.left < -2)) {
        violations.push({
          selector: (el.tagName || 'el').toLowerCase() + (el.id ? '#' + el.id : ''),
          reason: 'exceeds-viewport', rectRight: Math.round(rect.right), viewportWidth: vw,
        });
      }
      if (el.shadowRoot) walk(el.shadowRoot, scroller);
      walk(el, scroller);
    }
  };
  walk(document.body, false);

  return JSON.stringify({
    width: vw, height: window.innerHeight,
    layoutMode: shell?.getAttribute('data-layout-mode') ?? null,
    navChrome: shell?.getAttribute('data-nav-chrome') ?? null,
    sideNavLayout: nav?.getAttribute('layout') ?? null,
    horizontalOverflowPx: docOverflow,
    violations: violations.slice(0, 12),
    ok: docOverflow <= 1 && violations.length === 0,
  });
})()`;
