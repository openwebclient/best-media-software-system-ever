import type { ComposerApp } from '../types.ts';
import { createEventBinder, pushNotification } from './eventBinder.ts';

export function bindLifecycleAndConsumerEvents(
  app: ComposerApp,
  rootContainer: EventTarget,
  renderView: () => void,
): () => void {
  const { on, unbind } = createEventBinder(rootContainer, renderView);

  on<{ kind?: string; action?: string; tosVersion?: string }>('sbc-compliance-action', (d) => {
    app.telemetry?.track('compliance:action', { kind: d.kind, action: d.action });
    if (d.action === 'accept-tos') {
      if (!app.deepLinks.applyToRouter(app.router, { tosRequired: false })) app.router.navigate('/');
    } else if (d.action === 'reauthenticate' || d.action === 'sign-out') app.router.navigate('/auth');
    else if (d.action === 'exit-app') app.deviceContext.exitAppCallback?.();
  }, true);

  on<{ action?: string }>('sbc-onboarding-action', (d) => {
    app.telemetry?.track('onboarding:action', { action: d.action });
    if (!app.deepLinks.applyToRouter(app.router, {})) app.router.navigate('/');
  }, true);

  on<{ planId?: string; trialDays?: number }>('sbc-iap-checkout', async (d) => {
    if (!d.planId) return;
    const r = await app.billing.purchasePlan({ planId: d.planId, trialDays: d.trialDays ?? 0 });
    app.telemetry?.track('billing:iap_checkout', { planId: d.planId, provider: r.provider, ok: r.ok });
    pushNotification(app, r.ok ? `Subscription activated (${r.provider})` : `Checkout failed: ${r.errorCode || 'unknown'}`);
    renderView();
  });

  on('sbc-iap-restore', async () => {
    const restored = await app.billing.restorePurchases();
    app.telemetry?.track('billing:iap_restore', { count: restored.length });
  }, true);

  on<{ action?: string; profileId?: string; avatarId?: string; backdropId?: string }>('sbc-profile-customize', async (d) => {
    app.telemetry?.track('profile:customize', { action: d.action, profileId: d.profileId });
    if ((d.action === 'delete' || d.action === 'downgrade-prune') && d.profileId) await app.removeProfile(d.profileId);
    else if (d.action === 'welcome-complete') app.router.navigate('/');
  }, true);

  on<{ action?: string; itemId?: string }>('sbc-calendar-action', (d) => {
    app.telemetry?.track('calendar:action', { action: d.action, itemId: d.itemId });
    if (d.action === 'open' && d.itemId) app.router.navigate(`/items/${d.itemId}`);
    else if (d.action === 'remind') pushNotification(app, 'Release reminder saved.');
  }, true);

  on<Record<string, unknown>>('sbc-catalog-filter', (d) => { app.telemetry?.track('catalog:filter', d); }, true);

  on<{ action?: string; listId?: string; name?: string }>('sbc-custom-list-action', (d) => {
    app.telemetry?.track('lists:action', { action: d.action, listId: d.listId, name: d.name });
    pushNotification(app, `List action: ${d.action || 'updated'}`);
  }, true);

  on<{ action?: string; itemId?: string; commentId?: string; rating?: number }>('sbc-community-action', (d) => {
    app.telemetry?.track('community:action', { action: d.action, itemId: d.itemId, rating: d.rating });
    if (d.action === 'post') pushNotification(app, 'Comment posted.');
  }, true);

  on<{ action?: string; itemId?: string; muted?: boolean }>('sbc-trailer-preview', (d) => {
    app.telemetry?.track('trailer:preview', { action: d.action, itemId: d.itemId, muted: d.muted });
  });

  on<{ action?: string; provider?: string; email?: string }>('sbc-account-migration', (d) => {
    app.telemetry?.track('account:migration', { action: d.action, provider: d.provider });
    if (d.action === 'skip-guest') app.router.navigate('/');
    else pushNotification(app, `Account flow submitted: ${d.action || 'migrate'}`);
  }, true);

  return unbind;
}
