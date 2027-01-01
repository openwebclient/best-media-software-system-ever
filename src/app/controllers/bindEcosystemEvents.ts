import { DEFAULT_LIVE_CHANNELS } from '@openwebclient/backend-mock';
import type { ProfileRecord } from '@openwebclient/data-types';
import { selectLiveTvFromStore } from '#selectors';
import { NAV_ACTION, type ComposerApp } from '#types';
import { isRecord, readOptString } from '#utils';
import { createFeedbackRunner, focusViewContainer, runFeedbackAction } from '../../components/actionFeedback.ts';
import { bindJellyfinEvents } from './bindJellyfinEvents.ts';
import { createBinderActions, postSw, runLibraryScanFeedback, type EventBinder } from './eventBinder.ts';

const AUDIO_METHODS: Readonly<Record<string, 'togglePlay' | 'next' | 'prev' | 'toggleShuffle' | 'cycleRepeat'>> = {
  'toggle-play': 'togglePlay', next: 'next', prev: 'prev', shuffle: 'toggleShuffle', repeat: 'cycleRepeat',
};

export const bindEcosystemEvents = (app: ComposerApp, rootContainer: EventTarget, on: EventBinder['on'], renderView: () => void): void => {
  const { tr, nav, notify } = createBinderActions(app);
  const pending = new Set<string>();
  const runFb = createFeedbackRunner(pending, rootContainer, renderView);
  const fbErr = (event: string, prefix: string, extra?: Record<string, unknown>) => (error: string): void => {
    tr(event, { ...extra, error });
    notify(`${prefix}: ${error}`);
  };
  const resume = (extra: Record<string, boolean> = {}): void => { if (!app.deepLinks.applyToRouter(app.router, extra)) nav('/'); };

  on<{ action?: string; channelId?: string; streamUrl?: string; programId?: string; timerId?: string; name?: string }>('sbc-livetv-action', async (d) => {
    const a = d.action;
    if (a === 'record') {
      return runFb(`livetv:record:${d.programId ?? ''}:${d.channelId ?? ''}`, { tag: 'sbc-live-tv-guide', selector: 'button[data-action="record"]', ...(d.programId ? { matchAttr: 'data-program', matchValue: d.programId } : {}) }, 'Scheduling…', async () => { await app.scheduleRecording(d); }, (reason) => { tr('livetv:record_failed', { programId: d.programId ?? null, channelId: d.channelId ?? null, reason }); notify(`Recording failed: ${reason}`); });
    }

    if (a === 'tune') {
      if (d.streamUrl) {
        const title = d.name || d.channelId;
        tr('livetv:tune', { channelId: d.channelId, iptv: true });
        await app.playNetworkUrl(d.streamUrl, { ...(title !== undefined ? { title } : {}), isLive: true });
      } else if (d.channelId) { tr('livetv:tune', d); await app.playItem(d.channelId); }
      else return;
    } else if (a === 'cancel-timer' && d.timerId) await app.cancelRecording(d.timerId);
    else return;

    renderView();
  }, false);

  on<{ action?: string; event?: unknown }>('sbc-live-countdown-action', async (d) => {
    const eventId = readOptString(d.event, 'id');
    if (d.action === NAV_ACTION.BACK) { tr('livetv:countdown_back', { eventId: eventId ?? null }); nav('/live-tv'); notify('Returned to Live TV guide.'); focusViewContainer(rootContainer); return; }
    if (d.action !== 'tune') return;

    const live = selectLiveTvFromStore(app.store), prog = live.programs.find((p) => p.id === eventId);
    const chs: ReadonlyArray<unknown> = live.channels.length > 0 ? live.channels : DEFAULT_LIVE_CHANNELS;
    const exp = readOptString(d.event, 'channelId') ?? readOptString(prog, 'channelId');
    const findCh = (id?: string) => (id ? chs.find((c) => readOptString(c, 'id') === id) : undefined);
    const ch = findCh(exp) ?? findCh(eventId) ?? chs[0];

    const chId = readOptString(ch, 'id') ?? exp, sUrl = readOptString(d.event, 'streamUrl') ?? readOptString(ch, 'streamUrl');
    const title = readOptString(d.event, 'title') ?? readOptString(prog, 'title') ?? readOptString(ch, 'title') ?? 'Live';

    let navOk = false;
    await runFeedbackAction({
      pending, key: `countdown:tune:${eventId ?? chId ?? 'live'}`, rootContainer,
      target: { tag: 'sbc-live-countdown', selector: 'button[data-action="tune"]' }, busyLabel: 'Tuning live…', focus: 'none',
      action: async () => {
        if (chId) { tr('livetv:tune', { channelId: chId, source: 'countdown' }); if (await app.playItem(chId)) navOk = true; }

        if (!navOk && sUrl) {
          tr('livetv:tune', { channelId: chId ?? null, iptv: true, source: 'countdown' });
          const res = await app.playNetworkUrl(sUrl, { title, isLive: true });
          if (isRecord(res) && res['blocked'] === true) { const r = readOptString(res, 'reason') ?? 'unavailable'; tr('livetv:tune_failed', { reason: r }); notify(`Live tune blocked: ${r}.`); }
          else navOk = true;
        }

        if (navOk) notify(`Tuning live: ${title}.`);
        else if (!chId && !sUrl) { tr('livetv:tune_failed', { reason: 'no-playable-channel' }); notify('No channel.'); }
      },
      onError: fbErr('livetv:tune_failed', 'Tune failed'),
    });
    if (navOk) focusViewContainer(rootContainer);
  }, false);

  on<{ action?: string; groupId?: string }>('sbc-syncplay-action', async ({ action, groupId }) => {
    const sp = app.syncPlay;
    if (action === 'create') { await sp.createGroup('Watch Party'); tr('syncplay:create'); }
    else if (action === 'join' && groupId) { await sp.joinGroup(groupId); tr('syncplay:join', { groupId }); }
    else if (action === 'leave') { await sp.leaveGroup(); tr('syncplay:leave'); }
    else if (action === 'play' || action === 'pause') { await sp.sendCommand(action); tr('syncplay:command', { command: action }); }
  }, true);

  on<{ command?: string }>('sbc-audio-action', ({ command }) => { const m = command ? AUDIO_METHODS[command] : undefined; if (m) app.audioQueue[m](); tr('audio:command', { command }); }, true);

  on<{ action?: string; itemId?: string }>('sbc-download-action', (d) => {
    if (d.action !== 'remove' || !d.itemId) return;
    postSw('REMOVE_OFFLINE_MEDIA', app.downloads.list().find((x) => x.id === d.itemId)?.downloadUrl);
    app.downloads.removeDownload(d.itemId); tr('downloads:remove', d);
  }, true);

  on<{ action?: string; sessionId?: string; command?: string }>('sbc-cast-action', async (d) => {
    if (d.action === 'select' && d.sessionId) { app.cast.selectTarget(d.sessionId); tr('cast:select', d); }
    else if (d.action === 'command' && d.command) { await app.cast.sendCommand(d.command); tr('cast:command', d); }
  }, true);

  on<{ action?: string }>('sbc-admin-action', (d) => { if (d.action === 'refresh-library') void runLibraryScanFeedback(app, runFb, tr, notify, 'sbc-admin-dashboard', 'button[data-action="refresh-library"]'); }, false);

  on<{ action?: string; profileId?: string; profile?: ProfileRecord }>('sbc-profile-manage', async ({ action, profileId, profile }) => {
    if (action === 'select' && profileId) await app.selectProfile(profileId);
    else if (action === 'create' && profile?.name) await app.upsertProfile(profile);
    else if (action === 'remove' && profileId) await app.removeProfile(profileId);
  }, true);

  on<{ pin?: string }>('sbc-pin-verify', (d) => { app.verifyMaturityPin(d.pin ?? ''); }, true);
  on<{ mode?: string; email?: string; password?: string; code?: string }>('sbc-auth-submit', (d) => { void app.submitAuth(d); }, true);
  on<{ planId?: string }>('sbc-plan-select', (d) => { if (d.planId) app.selectPlan(d.planId); }, true);
  on<{ action?: string }>('sbc-compliance-action', (d) => {
    tr('compliance:action', d);
    if (d.action === 'accept-tos') resume({ tosRequired: false });
    else if (d.action === 'reauthenticate' || d.action === 'sign-out') nav('/auth');
    else if (d.action === 'exit-app') app.deviceContext.exitAppCallback?.();
  }, true);

  on<{ action?: string }>('sbc-onboarding-action', (d) => { tr('onboarding:action', d); resume(); }, true);

  on<{ planId?: string; trialDays?: number }>('sbc-iap-checkout', async (d) => {
    if (!d.planId) return;
    const r = await app.billing.purchasePlan({ planId: d.planId, trialDays: d.trialDays ?? 0 });
    tr('billing:iap_checkout', { planId: d.planId, provider: r.provider, ok: r.ok });
    notify(r.ok ? `Active (${r.provider})` : `Failed: ${r.errorCode || 'error'}`); renderView();
  });

  on('sbc-iap-restore', async () => {
    await runFb('billing:iap_restore', { tag: 'sbc-paywall-plans', selector: 'button[data-action="restore"]' }, 'Restoring…', async () => {
      const restored = await app.billing.restorePurchases(), count = Array.isArray(restored) ? restored.length : 0;
      tr('billing:iap_restore', { count });
      notify(count > 0 ? `Restored ${count} purchase${count === 1 ? '' : 's'}.` : 'No purchases to restore');
    }, fbErr('billing:iap_restore', 'Restore failed', { count: 0 }));
  }, false);

  on<{ action?: string; profileId?: string }>('sbc-profile-customize', async (d) => {
    tr('profile:customize', d);
    if ((d.action === 'delete' || d.action === 'downgrade-prune') && d.profileId) await app.removeProfile(d.profileId);
    else if (d.action === 'welcome-complete') nav('/');
  }, true);

  on<{ action?: string; itemId?: string }>('sbc-calendar-action', (d) => {
    tr('calendar:action', d);
    if (d.action === 'open' && d.itemId) nav(`/details/${d.itemId}`);
    else if (d.action === 'remind') notify('Reminded.');
  }, true);

  on('sbc-catalog-filter', (d) => tr('catalog:filter', d), true);
  on('sbc-trailer-preview', (d) => tr('trailer:preview', d));
  on<{ action?: string }>('sbc-custom-list-action', (d) => { tr('lists:action', d); notify(`List: ${d.action || 'updated'}`); }, true);
  on<{ action?: string }>('sbc-community-action', (d) => { tr('community:action', d); if (d.action === 'post') notify('Posted.'); }, true);
  on<{ action?: string }>('sbc-account-migration', (d) => { tr('account:migration', d); if (d.action === 'skip-guest') nav('/'); else notify(`Account: ${d.action || 'migrate'}`); }, true);

  bindJellyfinEvents(app, rootContainer, on, renderView);
};
