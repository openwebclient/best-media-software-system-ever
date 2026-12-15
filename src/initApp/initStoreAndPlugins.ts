import {
  createAppAnalyticsPlugin,
  createPlayerAnalyticsPlugin,
  createPlayerQoSPlugin,
  createPluginRegistry,
  createSkipCuesPlugin,
  createStreamKeepAlivePlugin,
  createWatchHistoryPlugin,
  type DeviceContext,
  type EventBus,
  type TelemetryEnvelope,
} from 'shared-browser-client-components';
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

export function initStoreAndPlugins({
  targetConfig,
  backend,
  deviceContext,
  eventBus,
  telemetrySinks = [],
  recordStage,
}: InitStoreAndPluginsOptions) {
  if (!targetConfig || !backend || !deviceContext || !eventBus) {
    throw new TypeError(
      'initStoreAndPlugins: targetConfig, backend, deviceContext, and eventBus are required',
    );
  }

  const services = createMediaServices({
    targetConfig,
    backend,
    deviceContext,
    eventBus,
    telemetrySinks,
  });

  const pluginRegistry = createPluginRegistry({
    eventBus,
    store: services.store,
  });

  pluginRegistry.register(
    createWatchHistoryPlugin({
      reportProgress: async ({ videoId, checkpointSec }) =>
        backend.playback.reportProgress({
          itemId: videoId,
          positionSec: checkpointSec,
          state: 'playing',
        }),
      intervalMs: 0,
    }),
  );

  pluginRegistry.register(
    createPlayerAnalyticsPlugin({
      track: (eventName, payload) =>
        services.telemetry.track(eventName, {
          ...(payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {}),
          backendId: backend.id,
        }),
    }),
  );

  pluginRegistry.register(
    createPlayerQoSPlugin({
      recordMetric: (metricName, payload) =>
        services.telemetry.track(`qos:${metricName}`, {
          ...(payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {}),
          backendId: backend.id,
        }),
    }),
  );

  pluginRegistry.register(
    createAppAnalyticsPlugin({
      track: (eventName, payload) =>
        services.telemetry.track(eventName, {
          ...payload,
          backendId: backend.id,
        }),
    }),
  );

  pluginRegistry.register(
    createSkipCuesPlugin({
      fetchSkipCues: async (itemId) => {
        const info = await backend.playback.resolvePlaybackInfo(itemId, {
          lowMemoryMode: deviceContext.playbackProfile?.lowMemoryMode,
        });
        return Array.isArray(info?.skipSegments) ? info.skipSegments : [];
      },
    }),
  );

  pluginRegistry.register(
    createStreamKeepAlivePlugin({
      intervalMs: 0,
      errorManager: services.errorManager,
      renewLease: async ({ itemId, sessionToken, positionSec }) => {
        await backend.playback.reportProgress({
          itemId,
          positionSec,
          state: 'playing',
          sessionToken: sessionToken ?? undefined,
        });
        return { ok: true };
      },
      releaseLease: async ({ itemId, sessionToken, positionSec }) => {
        await backend.playback.stopPlayback?.({
          itemId,
          positionSec,
          sessionToken: sessionToken ?? undefined,
        });
      },
    }),
  );

  pluginRegistry.register(
    createJellyfinPushPlugin({
      playback: services.playback,
      store: services.store,
      onSyncPlayPush: () => services.syncPlay.refreshGroups().then(() => undefined),
    }),
  );

  if (typeof recordStage === 'function') {
    recordStage('reactive-services', {
      backendId: backend.id,
      flags: services.featureFlags.getAll(),
      plugins: pluginRegistry.list(),
    });
  }

  return { ...services, pluginRegistry };
}
