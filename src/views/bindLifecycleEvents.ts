import type { ComposerApp } from '../types.ts';

export function bindLifecycleEvents(
  app: ComposerApp,
  rootContainer: EventTarget,
  renderView: () => void,
): () => void {
  const listeners: Array<[string, EventListener]> = [];
  const on = <T>(eventName: string, handler: (detail: T) => void | Promise<void>) => {
    const wrapped: EventListener = (ev) => {
      void handler((ev as CustomEvent<T>).detail);
    };
    rootContainer.addEventListener(eventName, wrapped);
    listeners.push([eventName, wrapped]);
  };

  on<{ kind?: string; action?: string; tosVersion?: string }>('sbc-compliance-action', (d) => {
    app.telemetry?.track('compliance:action', { kind: d.kind, action: d.action });
    if (d.action === 'accept-tos') {
      const resumed = app.deepLinks.applyToRouter(app.router, { tosRequired: false });
      if (!resumed) app.router.navigate('/');
    } else if (d.action === 'reauthenticate' || d.action === 'sign-out') {
      app.router.navigate('/auth');
    } else if (d.action === 'exit-app') {
      app.deviceContext.exitAppCallback?.();
    }
    renderView();
  });

  on<{ action?: string }>('sbc-onboarding-action', (d) => {
    app.telemetry?.track('onboarding:action', { action: d.action });
    const resumed = app.deepLinks.applyToRouter(app.router, {});
    if (!resumed) app.router.navigate('/');
    renderView();
  });

  on<{ planId?: string; trialDays?: number }>('sbc-iap-checkout', async (d) => {
    if (!d.planId) return;

    const receipt = await app.billing.purchasePlan({
      planId: d.planId,
      trialDays: d.trialDays ?? 0,
    });

    app.telemetry?.track('billing:iap_checkout', {
      planId: d.planId,
      provider: receipt.provider,
      ok: receipt.ok,
    });
    app.store.dispatch('NOTIFICATION/PUSH', {
      message: receipt.ok
        ? `Subscription activated (${receipt.provider})`
        : `Checkout failed: ${receipt.errorCode || 'unknown'}`,
    });
    renderView();
  });

  on('sbc-iap-restore', async () => {
    const restored = await app.billing.restorePurchases();
    app.telemetry?.track('billing:iap_restore', { count: restored.length });
    renderView();
  });

  on<{ action?: string; profileId?: string; avatarId?: string; backdropId?: string }>(
    'sbc-profile-customize',
    async (d) => {
      app.telemetry?.track('profile:customize', { action: d.action, profileId: d.profileId });
      if ((d.action === 'delete' || d.action === 'downgrade-prune') && d.profileId) {
        await app.removeProfile(d.profileId);
      } else if (d.action === 'welcome-complete') {
        app.router.navigate('/');
      }
      renderView();
    },
  );

  return function unbindLifecycleEvents(): void {
    for (const [eventName, handler] of listeners) {
      rootContainer.removeEventListener(eventName, handler);
    }
  };
}
