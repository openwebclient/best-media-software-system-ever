import {
  resolveStaticAssetUrl,
  type ResolveBasePathOptions,
} from '@build-once-spa/runtime-base-path';
import {
  assertMediaBackendContract,
  createEventBus,
  createInMemoryBackendAdapter,
  registerAllComponents,
  type CreateClientRouterOptions,
  type DeviceLifecycleHooks,
  type RuntimeGlobalLike,
  type TelemetryEnvelope,
} from 'shared-browser-client-components';

import { hydrateFromBackend } from './bootstrap/hydrateBackend.ts';
import { createMediaActionsController } from './controllers/mediaActionsController.ts';
import {
  initAppRouter,
  initDeviceInfo,
  initRuntimeBasePath,
  initStoreAndPlugins,
} from './initApp/index.ts';
import { APP_ROUTES } from './routes.ts';
import type { ComposedBackendAdapter, ComposerApp, TargetConfig } from './types.ts';

export { APP_ROUTES };

export interface CreateMediaAppOptions {
  targetConfig?: TargetConfig;
  backend?: ComposedBackendAdapter;
  runtimeGlobal?: RuntimeGlobalLike & ResolveBasePathOptions['runtimeGlobal'] & CreateClientRouterOptions['runtimeGlobal'];
  telemetrySinks?: ReadonlyArray<(envelope: TelemetryEnvelope) => void>;
  lifecycle?: Partial<DeviceLifecycleHooks>;
}

export function createMediaApp({
  targetConfig,
  backend = createInMemoryBackendAdapter({ flavor: 'jellyfin' }) as unknown as ComposedBackendAdapter,
  runtimeGlobal,
  telemetrySinks = [],
  lifecycle = {},
}: CreateMediaAppOptions = {}): ComposerApp {
  if (!targetConfig || !targetConfig.targetId) {
    throw new TypeError(
      'createMediaApp: targetConfig must contain a valid targetId.',
    );
  }

  const activeBackend = assertMediaBackendContract(
    backend as unknown as Record<string, unknown>,
  ) as unknown as ComposedBackendAdapter;
  const eventBus = createEventBus();
  const bootStages: Array<Record<string, unknown>> = [];

  function recordStage(stage: string, detail: Record<string, unknown> = {}): void {
    const entry = { stage, timestamp: Date.now(), ...detail };
    bootStages.push(entry);
    eventBus.emit('app:boot-stage', entry);
  }

  const runtimeSnapshot = initRuntimeBasePath({ runtimeGlobal, recordStage }) as unknown as Record<string, unknown>;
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

  async function hydrate(): Promise<void> {
    await hydrateFromBackend({
      backend: activeBackend,
      store: services.store,
      syncPlay: services.syncPlay,
      cast: services.cast,
    });
  }

  async function boot(): Promise<{ stop(): void }> {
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
    resolveAsset: (assetPath: string) =>
      resolveStaticAssetUrl(assetPath, { runtimeGlobal }),
    getBootStages: () => bootStages.slice(),
  });
}
