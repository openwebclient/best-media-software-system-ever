import { CONNECTION_STEP, isConnectionStep, jellyfinConnectionStore, resolveJellyfinConnectionStep } from '../../shared/state/index.ts';
import { selectPlaybackState } from '#selectors';
import { mountEl, renderPanelHeader, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/settings` playback, subtitle style, device configuration, and Jellyfin bridge trigger. */
export const renderSettingsView = ({ app, state, viewHost }: ViewRendererContext): void => {
  renderPanelHeader(viewHost, 'Playback &amp; Device Settings', 'Language, captions &amp; DeviceContext.');
  const s = jellyfinConnectionStore.getRedactedSummary();
  const rawStep = resolveJellyfinConnectionStep(s);
  const step = isConnectionStep(rawStep) ? rawStep : CONNECTION_STEP.DISCONNECTED;

  const btn = mountEl(viewHost, 'button', {
    className: 'jf-p jf-a',
    textContent: s.connected ? `${step}: ${s.serverName} · Manage` : `${step} · Connect Jellyfin Server`,
  });
  btn.setAttribute?.('data-action', 'open-jellyfin-connect');
  btn.setAttribute?.('data-connection-step', step);

  btn.addEventListener?.('click', () => {
    viewHost.dispatchEvent?.(new CustomEvent('open-jellyfin-step-flow', { bubbles: true }));
  });

  if (s.connected) {
    const disc = mountEl(viewHost, 'button', { className: 'jf-p', textContent: 'Disconnect' });
    disc.setAttribute?.('data-action', 'disconnect-jellyfin');
    disc.addEventListener?.('click', () => {
      jellyfinConnectionStore.disconnect();
      viewHost.dispatchEvent?.(new CustomEvent('jellyfin-connect-disconnect', { bubbles: true }));
    });
  }

  mountEl(viewHost, 'sbc-settings-router', {
    settings: state.settings,
    deviceInfo: { targetId: app.deviceContext.targetId, clientClass: app.deviceContext.clientClass, backendId: app.backend.id, capabilities: app.backend.capabilities, basePath: app.router.basePath },
  });
  mountEl(viewHost, 'sbc-subtitle-previewer', { subtitleStyle: selectPlaybackState(app.playback).subtitleStyle });
};
