import { bindWatchlistPersistence } from '@openwebclient/app-kit/views';
import { createAppAnalyticsPlugin, createPluginRegistry, type EventBus, type TelemetryEnvelope } from '@openwebclient/core';
import * as media from '@openwebclient/media-core';
import type { DeviceContext } from '@openwebclient/platform';
import { createJellyfinPushPlugin } from '../bootstrap/createJellyfinPushPlugin.ts';
import { createMediaServices } from '../bootstrap/createMediaServices.ts';
import { PLAYBACK_STATUS, type ComposedBackendAdapter, type TargetConfig } from '#types';
import { isRecord } from '#utils';

/** Boot-stage inputs for constructing the reactive store, media services, and plugin registry. */
export interface InitStoreAndPluginsOptions {
  targetConfig?: TargetConfig;
  backend?: ComposedBackendAdapter;
  deviceContext?: DeviceContext;
  eventBus?: EventBus;
  telemetrySinks?: ReadonlyArray<(envelope: TelemetryEnvelope) => void>;
  recordStage?: (stage: string, detail?: Record<string, unknown>) => void;
}

export const initStoreAndPlugins = ({ targetConfig, backend, deviceContext, eventBus, telemetrySinks = [], recordStage }: InitStoreAndPluginsOptions) => {
  if (!targetConfig || !backend || !deviceContext || !eventBus) throw new TypeError('options required');

  const services = createMediaServices({ targetConfig, backend, deviceContext, eventBus, telemetrySinks });
  bindWatchlistPersistence(services.store);
  const pluginRegistry = createPluginRegistry({ eventBus, store: services.store });
  const track = (name: string, p: unknown): void => {
    services.telemetry.track(name, { ...(isRecord(p) ? p : {}), backendId: backend.id });
  };

  const lease = (itemId: string, positionSec: number, sessionToken?: string | null) => ({ itemId, positionSec, ...(sessionToken ? { sessionToken } : {}) });
  for (const plugin of [
    media.createWatchHistoryPlugin({ reportProgress: async ({ videoId, checkpointSec }) => backend.playback.reportProgress({ itemId: videoId, positionSec: checkpointSec, state: PLAYBACK_STATUS.PLAYING }), intervalMs: 0 }),
    media.createPlayerAnalyticsPlugin({ track }),
    media.createPlayerQoSPlugin({ recordMetric: (m, p) => track(`qos:${m}`, p) }),
    createAppAnalyticsPlugin({ track }),
    media.createSkipCuesPlugin({
      fetchSkipCues: async (id) => {
        const pbState = services.playback.getState();
        if (pbState.item?.id !== id) return [];
        const segs = Reflect.get(pbState, 'skipSegments');
        return Array.isArray(segs) ? segs : [];
      },
    }),
    media.createStreamKeepAlivePlugin({
      intervalMs: 0, errorManager: services.errorManager,
      renewLease: async ({ itemId, sessionToken, positionSec }) => { await backend.playback.reportProgress({ ...lease(itemId, positionSec, sessionToken), state: PLAYBACK_STATUS.PLAYING }); return { ok: true }; },
      releaseLease: async ({ itemId, sessionToken, positionSec }) => { await backend.playback.stopPlayback?.(lease(itemId, positionSec, sessionToken)); },
    }),
    createJellyfinPushPlugin({ playback: services.playback, store: services.store, onSyncPlayPush: () => services.syncPlay.refreshGroups().then(() => undefined) }),
  ]) pluginRegistry.register(plugin);

  recordStage?.('reactive-services', { backendId: backend.id, flags: services.featureFlags.getAll(), plugins: pluginRegistry.list() });
  return { ...services, pluginRegistry };
};
