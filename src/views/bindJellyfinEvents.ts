import type { ComposerApp } from '../types.ts';

export function bindJellyfinEvents(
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

  on<{ action?: string; trackId?: string; startSec?: number }>('sbc-music-action', (d) => {
    app.telemetry?.track('music:action', { action: d.action, trackId: d.trackId });
    if (d.action === 'instant-mix') {
      app.store.dispatch('NOTIFICATION/PUSH', { message: 'Started Instant Mix radio.' });
    }
    renderView();
  });

  on<{ page?: number; pct?: number }>('sbc-reader-progress', (d) => {
    app.telemetry?.track('reader:progress', { page: d.page, pct: d.pct });
  });

  on('sbc-reader-close', () => {
    app.router.navigate('/libraries');
    renderView();
  });

  on<{ action?: string; active?: boolean }>('sbc-photo-action', (d) => {
    app.telemetry?.track('photos:action', { action: d.action, active: d.active });
  });

  on<{ action?: string; id?: string; value?: string }>('sbc-admin-console-action', async (d) => {
    app.telemetry?.track('admin:console_action', { action: d.action, id: d.id });
    if (d.action === 'refresh-library') await app.triggerLibraryScan();
    else app.store.dispatch('NOTIFICATION/PUSH', { message: `Admin action queued: ${d.action || 'update'}` });
    renderView();
  });

  on<Record<string, unknown>>('sbc-wizard-complete', (d) => {
    app.telemetry?.track('wizard:complete', { locale: d['locale'] });
    app.store.dispatch('NOTIFICATION/PUSH', { message: 'Server setup completed.' });
    app.router.navigate('/');
    renderView();
  });

  on<{ action?: string; serverId?: string; url?: string }>('sbc-server-action', (d) => {
    app.telemetry?.track('servers:action', { action: d.action, serverId: d.serverId, url: d.url });
    app.store.dispatch('NOTIFICATION/PUSH', { message: `Server action: ${d.action || 'connect'}` });
    renderView();
  });

  on<{ action?: string; id?: string }>('sbc-metadata-action', (d) => {
    app.telemetry?.track('metadata:action', { action: d.action, id: d.id });
    app.store.dispatch('NOTIFICATION/PUSH', { message: `Metadata ${d.action || 'saved'}.` });
    renderView();
  });

  return function unbindJellyfinEvents(): void {
    for (const [eventName, handler] of listeners) {
      rootContainer.removeEventListener(eventName, handler);
    }
  };
}
