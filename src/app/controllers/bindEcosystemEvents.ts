import { DEFAULT_LIVE_CHANNELS } from '@openwebclient/backend-mock';
import type { ProfileRecord } from '@openwebclient/data-types';
import { selectLiveTvFromStore } from '#selectors';
import { NAV_ACTION, TELEMETRY_EVENTS, type ComposerApp } from '#types';
import { isRecord, readOptString } from '#utils';
import { createFeedbackRunner, focusViewContainer, runFeedbackAction } from '../../components/actionFeedback.ts';
import { bindJellyfinEvents } from './bindJellyfinEvents.ts';
import {
  CAST_ACTION, COMPLIANCE_ACTION, DOWNLOAD_ACTION, PROFILE_CUSTOMIZE_ACTION, PROFILE_MANAGE_ACTION, SYNCPLAY_ACTION,
} from './ecosystemActionTypes.ts';
import { CONTROLLER_DOM_ATTR, CONTROLLER_DOM_SELECTOR, CONTROLLER_DOM_TAG } from './domSelectorRegistry.ts';
import { createBinderActions, postSw, runLibraryScanFeedback, type EventBinder } from './eventBinder.ts';
import { SBC_EVENT } from './sbcEventRegistry.ts';

const AUDIO_METHODS: Readonly<Record<string, 'togglePlay' | 'next' | 'prev' | 'toggleShuffle' | 'cycleRepeat'>> = { 'toggle-play': 'togglePlay', next: 'next', prev: 'prev', shuffle: 'toggleShuffle', repeat: 'cycleRepeat' };

export const bindEcosystemEvents = (app: ComposerApp, rootContainer: EventTarget, on: EventBinder['on'], renderView: () => void): void => {
  const { tr, nav, notify } = createBinderActions(app);
  const pending = new Set<string>();
  const runFb = createFeedbackRunner(pending, rootContainer, renderView);
  const fbErr = (event: string, prefix: string, extra?: Record<string, unknown>) => (error: string): void => { tr(event, { ...extra, error }); notify(`${prefix}: ${error}`); };
  const resume = (extra: Record<string, boolean> = {}): void => { if (!app.deepLinks.applyToRouter(app.router, extra)) nav('/'); };

  on<{ action?: string; channelId?: string; streamUrl?: string; programId?: string; timerId?: string; name?: string }>(SBC_EVENT.LIVETV_ACTION, async (d) => {
    const a = d.action;
    if (a === 'record') {
      const target = { tag: CONTROLLER_DOM_TAG.LIVE_TV_GUIDE, selector: CONTROLLER_DOM_SELECTOR.BUTTON_ACTION_RECORD, ...(d.programId ? { matchAttr: CONTROLLER_DOM_ATTR.DATA_PROGRAM, matchValue: d.programId } : {}) };
      return runFb(`livetv:record:${d.programId ?? ''}:${d.channelId ?? ''}`, target, 'Scheduling…', async () => { await app.scheduleRecording(d); }, (reason) => { tr(TELEMETRY_EVENTS.LIVETV_RECORD_FAILED, { programId: d.programId ?? null, channelId: d.channelId ?? null, reason }); notify(`Recording failed: ${reason}`); });
    }

    if (a === 'tune') {
      if (d.streamUrl) {
        const title = d.name || d.channelId;
        tr(TELEMETRY_EVENTS.LIVETV_TUNE, { channelId: d.channelId, iptv: true });
        await app.playNetworkUrl(d.streamUrl, { ...(title !== undefined ? { title } : {}), isLive: true });
      } else if (d.channelId) { tr(TELEMETRY_EVENTS.LIVETV_TUNE, d); await app.playItem(d.channelId); }
      else return;
    } else if (a === 'cancel-timer' && d.timerId) await app.cancelRecording(d.timerId);
    else return;

    renderView();
  }, false);

  on<{ action?: string; event?: unknown }>(SBC_EVENT.LIVE_COUNTDOWN_ACTION, async (d) => {
    const eventId = readOptString(d.event, 'id');
    if (d.action === NAV_ACTION.BACK) { tr(TELEMETRY_EVENTS.LIVETV_COUNTDOWN_BACK, { eventId: eventId ?? null }); nav('/live-tv'); notify('Returned to Live TV guide.'); focusViewContainer(rootContainer); return; }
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
      target: { tag: CONTROLLER_DOM_TAG.LIVE_COUNTDOWN, selector: CONTROLLER_DOM_SELECTOR.BUTTON_ACTION_TUNE }, busyLabel: 'Tuning live…', focus: 'none',
      action: async () => {
        if (chId) { tr(TELEMETRY_EVENTS.LIVETV_TUNE, { channelId: chId, source: 'countdown' }); if (await app.playItem(chId)) navOk = true; }

        if (!navOk && sUrl) {
          tr(TELEMETRY_EVENTS.LIVETV_TUNE, { channelId: chId ?? null, iptv: true, source: 'countdown' });
          const res = await app.playNetworkUrl(sUrl, { title, isLive: true });
          if (isRecord(res) && res['blocked'] === true) { const r = readOptString(res, 'reason') ?? 'unavailable'; tr(TELEMETRY_EVENTS.LIVETV_TUNE_FAILED, { reason: r }); notify(`Live tune blocked: ${r}.`); }
          else navOk = true;
        }

        if (navOk) notify(`Tuning live: ${title}.`);
        else if (!chId && !sUrl) { tr(TELEMETRY_EVENTS.LIVETV_TUNE_FAILED, { reason: 'no-playable-channel' }); notify('No channel.'); }
      },
      onError: fbErr(TELEMETRY_EVENTS.LIVETV_TUNE_FAILED, 'Tune failed'),
    });
    if (navOk) focusViewContainer(rootContainer);
  }, false);

  on<{ action?: string; groupId?: string }>(SBC_EVENT.SYNCPLAY_ACTION, async ({ action, groupId }) => {
    const sp = app.syncPlay;
    if (action === SYNCPLAY_ACTION.CREATE) { await sp.createGroup('Watch Party'); tr(TELEMETRY_EVENTS.SYNCPLAY_CREATE); }
    else if (action === SYNCPLAY_ACTION.JOIN && groupId) { await sp.joinGroup(groupId); tr(TELEMETRY_EVENTS.SYNCPLAY_JOIN, { groupId }); }
    else if (action === SYNCPLAY_ACTION.LEAVE) { await sp.leaveGroup(); tr(TELEMETRY_EVENTS.SYNCPLAY_LEAVE); }
    else if (action === SYNCPLAY_ACTION.PLAY || action === SYNCPLAY_ACTION.PAUSE) { await sp.sendCommand(action); tr(TELEMETRY_EVENTS.SYNCPLAY_COMMAND, { command: action }); }
  }, true);

  on<{ command?: string }>(SBC_EVENT.AUDIO_ACTION, ({ command }) => { const m = command ? AUDIO_METHODS[command] : undefined; if (m) app.audioQueue[m](); tr(TELEMETRY_EVENTS.AUDIO_COMMAND, { command }); }, true);

  on<{ action?: string; itemId?: string }>(SBC_EVENT.DOWNLOAD_ACTION, (d) => {
    if (d.action !== DOWNLOAD_ACTION.REMOVE || !d.itemId) return;
    postSw('REMOVE_OFFLINE_MEDIA', app.downloads.list().find((x) => x.id === d.itemId)?.downloadUrl);
    app.downloads.removeDownload(d.itemId); tr(TELEMETRY_EVENTS.DOWNLOADS_REMOVE, d);
  }, true);
  on<{ action?: string; sessionId?: string; command?: string }>(SBC_EVENT.CAST_ACTION, async (d) => {
    if (d.action === CAST_ACTION.SELECT && d.sessionId) { app.cast.selectTarget(d.sessionId); tr(TELEMETRY_EVENTS.CAST_SELECT, d); }
    else if (d.action === CAST_ACTION.COMMAND && d.command) { await app.cast.sendCommand(d.command); tr(TELEMETRY_EVENTS.CAST_COMMAND, d); }
  }, true);

  on<{ action?: string }>(SBC_EVENT.ADMIN_ACTION, (d) => { if (d.action === 'refresh-library') void runLibraryScanFeedback(app, runFb, tr, notify, CONTROLLER_DOM_TAG.ADMIN_DASHBOARD, CONTROLLER_DOM_SELECTOR.BUTTON_ACTION_REFRESH_LIBRARY); }, false);
  on<{ action?: string; profileId?: string; profile?: ProfileRecord }>(SBC_EVENT.PROFILE_MANAGE, async ({ action, profileId, profile }) => {
    if (action === PROFILE_MANAGE_ACTION.SELECT && profileId) await app.selectProfile(profileId);
    else if (action === PROFILE_MANAGE_ACTION.CREATE && profile?.name) await app.upsertProfile(profile);
    else if (action === PROFILE_MANAGE_ACTION.REMOVE && profileId) await app.removeProfile(profileId);
  }, true);

  on<{ pin?: string }>(SBC_EVENT.PIN_VERIFY, (d) => { app.verifyMaturityPin(d.pin ?? ''); }, true);
  on<{ mode?: string; email?: string; password?: string; code?: string }>(SBC_EVENT.AUTH_SUBMIT, (d) => { void app.submitAuth(d); }, true);
  on<{ planId?: string }>(SBC_EVENT.PLAN_SELECT, (d) => { if (d.planId) app.selectPlan(d.planId); }, true);
  on<{ action?: string }>(SBC_EVENT.COMPLIANCE_ACTION, (d) => {
    tr(TELEMETRY_EVENTS.COMPLIANCE_ACTION, d);
    if (d.action === COMPLIANCE_ACTION.ACCEPT_TOS) resume({ tosRequired: false });
    else if (d.action === COMPLIANCE_ACTION.REAUTHENTICATE || d.action === COMPLIANCE_ACTION.SIGN_OUT) nav(d.action === COMPLIANCE_ACTION.REAUTHENTICATE ? '/settings?tab=servers&reauth=1' : '/auth');
    else if (d.action === COMPLIANCE_ACTION.EXIT_APP) app.deviceContext.exitAppCallback?.();
  }, true);
  on<{ action?: string }>(SBC_EVENT.ONBOARDING_ACTION, (d) => { tr(TELEMETRY_EVENTS.ONBOARDING_ACTION, d); resume(); }, true);

  on<{ planId?: string; trialDays?: number }>(SBC_EVENT.IAP_CHECKOUT, async (d) => {
    if (!d.planId) return;
    const r = await app.billing.purchasePlan({ planId: d.planId, trialDays: d.trialDays ?? 0 });
    tr(TELEMETRY_EVENTS.BILLING_IAP_CHECKOUT, { planId: d.planId, provider: r.provider, ok: r.ok });
    notify(r.ok ? `Active (${r.provider})` : `Failed: ${r.errorCode || 'error'}`); renderView();
  });
  on(SBC_EVENT.IAP_RESTORE, async () => {
    await runFb(TELEMETRY_EVENTS.BILLING_IAP_RESTORE, { tag: CONTROLLER_DOM_TAG.PAYWALL_PLANS, selector: CONTROLLER_DOM_SELECTOR.BUTTON_ACTION_RESTORE }, 'Restoring…', async () => {
      const restored = await app.billing.restorePurchases(), count = Array.isArray(restored) ? restored.length : 0;
      tr(TELEMETRY_EVENTS.BILLING_IAP_RESTORE, { count });
      notify(count > 0 ? `Restored ${count} purchase${count === 1 ? '' : 's'}.` : 'No purchases to restore');
    }, fbErr(TELEMETRY_EVENTS.BILLING_IAP_RESTORE, 'Restore failed', { count: 0 }));
  }, false);

  on<{ action?: string; profileId?: string }>(SBC_EVENT.PROFILE_CUSTOMIZE, async (d) => {
    tr(TELEMETRY_EVENTS.PROFILE_CUSTOMIZE, d);
    if ((d.action === PROFILE_CUSTOMIZE_ACTION.DELETE || d.action === PROFILE_CUSTOMIZE_ACTION.DOWNGRADE_PRUNE) && d.profileId) await app.removeProfile(d.profileId);
    else if (d.action === PROFILE_CUSTOMIZE_ACTION.WELCOME_COMPLETE) nav('/');
  }, true);
  on<{ action?: string; itemId?: string }>(SBC_EVENT.CALENDAR_ACTION, (d) => {
    tr(TELEMETRY_EVENTS.CALENDAR_ACTION, d);
    if (d.action === 'open' && d.itemId) nav(`/details/${d.itemId}`);
    else if (d.action === 'remind') notify('Reminded.');
  }, true);

  on(SBC_EVENT.CATALOG_FILTER, (d) => tr(TELEMETRY_EVENTS.CATALOG_FILTER, d), true);
  on(SBC_EVENT.TRAILER_PREVIEW, (d) => tr(TELEMETRY_EVENTS.TRAILER_PREVIEW, d));
  on<{ action?: string }>(SBC_EVENT.CUSTOM_LIST_ACTION, (d) => { tr(TELEMETRY_EVENTS.LISTS_ACTION, d); notify(`List: ${d.action || 'updated'}`); }, true);
  on<{ action?: string }>(SBC_EVENT.COMMUNITY_ACTION, (d) => { tr(TELEMETRY_EVENTS.COMMUNITY_ACTION, d); if (d.action === 'post') notify('Posted.'); }, true);
  on<{ action?: string }>(SBC_EVENT.ACCOUNT_MIGRATION, (d) => { tr(TELEMETRY_EVENTS.ACCOUNT_MIGRATION, d); if (d.action === 'skip-guest') nav('/'); else notify(`Account: ${d.action || 'migrate'}`); }, true);

  bindJellyfinEvents(app, rootContainer, on, renderView);
};
