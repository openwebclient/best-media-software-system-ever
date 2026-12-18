import * as sbc from 'shared-browser-client-components';
import type { DeviceContext, EventBus, TelemetryEnvelope } from 'shared-browser-client-components';
import { createJellyfinPushPlugin } from '../bootstrap/createJellyfinPushPlugin.ts';
import { createMediaServices } from '../bootstrap/createMediaServices.ts';
import type { ComposedBackendAdapter, TargetConfig } from '../types.ts';

/** Boot-stage inputs for constructing the reactive store, media services, and plugin registry. */
export interface InitStoreAndPluginsOptions {
  targetConfig?: TargetConfig;
  backend?: ComposedBackendAdapter;
  deviceContext?: DeviceContext;
  eventBus?: EventBus;
  telemetrySinks?: ReadonlyArray<(envelope: TelemetryEnvelope) => void>;
  recordStage?: (stage: string, detail?: Record<string, unknown>) => void;
}

export function initStoreAndPlugins({ targetConfig, backend, deviceContext, eventBus, telemetrySinks = [], recordStage }: InitStoreAndPluginsOptions) {
  if (!targetConfig || !backend || !deviceContext || !eventBus) {
    throw new TypeError('initStoreAndPlugins: targetConfig, backend, deviceContext, and eventBus are required');
  }

  const services = createMediaServices({ targetConfig, backend, deviceContext, eventBus, telemetrySinks });
  const pluginRegistry = sbc.createPluginRegistry({ eventBus, store: services.store });
  const track = (name: string, p: unknown): void => {
    services.telemetry.track(name, { ...(p && typeof p === 'object' ? (p as Record<string, unknown>) : {}), backendId: backend.id });
  };

  for (const plugin of [
    sbc.createWatchHistoryPlugin({ reportProgress: async ({ videoId, checkpointSec }) => backend.playback.reportProgress({ itemId: videoId, positionSec: checkpointSec, state: 'playing' }), intervalMs: 0 }),
    sbc.createPlayerAnalyticsPlugin({ track }),
    sbc.createPlayerQoSPlugin({ recordMetric: (m, p) => track(`qos:${m}`, p) }),
    sbc.createAppAnalyticsPlugin({ track }),
    sbc.createSkipCuesPlugin({ fetchSkipCues: async (id) => { const i = await backend.playback.resolvePlaybackInfo(id, { lowMemoryMode: deviceContext.playbackProfile?.lowMemoryMode }); return Array.isArray(i?.skipSegments) ? i.skipSegments : []; } }),
    sbc.createStreamKeepAlivePlugin({
      intervalMs: 0, errorManager: services.errorManager,
      renewLease: async ({ itemId, sessionToken, positionSec }) => { await backend.playback.reportProgress({ itemId, positionSec, state: 'playing', sessionToken: sessionToken ?? undefined }); return { ok: true }; },
      releaseLease: async ({ itemId, sessionToken, positionSec }) => { await backend.playback.stopPlayback?.({ itemId, positionSec, sessionToken: sessionToken ?? undefined }); },
    }),
    createJellyfinPushPlugin({ playback: services.playback, store: services.store, onSyncPlayPush: () => services.syncPlay.refreshGroups().then(() => undefined) }),
  ]) pluginRegistry.register(plugin);

  recordStage?.('reactive-services', { backendId: backend.id, flags: services.featureFlags.getAll(), plugins: pluginRegistry.list() });
  return { ...services, pluginRegistry };
}
