import { jellyfinConnectionStore } from '../../shared/state/index.ts';
import { selectPlaybackState } from '#selectors';
import { mountEl, renderPanelHeader, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/settings` playback, subtitle style, device configuration, and Jellyfin bridge trigger. */
export const renderSettingsView = ({ app, state, viewHost }: ViewRendererContext): void => {
  renderPanelHeader(viewHost, 'Playback &amp; Device Settings', 'Language, captions &amp; DeviceContext.');
  const s = jellyfinConnectionStore.getRedactedSummary();
  const btn = mountEl(viewHost, 'button', { className: 'jf-p jf-a', textContent: s.connected ? `Connected: ${s.serverName} · Manage` : 'Connect Jellyfin Server' });
  btn.setAttribute?.('data-action', 'open-jellyfin-connect');

  btn.addEventListener?.('click', () => {
    if (viewHost.querySelector?.('openclient-jellyfin-connect')) return;
    void import('../../components/openclientJellyfinConnect.ts').then((m) => {
      const el = document.createElement(m.registerJellyfinConnectElement());
      el.setAttribute('modal', '');
      viewHost.appendChild(el);
    });
  });

  mountEl(viewHost, 'sbc-settings-router', {
    settings: state.settings,
    deviceInfo: { targetId: app.deviceContext.targetId, clientClass: app.deviceContext.clientClass, backendId: app.backend.id, capabilities: app.backend.capabilities, basePath: app.router.basePath },
  });
  mountEl(viewHost, 'sbc-subtitle-previewer', { subtitleStyle: selectPlaybackState(app.playback).subtitleStyle });
};
