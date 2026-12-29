import { createClientRouter, type CreateClientRouterOptions, type RouteDefinition } from '@build-once-spa/client-router';
import { resolveStaticAssetUrl, type ResolveBasePathOptions } from '@build-once-spa/runtime-base-path';
import { assertMediaBackendContract, createInMemoryBackendAdapter } from '@openwebclient/backend-contract';
import { createEventBus, type TelemetryEnvelope } from '@openwebclient/core';
import type { DeviceLifecycleHooks, RuntimeGlobalLike } from '@openwebclient/platform';
import { ensureComposerComponentsForView, registerComponentGroup } from './lazyComponentGroups.ts';
import { hydrateFromBackend } from './bootstrap/hydrateBackend.ts';
import { createMediaActionsController } from './controllers/mediaActionsController.ts';
import { initDeviceInfo, initRuntimeBasePath, initStoreAndPlugins } from './initApp/index.ts';
import { APP_ROUTE_METADATA } from './routeTable.ts';
import { resolveNotificationAutoDismissMs } from './shell/notificationAutoDismiss.ts';
import type { ComposedBackendAdapter, ComposerApp, TargetConfig } from '#types';

/** Composition root options for target profile, routes, injected backend, runtime globals, and telemetry sinks. */
export interface CreateMediaAppOptions {
  targetConfig?: TargetConfig;
  routes?: ReadonlyArray<RouteDefinition>;
  backend?: ComposedBackendAdapter;
  runtimeGlobal?: RuntimeGlobalLike & ResolveBasePathOptions['runtimeGlobal'] & CreateClientRouterOptions['runtimeGlobal'];
  telemetrySinks?: ReadonlyArray<(envelope: TelemetryEnvelope) => void>;
  lifecycle?: Partial<DeviceLifecycleHooks>;
  /** Toast auto-dismiss timeout in milliseconds (default `DEFAULT_NOTIFICATION_AUTO_DISMISS_MS`; `0` disables). */
  notificationAutoDismissMs?: number;
}

/** Creates the media composer application without statically pulling synchronous all-view bundles. */
export const createComposerApp = ({
  targetConfig,
  routes = APP_ROUTE_METADATA,
  backend = createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
  runtimeGlobal,
  telemetrySinks = [],
  lifecycle = {},
  notificationAutoDismissMs,
}: CreateMediaAppOptions = {}): ComposerApp => {
  if (!targetConfig?.targetId) throw new TypeError('Missing targetId');

  const activeBackend = assertMediaBackendContract(backend);
  const eventBus = createEventBus();
  const bootStages: Array<Record<string, unknown>> = [];

  const recordStage = (stage: string, detail: Record<string, unknown> = {}): void => {
    const entry = { stage, timestamp: Date.now(), ...detail };
    bootStages.push(entry);
    eventBus.emit('app:boot-stage', entry);
  };

  const runtimeSnapshot: Record<string, unknown> = {
    ...initRuntimeBasePath({ ...(runtimeGlobal !== undefined ? { runtimeGlobal } : {}), recordStage }),
  };

  const { deviceContext, inputManager } = initDeviceInfo({
    targetConfig, backend: activeBackend, eventBus,
    ...(runtimeGlobal !== undefined ? { runtimeGlobal } : {}),
    lifecycle, recordStage,
  });

  const services = initStoreAndPlugins({ targetConfig, backend: activeBackend, deviceContext, eventBus, telemetrySinks, recordStage });
  const router = createClientRouter({
    routes,
    eventBus,
    ...(runtimeGlobal !== undefined ? { runtimeGlobal } : {}),
  });
  const actions = createMediaActionsController({ backend: activeBackend, deviceContext, router, ...services });

  const hydrate = (): Promise<void> => hydrateFromBackend({ backend: activeBackend, store: services.store, syncPlay: services.syncPlay, cast: services.cast });

  const boot = async (): Promise<{ stop(): void }> => {
    const shellTags = await registerComponentGroup('shell');
    await hydrate();

    const stopRouter = router.start();
    const initialRoute = router.getCurrent();
    const initialView = initialRoute.matched?.view || 'home';
    const viewTags = await ensureComposerComponentsForView(initialView);

    if (initialRoute.matched?.view === 'player') {
      await actions.hydratePlayerRoute(initialRoute.params['id'] ?? '');
    }

    const unsubscribePlayerRoute = router.subscribe((route) => {
      if (route.matched?.view === 'player') void actions.hydratePlayerRoute(route.params['id'] ?? '');
    });
    const meta = { targetId: deviceContext.targetId, backendId: activeBackend.id, basePath: router.basePath };
    const registeredComponentCount = new Set([...shellTags, ...viewTags]).size;

    recordStage('ready', { registeredComponentCount, initialRoute: initialRoute.path, backendId: activeBackend.id });
    services.telemetry.track('app:ready', { ...meta, packaged: router.packaged });
    eventBus.emit('app:ready', { ...meta, bootStages: bootStages.slice() });

    return { stop: () => { unsubscribePlayerRoute(); stopRouter(); services.pluginRegistry.destroyAll(); } };
  };

  return Object.freeze({
    targetConfig, backend: activeBackend, runtimeSnapshot, deviceContext, eventBus,
    notificationAutoDismissMs: resolveNotificationAutoDismissMs(notificationAutoDismissMs),
    ...services, ...actions, inputManager, router, boot, hydrateFromBackend: hydrate,
    resolveAsset: (assetPath: string) => resolveStaticAssetUrl(assetPath, runtimeGlobal !== undefined ? { runtimeGlobal } : {}),
    getBootStages: () => bootStages.slice(),
  });
};
