import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  createInMemoryBackendAdapter,
  type SbcVideoPlayer,
} from 'shared-browser-client-components';
import type { ComposerApp } from '../../types.ts';
import {
  createTargetConfigFixture,
  isRecord,
  requireHeroId,
} from '../../__tests__/fixtures.ts';
import { createMediaApp } from '../../createMediaApp.ts';
import { bindViewEvents } from '../bindViewEvents.ts';
import { renderActiveView, type PlayerMountContext } from '../renderActiveView.ts';
import { VIEW_RENDERERS } from '../renderers/index.ts';

interface MockEventTarget extends EventTarget {
  listeners: Map<string, Set<EventListenerOrEventListenerObject>>;
  dispatch(type: string, detail?: Record<string, unknown>): Promise<void>;
}

function isHtmlElement(value: unknown): value is HTMLElement {
  return isRecord(value) && typeof value['appendChild'] === 'function';
}

function asHtmlElement(el: object): HTMLElement {
  if (!isHtmlElement(el)) throw new TypeError('Expected mock HTMLElement');
  return el;
}

function isVideoPlayerLike(value: unknown): value is SbcVideoPlayer {
  return isRecord(value);
}

function asVideoPlayer(el: object): SbcVideoPlayer {
  if (!isVideoPlayerLike(el)) throw new TypeError('Expected mock SbcVideoPlayer');
  return el;
}

function createMockEventTarget(): MockEventTarget {
  const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
  return {
    listeners,
    addEventListener(type: string, fn: EventListenerOrEventListenerObject | null) {
      if (!fn) return;
      const existing = listeners.get(type) ?? new Set<EventListenerOrEventListenerObject>();
      existing.add(fn);
      listeners.set(type, existing);
    },
    removeEventListener(type: string, fn: EventListenerOrEventListenerObject | null) {
      if (!fn) return;
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent(_event: Event) {
      return true;
    },
    async dispatch(type: string, detail: Record<string, unknown> = {}) {
      const event = new CustomEvent(type, { detail });
      for (const fn of listeners.get(type) ?? []) {
        if (typeof fn === 'function') {
          await fn(event);
        } else {
          await fn.handleEvent(event);
        }
      }
    },
  };
}

describe('Views, Renderers & Symmetric Event Wiring', () => {
  let app: ComposerApp;
  let tracked: string[];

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
      'calendar',
      'lists',
      'community',
      'watchlist',
      'history',
      'profiles',
      'profile-customize',
      'plans',
      'settings',
      'admin',
      'music',
      'books',
      'photos',
      'servers',
      'wizard',
      'metadata',
      'auth',
      'migration',
      'soft-register',
      'tos',
      'force-update',
      'session-expired',
      'onboarding',
    ]) {
      assert.equal(typeof VIEW_RENDERERS[viewName], 'function', `missing renderer for ${viewName}`);
    }
  });

  it('calls app.stopPlayback() when navigating away from the player view', () => {
    let stopCalls = 0;
    const origStop = app.stopPlayback;
    const fakeApp: ComposerApp = {
      ...app,
      stopPlayback: async () => {
        stopCalls += 1;
        return { status: 'idle' };
      },
    };
    const appended: Array<{ tagName: string }> = [];
    const viewHost = {
      innerHTML: '',
      appendChild: (el: { tagName: string }) => {
        appended.push(el);
        return el;
      },
    };
    const playerContext: PlayerMountContext = {
      el: asVideoPlayer({ fake: true }),
      loadedStreamUrl: 'https://cdn/a.mpd',
    };

    Reflect.set(globalThis, 'document', {
      createElement: (tag: string) => ({ tagName: tag.toUpperCase() }),
    });
    try {
      renderActiveView({
        app: fakeApp,
        view: 'history',
        route: { path: '/history', params: {}, query: {}, matched: null },
        state: app.store.getState(),
        viewHost: asHtmlElement(viewHost),
        playerContext,
      });
    } finally {
      Reflect.deleteProperty(globalThis, 'document');
    }

    assert.equal(stopCalls, 1);
    assert.equal(playerContext.el, null);
    assert.ok(appended.some((el) => el.tagName === 'SBC-CAROUSEL'));
    assert.ok(origStop);
  });

  it('wires all sbc-* events with telemetry and removes every listener cleanly on unbind()', async () => {
    const root = createMockEventTarget();
    let renderCount = 0;
    const unbind = bindViewEvents(app, root, () => {
      renderCount += 1;
    });

    const state = app.store.getState();
    const hero = state.catalog.hero;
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

    const initialState = app.store.getState();
    const heroId = requireHeroId(initialState.catalog.hero);
    await app.playItem(heroId);
    await root.dispatch('sbc-player-ended', {});
    assert.equal(app.router.getCurrent().path, '/end-slate');
    assert.equal(app.router.getCurrent().matched?.view, 'end-slate');

    await root.dispatch('sbc-endslate-action', { action: 'back' });
    assert.equal(app.router.getCurrent().path, '/');
    assert.equal(app.router.getCurrent().matched?.view, 'home');

    await root.dispatch('sbc-live-ended', { reason: 'broadcast-complete' });
    assert.equal(app.router.getCurrent().path, '/live-tv');
    assert.equal(app.router.getCurrent().matched?.view, 'live-tv');
    const afterState = app.store.getState();
    assert.ok(afterState.notifications.some((n) => String(n['message'] ?? '').includes('Live broadcast ended')));

    unbind();
  });

  it('handles P1 compliance TOS resume, onboarding completion, OEM IAP checkout, and profile customization', async () => {
    const root = createMockEventTarget();
    const unbind = bindViewEvents(app, root, () => {});

    app.deepLinks.capture('/watch/item-1?t=45');
    await root.dispatch('sbc-compliance-action', { kind: 'tos', action: 'accept-tos', tosVersion: '2026-01' });
    assert.equal(app.router.getCurrent().path, '/watch/item-1');
    assert.equal(app.router.getCurrent().query['t'], '45');

    await root.dispatch('sbc-compliance-action', { kind: 'session-expired', action: 'reauthenticate' });
    assert.equal(app.router.getCurrent().path, '/auth');

    await root.dispatch('sbc-onboarding-action', { action: 'complete' });
    assert.equal(app.router.getCurrent().path, '/');

    await root.dispatch('sbc-iap-checkout', { planId: 'premium', trialDays: 14 });
    await root.dispatch('sbc-iap-restore', {});
    await root.dispatch('sbc-profile-customize', { action: 'save', profileId: 'p1', avatarId: 'avatar-nova' });

    assert.ok(tracked.includes('compliance:action'));
    assert.ok(tracked.includes('onboarding:action'));
    assert.ok(tracked.includes('billing:iap_checkout'));
    assert.ok(tracked.includes('billing:iap_restore'));
    assert.ok(tracked.includes('profile:customize'));

    unbind();
    for (const set of root.listeners.values()) {
      assert.equal(set.size, 0, 'Expected all P1 DOM listeners to be removed on unbind()');
    }
  });

  it('wires Jellyfin-parity view events (music, reader, photos, admin console, wizard, servers, metadata) with clean unbind()', async () => {
    const root = createMockEventTarget();
    const unbind = bindViewEvents(app, root, () => {});

    await root.dispatch('sbc-music-action', { action: 'instant-mix', trackId: 'track-1' });
    await root.dispatch('sbc-reader-progress', { page: 2, pct: 50 });
    await root.dispatch('sbc-photo-action', { action: 'slideshow', active: true });
    await root.dispatch('sbc-admin-console-action', { action: 'refresh-library' });
    await root.dispatch('sbc-wizard-complete', { locale: 'en-US' });
    await root.dispatch('sbc-server-action', { action: 'connect', serverId: 'srv-1' });
    await root.dispatch('sbc-metadata-action', { action: 'save', id: 'item-1' });

    assert.ok(tracked.includes('music:action'));
    assert.ok(tracked.includes('reader:progress'));
    assert.ok(tracked.includes('photos:action'));
    assert.ok(tracked.includes('admin:console_action'));
    assert.ok(tracked.includes('wizard:complete'));
    assert.ok(tracked.includes('servers:action'));
    assert.ok(tracked.includes('metadata:action'));

    unbind();
    for (const set of root.listeners.values()) {
      assert.equal(set.size, 0, 'Expected all Jellyfin-parity DOM listeners to be removed on unbind()');
    }
  });

  it('wires consumer-web & account migration events (calendar, filter, lists, community, trailer, migration) with clean unbind()', async () => {
    const root = createMockEventTarget();
    const unbind = bindViewEvents(app, root, () => {});

    await root.dispatch('sbc-calendar-action', { action: 'remind', itemId: 'sim-1' });
    await root.dispatch('sbc-catalog-filter', { audio: 'sub', mediaType: 'series', season: 'winter' });
    await root.dispatch('sbc-custom-list-action', { action: 'create', name: 'Favorites' });
    await root.dispatch('sbc-community-action', { action: 'post', itemId: 'item-1', rating: 5 });
    await root.dispatch('sbc-trailer-preview', { action: 'start', itemId: 'item-1', muted: true });
    await root.dispatch('sbc-account-migration', { action: 'sso', provider: 'apple' });

    assert.ok(tracked.includes('calendar:action'));
    assert.ok(tracked.includes('catalog:filter'));
    assert.ok(tracked.includes('lists:action'));
    assert.ok(tracked.includes('community:action'));
    assert.ok(tracked.includes('trailer:preview'));
    assert.ok(tracked.includes('account:migration'));

    unbind();
    for (const set of root.listeners.values()) {
      assert.equal(set.size, 0, 'Expected all consumer-web DOM listeners to be removed on unbind()');
    }
  });
});
