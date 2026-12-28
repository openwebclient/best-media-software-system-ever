import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-contract';
import type { TelemetryEnvelope } from '@openwebclient/core';
import type { ComposerApp } from "#types";
import {
  assertRecord,
  assertString,
  createTargetConfigFixture,
  requireMediaRef,
} from "#test-fixtures";
import { createMediaApp } from "#app/createMediaApp";

describe('Account, Profile, Auth, Privacy, Plan & Admin Actions', () => {
  let events: TelemetryEnvelope[];
  let app: ComposerApp;

  beforeEach(async () => {
    events = [];
    app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      telemetrySinks: [(ev) => events.push(ev)],
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/' } },
    });
    await app.boot();
  });

  const eventNames = () => events.map((e) => e.eventName);

  describe('profile management and maturity PIN', () => {
    it('should upsert, select (resetting maturity unlock), and remove profiles while updating telemetry', async () => {
      app.verifyMaturityPin('1234');
      assert.equal(app.store.getState()['maturityUnlocked'], true);

      const created = await app.upsertProfile({ id: 'p-guest', name: 'Guest', isKids: false });
      assert.equal(created.id, 'p-guest');
      const afterUpsert = app.store.getState();
      assert.ok(afterUpsert.profiles.items.some((p) => p['id'] === 'p-guest'));

      await app.selectProfile('p-guest');
      const afterSelect = app.store.getState();
      assert.equal(afterSelect.profiles.activeProfileId, 'p-guest');
      assert.equal(afterSelect.maturityUnlocked, false);
      assert.equal(app.telemetry.getContext()['activeProfileId'], 'p-guest');

      const remaining = await app.removeProfile('p-guest');
      assert.equal(remaining.some((p) => p.id === 'p-guest'), false);
      assert.ok(eventNames().includes('profile:upsert'));
      assert.ok(eventNames().includes('profile:select'));
      assert.ok(eventNames().includes('profile:remove'));
    });

    it('should reject invalid maturity PINs and unlock on valid 4-digit non-zero PIN', () => {
      assert.equal(app.verifyMaturityPin('').verified, false);
      assert.equal(app.verifyMaturityPin('0000').verified, false);
      assert.equal(app.verifyMaturityPin('12ab').verified, false);
      const lockedState = app.store.getState();
      assert.equal(lockedState.maturityUnlocked, false);

      assert.equal(app.verifyMaturityPin('2468').verified, true);
      const unlockedState = app.store.getState();
      assert.equal(unlockedState.maturityUnlocked, true);
    });
  });

  describe('submitAuth', () => {
    it('should complete quick-connect authentication using initiateQuickConnect and pollQuickConnect', async () => {
      const res = assertRecord(await app.submitAuth({ mode: 'quick-connect', code: 'QC-99' }));
      assert.equal(res['ok'], true);
      const state = app.store.getState();
      assert.equal(state.session.authenticated, true);
      assert.ok(eventNames().includes('auth:login_success'));
    });

    it('should fall back to default quick-connect session when pollQuickConnect is not implemented', async () => {
      app.backend.auth.initiateQuickConnect = async () => ({ secret: 'sec-1', code: '123456' });
      Reflect.deleteProperty(app.backend.auth, 'pollQuickConnect');

      const res = assertRecord(await app.submitAuth({ mode: 'quick-connect' }));
      assert.equal(res['ok'], true);
      const state = app.store.getState();
      assert.equal(state.session.user?.['name'], 'QuickConnect User');
    });

    it('should report auth:login_failure and push a notification when backend authentication throws', async () => {
      app.backend.auth.signInWithPassword = async () => {
        throw new Error('Invalid credentials');
      };

      const res = assertRecord(await app.submitAuth({ mode: 'email', email: 'bad@example.com', password: 'wrong' }));
      assert.equal(res['ok'], false);
      assert.ok(eventNames().includes('auth:login_failure'));
      const state = app.store.getState();
      assert.ok(
        state.notifications.some((n) => String(n['message'] ?? '').includes('Invalid credentials')),
      );
    });

    it('should handle non-Error thrown values in submitAuth failure path', async () => {
      app.backend.auth.signInWithPassword = async () => {
        throw 'locked-out';
      };

      const res = assertRecord(await app.submitAuth({ mode: 'email' }));
      assert.equal(res['ok'], false);
      const state = app.store.getState();
      assert.ok(
        state.notifications.some((n) => String(n['message'] ?? '').includes('locked-out')),
      );
    });
  });

  describe('privacy and plan actions', () => {
    it('should update selectedPlanId, toggle Do-Not-Sell both enabled and disabled, and clear watch/search history', async () => {
      app.selectPlan('ultra-4k');
      assert.equal(app.store.getState()['selectedPlanId'], 'ultra-4k');

      assert.deepEqual(app.setDoNotSell(), { doNotSell: true });
      const enabledState = app.store.getState();
      assert.equal(enabledState.privacy.doNotSell, true);
      assert.ok(enabledState.notifications.some((n) => String(n['message'] ?? '').includes('enabled')));

      assert.deepEqual(app.setDoNotSell(false), { doNotSell: false });
      const disabledState = app.store.getState();
      assert.equal(disabledState.privacy.doNotSell, false);
      assert.ok(disabledState.notifications.some((n) => String(n['message'] ?? '').includes('disabled')));

      await app.searchCatalog('Action');
      app.clearSearchHistory();
      const clearedSearchState = app.store.getState();
      assert.equal(clearedSearchState.catalog.query, '');
      assert.deepEqual(clearedSearchState.catalog.searchResults, []);

      await app.clearWatchHistory();
      const clearedHistoryState = app.store.getState();
      assert.deepEqual(clearedHistoryState.watchHistory, []);
    });
  });

  describe('user, DVR, admin, and locale actions', () => {
    it('should toggle watchlist items, schedule/cancel DVR timers, trigger library scan, and switch RTL/LTR locales', async () => {
      const initialState = app.store.getState();
      const hero = requireMediaRef(initialState.catalog.hero);
      await app.toggleWatchlist(hero);
      await app.toggleWatchlist(hero);

      const timer = assertRecord(await app.scheduleRecording({ programId: 'pr-1', channelId: 'ch-1', name: 'News' }));
      const timerId = assertString(timer['id']);
      assert.ok(timerId);
      await app.cancelRecording(timerId);
      await app.triggerLibraryScan();

      const rtl = app.setLocale('ar-SA');
      assert.equal(rtl.dir, 'rtl');
      const rtlState = app.store.getState();
      assert.equal(rtlState.settings.textDirection, 'rtl');

      const ltr = app.setLocale('en-US');
      assert.equal(ltr.dir, 'ltr');
      const ltrState = app.store.getState();
      assert.equal(ltrState.settings.textDirection, 'ltr');
    });
  });
});
