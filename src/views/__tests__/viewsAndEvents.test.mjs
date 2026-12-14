import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from 'shared-browser-client-components';
import { createTargetConfigFixture } from '../../__tests__/fixtures.mjs';
import { createMediaApp } from '../../createMediaApp.ts';
import { bindViewEvents } from '../bindViewEvents.ts';
import { renderActiveView } from '../renderActiveView.ts';
import { VIEW_RENDERERS } from '../renderers/index.ts';

function createMockEventTarget() {
  const listeners = new Map();
  return {
    listeners,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    async dispatch(type, detail = {}) {
      for (const fn of listeners.get(type) || []) {
        await fn({ type, detail });
      }
    },
  };
}

describe('Views, Renderers & Symmetric Event Wiring', () => {
  let app;
  let tracked;

  beforeEach(async () => {
    tracked = [];
    app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      telemetrySinks: [(ev) => tracked.push(ev.eventName)],
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/' } },
    });
    await app.boot();
  });

  it('registers a renderer for every non-player route including /history', () => {
    for (const viewName of [
      'home',
      'browse',
      'libraries',
      'details',
      'end-slate',
      'live-tv',
      'live-countdown',
      'syncplay',
      'downloads',
      'cast',
      'search',
      'watchlist',
      'history',
      'profiles',
      'plans',
      'settings',
      'admin',
      'auth',
    ]) {
      assert.equal(typeof VIEW_RENDERERS[viewName], 'function', `missing renderer for ${viewName}`);
    }
  });

  it('calls app.stopPlayback() when navigating away from the player view', () => {
    let stopCalls = 0;
    const origStop = app.stopPlayback;
    const fakeApp = { ...app, stopPlayback: () => { stopCalls += 1; } };
    const appended = [];
    const viewHost = { innerHTML: '', appendChild: (el) => appended.push(el) };
    const playerContext = { el: { fake: true }, loadedStreamUrl: 'https://cdn/a.mpd' };

    globalThis.document = {
      createElement: (tag) => ({ tagName: tag.toUpperCase() }),
    };
    try {
      renderActiveView({
        app: fakeApp,
        view: 'history',
        route: { path: '/history' },
        state: app.store.getState(),
        viewHost,
        playerContext,
      });
    } finally {
      delete globalThis.document;
    }

    assert.equal(stopCalls, 1);
    assert.equal(playerContext.el, null);
    assert.equal(appended[0].tagName, 'SBC-CAROUSEL');
    assert.ok(origStop);
  });

  it('wires all sbc-* events with telemetry and removes every listener cleanly on unbind()', async () => {
    const root = createMockEventTarget();
    let renderCount = 0;
    const unbind = bindViewEvents(app, root, () => {
      renderCount += 1;
    });

    const hero = app.store.getState().catalog.hero;
    await root.dispatch('sbc-details-action', { action: 'download', item: hero });
    await root.dispatch('sbc-plan-select', { planId: 'standard' });
    await root.dispatch('sbc-pin-verify', { pin: '1234' });
    await root.dispatch('sbc-privacy-action', { action: 'clear-search-history' });
    await root.dispatch('sbc-privacy-action', { action: 'do-not-sell' });
    await root.dispatch('sbc-setting-change', { key: 'closedCaptions', value: true });
    await root.dispatch('sbc-subtitle-style-change', { fontSize: 'large' });
    await root.dispatch('sbc-error-recovery', { action: 'home' });

    assert.ok(renderCount >= 6);
    assert.ok(tracked.includes('downloads:queue'));
    assert.ok(tracked.includes('paywall:plan_select'));
    assert.ok(tracked.includes('profile:pin_verify'));
    assert.ok(tracked.includes('privacy:clear_search_history'));
    assert.ok(tracked.includes('privacy:do_not_sell'));
    assert.ok(tracked.includes('settings:change'));
    assert.ok(tracked.includes('settings:subtitle_style_change'));
    assert.ok(tracked.includes('error:recovery'));

    unbind();
    for (const set of root.listeners.values()) {
      assert.equal(set.size, 0, 'Expected all DOM listeners to be removed on unbind()');
    }
  });

  it('routes VOD playback end to /end-slate, handles end-slate actions, and auto-exits ended live streams', async () => {
    const root = createMockEventTarget();
    const unbind = bindViewEvents(app, root, () => {});

    const hero = app.store.getState().catalog.hero;
    await app.playItem(hero.id);
    await root.dispatch('sbc-player-ended', {});
    assert.equal(app.router.getCurrent().path, '/end-slate');
    assert.equal(app.router.getCurrent().matched?.view, 'end-slate');

    await root.dispatch('sbc-endslate-action', { action: 'back' });
    assert.equal(app.router.getCurrent().path, '/');
    assert.equal(app.router.getCurrent().matched?.view, 'home');

    await root.dispatch('sbc-live-ended', { reason: 'broadcast-complete' });
    assert.equal(app.router.getCurrent().path, '/live-tv');
    assert.equal(app.router.getCurrent().matched?.view, 'live-tv');
    assert.ok(app.store.getState().notifications.some((n) => n.message.includes('Live broadcast ended')));

    unbind();
  });
});
