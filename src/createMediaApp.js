import { resolveStaticAssetUrl } from '@build-once-spa/runtime-base-path';
import {
  assertMediaBackendContract,
  createEventBus,
  createInMemoryBackendAdapter,
  registerAllComponents,
} from 'shared-browser-client-components';

import { hydrateFromBackend } from './bootstrap/hydrateBackend.js';
import { createMediaActionsController } from './controllers/mediaActionsController.js';
import {
  initAppRouter,
  initDeviceInfo,
  initRuntimeBasePath,
  initStoreAndPlugins,
} from './initApp/index.js';
import { APP_ROUTES } from './routes.js';

export { APP_ROUTES };

/**
 * Staged, framework-agnostic, plain-JS media application composer (RFC-001 §9.3).
 * Executes four discrete gated init stages (`initRuntimeBasePath` -> `initDeviceInfo`
 * -> `initStoreAndPlugins` -> `initAppRouter`) and binds domain actions via controller.
 */
export function createMediaApp({
  targetConfig,
  backend = createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
  runtimeGlobal,
  telemetrySinks = [],
  lifecycle = {},
} = {}) {
  if (!targetConfig || !targetConfig.targetId) {
    throw new TypeError(
      'createMediaApp: targetConfig must contain a valid targetId.',
    );
  }

  const activeBackend = assertMediaBackendContract(backend);
  const eventBus = createEventBus();
  const bootStages = [];

  function recordStage(stage, detail = {}) {
    const entry = { stage, timestamp: Date.now(), ...detail };
    bootStages.push(entry);
    eventBus.emit('app:boot-stage', entry);
  }

  const runtimeSnapshot = initRuntimeBasePath({ runtimeGlobal, recordStage });
  const { deviceContext, inputManager } = initDeviceInfo({
    targetConfig,
    backend: activeBackend,
    eventBus,
    runtimeGlobal,
    lifecycle,
    recordStage,
  });
  const services = initStoreAndPlugins({
    targetConfig,
    backend: activeBackend,
    deviceContext,
    eventBus,
    telemetrySinks,
    recordStage,
  });
  const router = initAppRouter({ eventBus, runtimeGlobal });

  const actions = createMediaActionsController({
    backend: activeBackend,
    deviceContext,
    router,
    ...services,
  });

  async function hydrate() {
    await hydrateFromBackend({
      backend: activeBackend,
      store: services.store,
      syncPlay: services.syncPlay,
      cast: services.cast,
    });
  }

  async function boot() {
    const registeredTags = registerAllComponents();
    await hydrate();
    const stopRouter = router.start();
    recordStage('ready', {
      registeredComponentCount: registeredTags.length,
      initialRoute: router.getCurrent().path,
      backendId: activeBackend.id,
    });
    services.telemetry.track('app:ready', {
      targetId: deviceContext.targetId,
      backendId: activeBackend.id,
      basePath: router.basePath,
      packaged: router.packaged,
    });
    eventBus.emit('app:ready', {
      targetId: deviceContext.targetId,
      backendId: activeBackend.id,
      basePath: router.basePath,
      bootStages: bootStages.slice(),
    });
    return {
      stop: () => {
        stopRouter();
        services.pluginRegistry.destroyAll();
      },
    };
  }

  return Object.freeze({
    targetConfig,
    backend: activeBackend,
    runtimeSnapshot,
    deviceContext,
    eventBus,
    ...services,
    ...actions,
    inputManager,
    router,
    boot,
    hydrateFromBackend: hydrate,
    resolveAsset: (assetPath) =>
      resolveStaticAssetUrl(assetPath, { runtimeGlobal }),
    getBootStages: () => bootStages.slice(),
  });
}
