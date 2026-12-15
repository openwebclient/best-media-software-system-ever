import type { ComposerApp } from '../types.ts';

export function bindConsumerWebEvents(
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

  on<{ action?: string; itemId?: string }>('sbc-calendar-action', (d) => {
    app.telemetry?.track('calendar:action', { action: d.action, itemId: d.itemId });
    if (d.action === 'open' && d.itemId) app.router.navigate(`/items/${d.itemId}`);
    else if (d.action === 'remind') app.store.dispatch('NOTIFICATION/PUSH', { message: 'Release reminder saved.' });
    renderView();
  });

  on<Record<string, unknown>>('sbc-catalog-filter', (d) => {
    app.telemetry?.track('catalog:filter', d);
    renderView();
  });

  on<{ action?: string; listId?: string; name?: string }>('sbc-custom-list-action', (d) => {
    app.telemetry?.track('lists:action', { action: d.action, listId: d.listId, name: d.name });
    app.store.dispatch('NOTIFICATION/PUSH', { message: `List action: ${d.action || 'updated'}` });
    renderView();
  });

  on<{ action?: string; itemId?: string; commentId?: string; rating?: number }>('sbc-community-action', (d) => {
    app.telemetry?.track('community:action', { action: d.action, itemId: d.itemId, rating: d.rating });
    if (d.action === 'post') app.store.dispatch('NOTIFICATION/PUSH', { message: 'Comment posted.' });
    renderView();
  });

  on<{ action?: string; itemId?: string; muted?: boolean }>('sbc-trailer-preview', (d) => {
    app.telemetry?.track('trailer:preview', { action: d.action, itemId: d.itemId, muted: d.muted });
  });

  on<{ action?: string; provider?: string; email?: string }>('sbc-account-migration', (d) => {
    app.telemetry?.track('account:migration', { action: d.action, provider: d.provider });
    if (d.action === 'skip-guest') app.router.navigate('/');
    else app.store.dispatch('NOTIFICATION/PUSH', { message: `Account flow submitted: ${d.action || 'migrate'}` });
    renderView();
  });

  return function unbindConsumerWebEvents(): void {
    for (const [eventName, handler] of listeners) {
      rootContainer.removeEventListener(eventName, handler);
    }
  };
}
