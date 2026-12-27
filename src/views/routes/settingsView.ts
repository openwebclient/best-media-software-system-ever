import { selectPlaybackState } from '#selectors';
import { mountEl, renderPanelHeader, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/settings` playback, subtitle style, and device configuration view. */
export function renderSettingsView({ app, state, viewHost }: ViewRendererContext): void {
  renderPanelHeader(viewHost, 'Playback &amp; Device Settings', 'Language, captions &amp; DeviceContext.');
  mountEl(viewHost, 'sbc-settings-router', {
    settings: state.settings,
    deviceInfo: { targetId: app.deviceContext.targetId, clientClass: app.deviceContext.clientClass, backendId: app.backend.id, capabilities: app.backend.capabilities, basePath: app.router.basePath },
  });
  mountEl(viewHost, 'sbc-subtitle-previewer', { subtitleStyle: selectPlaybackState(app.playback).subtitleStyle });
}
