import {
  createAppAnalyticsPlugin,
  createPlayerAnalyticsPlugin,
  createPlayerQoSPlugin,
  createPluginRegistry,
  createSkipCuesPlugin,
  createWatchHistoryPlugin,
} from 'shared-browser-client-components';
import { createMediaServices } from '../bootstrap/createMediaServices.js';

/**
 * Stage 3 Gate: Initializes reactive domain services and registers decoupled
 * Event-Bus player plugins via the `{ name, install, destroy }` registry (RFC-001 §4.4).
 */
export function initStoreAndPlugins({
  targetConfig,
  backend,
  deviceContext,
  eventBus,
  telemetrySinks = [],
  recordStage,
}) {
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
          ...payload,
          backendId: backend.id,
        }),
    }),
  );

  pluginRegistry.register(
    createPlayerQoSPlugin({
      recordMetric: (metricName, payload) =>
        services.telemetry.track(`qos:${metricName}`, {
          ...payload,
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

  if (typeof recordStage === 'function') {
    recordStage('reactive-services', {
      backendId: backend.id,
      flags: services.featureFlags.getAll(),
      plugins: pluginRegistry.list(),
    });
  }

  return {
    ...services,
    pluginRegistry,
  };
}
