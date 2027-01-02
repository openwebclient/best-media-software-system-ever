import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import { selectCatalogFromStore, selectStoreState } from '#selectors';
import { createMediaApp } from '#app/createMediaApp';
import { assertRecord, assertString, createTargetConfigFixture, requireHeroId } from '#test-fixtures';
import type { ComposerApp } from '#types';
import { bindEcosystemEvents } from '../bindEcosystemEvents.ts';
import { createEventBinder } from '../eventBinder.ts';

function createMockRoot() {
  const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
  return {
    listeners,
    addEventListener(type: string, fn: EventListenerOrEventListenerObject | null) {
      if (!fn) return;
      const set = listeners.get(type) ?? new Set<EventListenerOrEventListenerObject>();
      set.add(fn);
      listeners.set(type, set);
    },
    removeEventListener(type: string, fn: EventListenerOrEventListenerObject | null) {
      if (fn) listeners.get(type)?.delete(fn);
    },
    dispatchEvent: () => true,
    async dispatch(type: string, detail: Record<string, unknown> = {}) {
      const ev = new CustomEvent(type, { detail });
      for (const fn of listeners.get(type) ?? []) {
        if (typeof fn === 'function') await fn(ev);
        else await fn.handleEvent(ev);
      }
    },
  };
}

describe('bindEcosystemEvents', () => {
  it('should handle Live TV, SyncPlay, audio, downloads, cast, profiles, billing, and consumer-web events and unbind cleanly', async () => {
    const tracked: string[] = [];
    let exitCalled = false;
    const baseApp = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      telemetrySinks: [(ev) => tracked.push(ev.eventName)],
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/' } },
    });
    await baseApp.boot();

    const app: ComposerApp = {
      ...baseApp,
      deviceContext: { ...baseApp.deviceContext, exitAppCallback: () => { exitCalled = true; return { exited: true, reason: 'test' }; } },
    };
    const root = createMockRoot();
    let renders = 0;
    const binder = createEventBinder(root, () => { renders += 1; });
    bindEcosystemEvents(app, root, binder.on, () => { renders += 1; });

    const heroId = requireHeroId(selectCatalogFromStore(app.store).hero);
    const timer = assertRecord(await app.scheduleRecording({ programId: 'p1', channelId: 'ch1', name: 'Live' }));

    await root.dispatch('sbc-livetv-action', { action: 'tune', channelId: heroId });
    await root.dispatch('sbc-livetv-action', { action: 'record', programId: 'p2', channelId: 'ch1', name: 'Late' });
    await root.dispatch('sbc-livetv-action', { action: 'cancel-timer', timerId: assertString(timer['id']) });

    await root.dispatch('sbc-syncplay-action', { action: 'create' });
    const groupId = app.syncPlay.getState().groups?.[0]?.id || 'grp-1';
    await root.dispatch('sbc-syncplay-action', { action: 'join', groupId });
    await root.dispatch('sbc-syncplay-action', { action: 'play' });
    await root.dispatch('sbc-syncplay-action', { action: 'pause' });
    await root.dispatch('sbc-syncplay-action', { action: 'leave' });

    for (const command of ['toggle-play', 'next', 'prev', 'shuffle', 'repeat']) {
      await root.dispatch('sbc-audio-action', { command });
    }
    await root.dispatch('sbc-download-action', { action: 'remove', itemId: heroId });

    const castSessionId = app.cast.getState().sessions?.[0]?.['id'] || 'cast-1';
    await root.dispatch('sbc-cast-action', { action: 'select', sessionId: castSessionId });
    await root.dispatch('sbc-cast-action', { action: 'command', sessionId: castSessionId, command: 'pause' });

    await root.dispatch('sbc-admin-action', { action: 'refresh-library' });
    await root.dispatch('sbc-profile-manage', { action: 'create', profile: { id: 'p-new', name: 'New' } });
    await root.dispatch('sbc-profile-manage', { action: 'select', profileId: 'p-new' });
    await root.dispatch('sbc-profile-manage', { action: 'remove', profileId: 'p-new' });
    await root.dispatch('sbc-pin-verify', { pin: '2468' });
    assert.equal(selectStoreState(app.store).maturityUnlocked, true);
    await root.dispatch('sbc-auth-submit', { mode: 'email', email: 'user@example.com', password: 'pw' });
    await root.dispatch('sbc-plan-select', { planId: 'pro' });
    assert.equal(selectStoreState(app.store).selectedPlanId, 'pro');

    app.deepLinks.capture('/player/item-1?t=45');
    await root.dispatch('sbc-compliance-action', { kind: 'tos', action: 'accept-tos', tosVersion: '2026-01' });
    assert.equal(app.router.getCurrent().path, '/player/item-1');
    assert.equal(app.router.getCurrent().query['t'], '45');
    await root.dispatch('sbc-compliance-action', { kind: 'session-expired', action: 'reauthenticate' });
    assert.equal(app.router.getCurrent().path, '/settings');
    assert.equal(app.router.getCurrent().query['tab'], 'servers');
    assert.equal(app.router.getCurrent().query['reauth'], '1');
    await root.dispatch('sbc-compliance-action', { kind: 'force-update', action: 'exit-app' });
    assert.equal(exitCalled, true);

    await root.dispatch('sbc-onboarding-action', { action: 'complete' });
    await root.dispatch('sbc-iap-checkout', { planId: 'premium', trialDays: 14 });
    await root.dispatch('sbc-iap-restore', {});
    await app.upsertProfile({ id: 'p-del', name: 'Delete Me' });
    await root.dispatch('sbc-profile-customize', { action: 'delete', profileId: 'p-del' });
    await root.dispatch('sbc-profile-customize', { action: 'welcome-complete' });
    await root.dispatch('sbc-calendar-action', { action: 'remind', itemId: 'sim-1' });
    await root.dispatch('sbc-catalog-filter', { audio: 'sub', mediaType: 'series' });
    await root.dispatch('sbc-custom-list-action', { action: 'create', name: 'Favorites' });
    await root.dispatch('sbc-community-action', { action: 'post', itemId: 'item-1', rating: 5 });
    await root.dispatch('sbc-trailer-preview', { action: 'start', itemId: 'item-1', muted: true });
    await root.dispatch('sbc-account-migration', { action: 'sso', provider: 'apple' });

    for (const ev of [
      'livetv:tune', 'syncplay:create', 'audio:command', 'downloads:remove', 'cast:command',
      'compliance:action', 'onboarding:action', 'billing:iap_checkout', 'billing:iap_restore',
      'profile:customize', 'calendar:action', 'catalog:filter', 'lists:action',
      'community:action', 'trailer:preview', 'account:migration',
    ]) {
      assert.ok(tracked.includes(ev), `missing event: ${ev}`);
    }
    assert.ok(renders > 10);

    binder.unbind();
    for (const set of root.listeners.values()) assert.equal(set.size, 0);
  });
});
