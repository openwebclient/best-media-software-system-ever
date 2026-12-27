import type { ProfileRecord } from 'shared-browser-client-components';
import type { ComposerApp } from '#types';
import { bindJellyfinEvents } from './bindJellyfinEvents.ts';
import { createBinderActions, type EventBinder } from './eventBinder.ts';

const AUDIO_METHODS: Readonly<Record<string, 'togglePlay' | 'next' | 'prev' | 'toggleShuffle' | 'cycleRepeat'>> = {
  'toggle-play': 'togglePlay', next: 'next', prev: 'prev', shuffle: 'toggleShuffle', repeat: 'cycleRepeat',
};

export function bindEcosystemEvents(app: ComposerApp, rootContainer: EventTarget, on: EventBinder['on'], renderView: () => void): void {
  const { tr, nav, notify } = createBinderActions(app);

  on<{ action?: string; channelId?: string; streamUrl?: string; programId?: string; timerId?: string; name?: string }>('sbc-livetv-action', async (d) => {
    if (d.action === 'tune' && d.streamUrl) {
      const title = d.name || d.channelId;
      tr('livetv:tune', { channelId: d.channelId, iptv: true });
      await app.playNetworkUrl(d.streamUrl, { ...(title !== undefined ? { title } : {}), isLive: true });
    } else if (d.action === 'tune' && d.channelId) { tr('livetv:tune', d); await app.playItem(d.channelId); }
    else if (d.action === 'record') await app.scheduleRecording(d);
    else if (d.action === 'cancel-timer' && d.timerId) await app.cancelRecording(d.timerId);
  }, true);

  on<{ action?: string; groupId?: string }>('sbc-syncplay-action', async ({ action, groupId }) => {
    const sp = app.syncPlay;
    if (action === 'create') { await sp.createGroup('Watch Party'); tr('syncplay:create'); }
    else if (action === 'join' && groupId) { await sp.joinGroup(groupId); tr('syncplay:join', { groupId }); }
    else if (action === 'leave') { await sp.leaveGroup(); tr('syncplay:leave'); }
    else if (action === 'play' || action === 'pause') { await sp.sendCommand(action); tr('syncplay:command', { command: action }); }
  }, true);

  on<{ command?: string }>('sbc-audio-action', ({ command }) => {
    const method = command ? AUDIO_METHODS[command] : undefined;
    if (method) app.audioQueue[method]();
    tr('audio:command', { command });
  }, true);

  on<{ action?: string; itemId?: string }>('sbc-download-action', (d) => {
    if (d.action === 'remove' && d.itemId) { app.downloads.removeDownload(d.itemId); tr('downloads:remove', d); }
  }, true);

  on<{ action?: string; sessionId?: string; command?: string }>('sbc-cast-action', async (d) => {
    if (d.action === 'select' && d.sessionId) { app.cast.selectTarget(d.sessionId); tr('cast:select', d); }
    else if (d.action === 'command' && d.command) { await app.cast.sendCommand(d.command); tr('cast:command', d); }
  }, true);

  on<{ action?: string }>('sbc-admin-action', async (d) => { if (d.action === 'refresh-library') await app.triggerLibraryScan(); }, true);

  on<{ action?: string; profileId?: string; profile?: ProfileRecord }>('sbc-profile-manage', async ({ action, profileId, profile }) => {
    if (action === 'select' && profileId) await app.selectProfile(profileId);
    else if (action === 'create' && profile?.name) await app.upsertProfile(profile);
    else if (action === 'remove' && profileId) await app.removeProfile(profileId);
  }, true);

  on<{ pin?: string }>('sbc-pin-verify', (d) => { app.verifyMaturityPin(d.pin ?? ''); }, true);
  on<{ mode?: string; email?: string; password?: string; code?: string }>('sbc-auth-submit', async (d) => { await app.submitAuth(d); }, true);
  on<{ planId?: string }>('sbc-plan-select', (d) => { if (d.planId) app.selectPlan(d.planId); }, true);

  const resumeLink = (extra: Record<string, boolean> = {}): void => { if (!app.deepLinks.applyToRouter(app.router, extra)) nav('/'); };

  on<{ kind?: string; action?: string }>('sbc-compliance-action', (d) => {
    tr('compliance:action', d);
    if (d.action === 'accept-tos') resumeLink({ tosRequired: false });
    else if (d.action === 'reauthenticate' || d.action === 'sign-out') nav('/auth');
    else if (d.action === 'exit-app') app.deviceContext.exitAppCallback?.();
  }, true);

  on<{ action?: string }>('sbc-onboarding-action', (d) => { tr('onboarding:action', d); resumeLink(); }, true);

  on<{ planId?: string; trialDays?: number }>('sbc-iap-checkout', async (d) => {
    if (!d.planId) return;
    const r = await app.billing.purchasePlan({ planId: d.planId, trialDays: d.trialDays ?? 0 });
    tr('billing:iap_checkout', { planId: d.planId, provider: r.provider, ok: r.ok });
    notify(r.ok ? `Active (${r.provider})` : `Failed: ${r.errorCode || 'error'}`);
    renderView();
  });

  on('sbc-iap-restore', async () => { tr('billing:iap_restore', { count: (await app.billing.restorePurchases()).length }); }, true);
  on<{ action?: string; profileId?: string }>('sbc-profile-customize', async (d) => {
    tr('profile:customize', d);
    if ((d.action === 'delete' || d.action === 'downgrade-prune') && d.profileId) await app.removeProfile(d.profileId);
    else if (d.action === 'welcome-complete') nav('/');
  }, true);

  on<{ action?: string; itemId?: string }>('sbc-calendar-action', (d) => {
    tr('calendar:action', d);
    if (d.action === 'open' && d.itemId) nav(`/details/${d.itemId}`);
    else if (d.action === 'remind') notify('Reminder saved.');
  }, true);

  on<Record<string, unknown>>('sbc-catalog-filter', (d) => tr('catalog:filter', d), true);
  on<{ action?: string }>('sbc-custom-list-action', (d) => { tr('lists:action', d); notify(`List: ${d.action || 'updated'}`); }, true);
  on<{ action?: string }>('sbc-community-action', (d) => { tr('community:action', d); if (d.action === 'post') notify('Comment posted.'); }, true);
  on<Record<string, unknown>>('sbc-trailer-preview', (d) => tr('trailer:preview', d));
  on<{ action?: string }>('sbc-account-migration', (d) => {
    tr('account:migration', d);
    if (d.action === 'skip-guest') nav('/');
    else notify(`Account: ${d.action || 'migrate'}`);
  }, true);

  bindJellyfinEvents(app, rootContainer, on, renderView);
}
