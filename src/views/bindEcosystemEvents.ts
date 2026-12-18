import type { ProfileRecord } from 'shared-browser-client-components';
import type { ComposerApp } from '../types.ts';
import { bindJellyfinEvents } from './bindJellyfinEvents.ts';
import { pushNotification, type EventBinder } from './eventBinder.ts';

export function bindEcosystemEvents(app: ComposerApp, rootContainer: EventTarget, on: EventBinder['on'], renderView: () => void): void {
  const tr = (e: string, p: Record<string, unknown> = {}): void => { app.telemetry?.track(e, p); };
  const nav = (p: string): void => { app.router.navigate(p); };

  on<{ action?: string; channelId?: string; streamUrl?: string; programId?: string; timerId?: string; name?: string }>('sbc-livetv-action', async (d) => {
    if (d.action === 'tune' && d.streamUrl) { tr('livetv:tune', { channelId: d.channelId, iptv: true }); await app.playNetworkUrl(d.streamUrl, { title: d.name || d.channelId, isLive: true }); }
    else if (d.action === 'tune' && d.channelId) { tr('livetv:tune', { channelId: d.channelId }); await app.playItem(d.channelId); }
    else if (d.action === 'record') await app.scheduleRecording(d);
    else if (d.action === 'cancel-timer' && d.timerId) await app.cancelRecording(d.timerId);
  }, true);

  on<{ action?: string; groupId?: string }>('sbc-syncplay-action', async ({ action, groupId }) => {
    if (action === 'create') { await app.syncPlay.createGroup('New Watch Party'); tr('syncplay:create'); }
    else if (action === 'join' && groupId) { await app.syncPlay.joinGroup(groupId); tr('syncplay:join', { groupId }); }
    else if (action === 'leave') { await app.syncPlay.leaveGroup(); tr('syncplay:leave'); }
    else if (action === 'play' || action === 'pause') { await app.syncPlay.sendCommand(action); tr('syncplay:command', { command: action }); }
  }, true);

  on<{ command?: string }>('sbc-audio-action', ({ command }) => {
    if (command === 'toggle-play') app.audioQueue.togglePlay();
    else if (command === 'next') app.audioQueue.next();
    else if (command === 'prev') app.audioQueue.prev();
    else if (command === 'shuffle') app.audioQueue.toggleShuffle();
    else if (command === 'repeat') app.audioQueue.cycleRepeat();
    tr('audio:command', { command });
  }, true);

  on<{ action?: string; itemId?: string }>('sbc-download-action', (d) => {
    if (d.action === 'remove' && d.itemId) { app.downloads.removeDownload(d.itemId); tr('downloads:remove', { itemId: d.itemId }); }
  }, true);

  on<{ action?: string; sessionId?: string; command?: string }>('sbc-cast-action', async (d) => {
    if (d.action === 'select' && d.sessionId) { app.cast.selectTarget(d.sessionId); tr('cast:select', { sessionId: d.sessionId }); }
    else if (d.action === 'command' && d.command) { await app.cast.sendCommand(d.command); tr('cast:command', { sessionId: d.sessionId, command: d.command }); }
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

  on<{ kind?: string; action?: string }>('sbc-compliance-action', (d) => {
    tr('compliance:action', { kind: d.kind, action: d.action });
    if (d.action === 'accept-tos') { if (!app.deepLinks.applyToRouter(app.router, { tosRequired: false })) nav('/'); }
    else if (d.action === 'reauthenticate' || d.action === 'sign-out') nav('/auth');
    else if (d.action === 'exit-app') app.deviceContext.exitAppCallback?.();
  }, true);

  on<{ action?: string }>('sbc-onboarding-action', (d) => {
    tr('onboarding:action', { action: d.action });
    if (!app.deepLinks.applyToRouter(app.router, {})) nav('/');
  }, true);

  on<{ planId?: string; trialDays?: number }>('sbc-iap-checkout', async (d) => {
    if (!d.planId) return;
    const r = await app.billing.purchasePlan({ planId: d.planId, trialDays: d.trialDays ?? 0 });
    tr('billing:iap_checkout', { planId: d.planId, provider: r.provider, ok: r.ok });
    pushNotification(app, r.ok ? `Subscription activated (${r.provider})` : `Checkout failed: ${r.errorCode || 'unknown'}`);
    renderView();
  });

  on('sbc-iap-restore', async () => { tr('billing:iap_restore', { count: (await app.billing.restorePurchases()).length }); }, true);
  on<{ action?: string; profileId?: string }>('sbc-profile-customize', async (d) => {
    tr('profile:customize', { action: d.action, profileId: d.profileId });
    if ((d.action === 'delete' || d.action === 'downgrade-prune') && d.profileId) await app.removeProfile(d.profileId);
    else if (d.action === 'welcome-complete') nav('/');
  }, true);

  on<{ action?: string; itemId?: string }>('sbc-calendar-action', (d) => {
    tr('calendar:action', { action: d.action, itemId: d.itemId });
    if (d.action === 'open' && d.itemId) nav(`/items/${d.itemId}`);
    else if (d.action === 'remind') pushNotification(app, 'Release reminder saved.');
  }, true);

  on<Record<string, unknown>>('sbc-catalog-filter', (d) => { tr('catalog:filter', d); }, true);
  on<{ action?: string; listId?: string; name?: string }>('sbc-custom-list-action', (d) => {
    tr('lists:action', { action: d.action, listId: d.listId, name: d.name });
    pushNotification(app, `List action: ${d.action || 'updated'}`);
  }, true);

  on<{ action?: string; itemId?: string; rating?: number }>('sbc-community-action', (d) => {
    tr('community:action', { action: d.action, itemId: d.itemId, rating: d.rating });
    if (d.action === 'post') pushNotification(app, 'Comment posted.');
  }, true);

  on<{ action?: string; itemId?: string; muted?: boolean }>('sbc-trailer-preview', (d) => { tr('trailer:preview', { action: d.action, itemId: d.itemId, muted: d.muted }); });
  on<{ action?: string; provider?: string }>('sbc-account-migration', (d) => {
    tr('account:migration', { action: d.action, provider: d.provider });
    if (d.action === 'skip-guest') nav('/');
    else pushNotification(app, `Account flow submitted: ${d.action || 'migrate'}`);
  }, true);

  bindJellyfinEvents(app, rootContainer, on, renderView);
}
