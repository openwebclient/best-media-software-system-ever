import { transformAppShellHtml } from '@build-once-spa/runtime-base-path';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const INDEX_HTML_PATH = path.join(REPO_ROOT, 'public', 'index.html');

function extractCssRuleBlock(html: string, selectorPattern: RegExp): string {
  const match = selectorPattern.exec(html);
  assert.ok(match?.[0], `Expected CSS rule matching ${selectorPattern.source}`);
  return match[0];
}

function extractBalancedAtRule(html: string, headerPattern: RegExp): string {
  const match = headerPattern.exec(html);
  assert.ok(match, `Expected CSS at-rule matching ${headerPattern.source}`);
  const openIdx = html.indexOf('{', match.index);
  assert.ok(openIdx !== -1, 'Expected opening brace for CSS at-rule');
  let depth = 0;
  for (let i = openIdx; i < html.length; i++) {
    if (html[i] === '{') depth += 1;
    else if (html[i] === '}') {
      depth -= 1;
      if (depth === 0) return html.slice(match.index, i + 1);
    }
  }
  assert.fail(`Unclosed CSS at-rule matching ${headerPattern.source}`);
}

function parseAnimationDelayMs(cssBlock: string): number {
  const explicitDelay = /animation-delay\s*:\s*(\d+(?:\.\d+)?)(ms|s)\b/i.exec(cssBlock);
  if (explicitDelay?.[1] && explicitDelay[2]) {
    const value = Number(explicitDelay[1]);
    return explicitDelay[2].toLowerCase() === 's' ? value * 1000 : value;
  }
  const shorthandDelay = /animation\s*:[^;]*?\b(\d+(?:\.\d+)?)(ms|s)\s+(\d+(?:\.\d+)?)(ms|s)/i.exec(cssBlock);
  if (shorthandDelay?.[3] && shorthandDelay[4]) {
    const value = Number(shorthandDelay[3]);
    return shorthandDelay[4].toLowerCase() === 's' ? value * 1000 : value;
  }
  assert.fail('Expected boot shell CSS to declare an animation delay >= 150ms');
}

/**
 * Verifies that an HTML boot document eliminates the instantaneous raw loading flash
 * (`Loading OpenClient Media...`), delays any boot shell indicator by >= 150ms (`180ms`),
 * preserves dark/light zero-FOUC theme tokens and `prefers-reduced-motion`, and contains
 * undefined `sbc-*` Web Components until custom element registration completes.
 */
export function assertZeroFlashBootHtml(html: string): void {
  assert.equal(
    /Loading OpenClient Media\.\.\./i.test(html),
    false,
    'HTML must not contain raw "Loading OpenClient Media..." text inside #app at t = 0',
  );

  const appOpenMatch = /<div\b[^>]*\bid=["']app["'][^>]*>/i.exec(html);
  assert.ok(appOpenMatch, 'Expected <div id="app"> root container');
  const afterApp = html.slice(appOpenMatch.index + appOpenMatch[0].length);
  assert.equal(
    /^\s*Loading\b/i.test(afterApp),
    false,
    'Expected #app not to begin with raw "Loading..." text at t = 0',
  );
  assert.match(
    afterApp,
    /^\s*<div\b[^>]*\bclass=["'][^"']*\bbuild-once-boot-shell\b[^"']*["'][^>]*\bdata-boot-shell\b/i,
    'Expected #app to render .build-once-boot-shell[data-boot-shell] container',
  );

  assert.match(html, /<style\b[^>]*\bid=["']build-once-app-shell-css["']/i, 'Expected build-once-app-shell-css style tag');
  assert.match(html, /@keyframes\s+buildOnceBootReveal\b/, 'Expected @keyframes buildOnceBootReveal definition');
  const bootShellRule = extractCssRuleBlock(html, /\[data-boot-shell\]\s*\{[^}]*\}/);
  assert.match(bootShellRule, /\bopacity\s*:\s*0\s*;/, 'Expected [data-boot-shell] to start at opacity: 0 at t = 0');
  assert.match(bootShellRule, /\bbuildOnceBootReveal\b/, 'Expected [data-boot-shell] to reference buildOnceBootReveal keyframes');
  assert.match(
    bootShellRule,
    /(?:animation-fill-mode\s*:\s*forwards|animation\s*:[^;]*\bforwards\b)/i,
    'Expected [data-boot-shell] to preserve opacity: 1 via animation-fill-mode: forwards',
  );
  const delayMs = parseAnimationDelayMs(bootShellRule);
  assert.ok(delayMs >= 150, `Expected [data-boot-shell] animation delay >= 150ms, got ${delayMs}ms`);

  assert.match(
    html,
    /--sbc-canvas\b/,
    'Expected composed shell styles to bind to --sbc-canvas theme token',
  );
  assert.match(
    html,
    /--sbc-text\b/,
    'Expected boot shell styles to bind to --sbc-text theme token',
  );

  const initScriptIdx = html.indexOf("localStorage.getItem('openclient-theme')");
  const styleIdx = html.indexOf('<style>');
  assert.ok(initScriptIdx > 0 && styleIdx > initScriptIdx, 'Expected synchronous theme init script before <style>');
  assert.match(html, /:root\[data-theme="light"\]/, 'Expected light theme token block');

  const reducedMotionBlock = extractBalancedAtRule(html, /@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/i);
  assert.match(
    reducedMotionBlock,
    /\[data-boot-shell\]/,
    'Expected @media (prefers-reduced-motion: reduce) to safely handle [data-boot-shell] visibility',
  );

  for (const tag of ['sbc-side-nav', 'sbc-hero-carousel', 'sbc-carousel']) {
    assert.match(
      html,
      new RegExp(`${tag}:not\\(:defined\\)`),
      `Expected :not(:defined) FOUC containment for ${tag}`,
    );
  }
  assert.match(
    html,
    /:not\(:defined\)[\s\S]*?visibility\s*:\s*hidden/i,
    'Expected :not(:defined) rule to enforce visibility: hidden before upgrade',
  );

  assert.match(html, /rel\s*=\s*['"]modulepreload['"]/, 'Expected modulepreload hint for browserEntry bundle');
}

describe('[Issue #421] Zero-Flash Boot Shell Regression', () => {
  it('rejects pre-fix raw "Loading OpenClient Media..." markup inside #app', () => {
    const preFixSnippet = [
      '<!doctype html><html><head>',
      "<script>localStorage.getItem('openclient-theme');</script>",
      '<style>:root[data-theme="light"]{--sbc-canvas:#f8fafc;--sbc-text:#0f172a;}</style>',
      '</head><body>',
      '<div id="app">Loading OpenClient Media...</div>',
      '</body></html>',
    ].join('\n');

    assert.throws(() => assertZeroFlashBootHtml(preFixSnippet), /Loading OpenClient Media/);
  });

  it('rejects a boot shell whose reveal delay is below 150ms or lacks :not(:defined) containment', () => {
    const instantRevealHtml = [
      '<!doctype html><html><head>',
      "<script>localStorage.getItem('openclient-theme');</script>",
      '<style id="build-once-app-shell-css">',
      ':root[data-theme="light"]{--sbc-canvas:#f8fafc;--sbc-text:#0f172a;}',
      '@keyframes buildOnceBootReveal { from { opacity: 0; } to { opacity: 1; } }',
      '[data-boot-shell] { opacity: 0; background: var(--sbc-canvas, #0b0c10); color: var(--sbc-text, #f5f7fa); animation: buildOnceBootReveal 100ms ease 50ms forwards; }',
      '@media (prefers-reduced-motion: reduce) { [data-boot-shell] { animation: buildOnceBootReveal 0.01ms linear 180ms forwards !important; } }',
      '</style>',
      '</head><body>',
      '<div id="app"><div class="build-once-boot-shell" data-boot-shell>OpenClient Media</div></div>',
      '</body></html>',
    ].join('\n');

    assert.throws(() => assertZeroFlashBootHtml(instantRevealHtml), /delay >= 150ms/);
  });

  it('delegates delayed 180ms boot shell CSS/markup to transformAppShellHtml without hand-written inline boot shell rules', async () => {
    const rawHtml = await fs.readFile(INDEX_HTML_PATH, 'utf8');
    assert.equal(/bmsse-boot-shell|bmsseBootReveal/.test(rawHtml), false, 'public/index.html must not duplicate hand-written boot-shell CSS/markup');
    const transformed = transformAppShellHtml(rawHtml, {
      mode: 'delayed',
      delayMs: 180,
      rootSelector: '#app',
      label: 'OpenClient Media',
      accentColor: '#e50914',
    });
    assertZeroFlashBootHtml(transformed);
  });
});
