import { createSpaBootPipeline } from '@build-once-spa/app-boot';
import { APP_VIEW_ID } from '@openwebclient/app-kit/routing';
import { createClientRouter, type CreateClientRouterOptions, type RouteDefinition } from '@build-once-spa/client-router';
import { resolveStaticAssetUrl, type ResolveBasePathOptions } from '@build-once-spa/runtime-base-path';
import { assertMediaBackendContract } from '@openwebclient/backend-contract';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import { createEventBus } from '@openwebclient/core/eventBus';
import type { TelemetryEnvelope } from '@openwebclient/core/types';
import type { DeviceLifecycleHooks, RuntimeGlobalLike } from '@openwebclient/platform/types';
import { resolveNotificationAutoDismissMs } from '@openwebclient/ui-chrome/chrome';
import { hydrateFromBackend } from './bootstrap/hydrateBackend.ts';
import { APP_ROUTE_METADATA, assertRoutesCoveredByRegistry } from './composerRoutes.ts';
import { createMediaActionsController } from './controllers/mediaActionsController.ts';
import { initDeviceInfo, initRuntimeBasePath, initStoreAndPlugins } from './initApp/index.ts';
import { ensureComposerComponentsForView, registerComponentGroup } from './lazyComponentGroups.ts';
import {
  APP_EVENTS,
  BACKEND_FLAVOR,
  type ComposedBackendAdapter,
  type ComposerApp,
  type TargetConfig,
} from '#types';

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
  backend = createInMemoryBackendAdapter({ flavor: BACKEND_FLAVOR.JELLYFIN }),
  runtimeGlobal,
  telemetrySinks = [],
  lifecycle = {},
  notificationAutoDismissMs,
}: Readonly<CreateMediaAppOptions> = {}): ComposerApp => {
  if (!targetConfig?.targetId) throw new TypeError('Missing targetId');
  assertRoutesCoveredByRegistry(routes, routes === APP_ROUTE_METADATA);

  const activeBackend = assertMediaBackendContract(backend);
  const eventBus = createEventBus();
  const bootStages: Array<Record<string, unknown>> = [];

  const recordStage = (stage: string, detail: Record<string, unknown> = {}): void => {
    const entry = { stage, timestamp: Date.now(), ...detail };
    bootStages.push(entry);
    eventBus.emit(APP_EVENTS.APP_BOOT_STAGE, entry);
  };

  const rtOpt = runtimeGlobal !== undefined ? { runtimeGlobal } : {};
  const runtimeSnapshot: Record<string, unknown> = {
    ...initRuntimeBasePath({ ...rtOpt, recordStage }),
  };

  const { deviceContext, inputManager } = initDeviceInfo({
    targetConfig, backend: activeBackend, eventBus, ...rtOpt, lifecycle, recordStage,
  });

  const services = initStoreAndPlugins({ targetConfig, backend: activeBackend, deviceContext, eventBus, telemetrySinks, recordStage });
  const router = createClientRouter({ routes, eventBus, ...rtOpt });
  const actions = createMediaActionsController({ backend: activeBackend, deviceContext, router, ...services });
  const hydrate = (): Promise<void> => hydrateFromBackend({ backend: activeBackend, store: services.store, syncPlay: services.syncPlay, cast: services.cast });

  const boot = async (): Promise<{ stop(): void; dispose(): Promise<void> }> => {
    let viewTags: string[] = [];
    const syncPlayer = (r: ReturnType<typeof router.getCurrent>) =>
      (r.matched?.view === APP_VIEW_ID.PLAYER ? actions.hydratePlayerRoute(r.params['id'] ?? '') : undefined);

    const pipeline = createSpaBootPipeline({
      pageHideTarget: null,
      onPhase: (entry) => {
        if (entry.phase !== 'env' && entry.phase !== 'dispose') recordStage(entry.phase, { ...entry });
      },
      prepare: async () => registerComponentGroup('shell'),
      services: async () => { await hydrate(); },
      mount: () => ({ stopRouter: router.start(), initialRoute: router.getCurrent() }),
      preloadRoute: async ({ mounted }) => {
        viewTags = await ensureComposerComponentsForView(mounted.initialRoute.matched?.view || 'home');
        await syncPlayer(mounted.initialRoute);
      },
      start: ({ prepared, mounted, onDispose }) => {
        const unsubPlayer = router.subscribe((r) => { void syncPlayer(r); });
        const meta = { targetId: deviceContext.targetId, backendId: activeBackend.id, basePath: router.basePath };
        recordStage('ready', { registeredComponentCount: new Set([...prepared, ...viewTags]).size, initialRoute: mounted.initialRoute.path, backendId: activeBackend.id });
        services.telemetry.track('app:ready', { ...meta, packaged: router.packaged });
        eventBus.emit(APP_EVENTS.APP_READY, { ...meta, bootStages: bootStages.slice() });
        onDispose(unsubPlayer);
      },
    });

    const handle = await pipeline.boot();
    const dispose = (): Promise<void> => {
      if (!handle.isDisposed()) {
        handle.mounted.stopRouter();
        services.pluginRegistry.destroyAll();
      }
      return handle.dispose();
    };
    return { stop: () => { void dispose(); }, dispose };
  };

  return Object.freeze({
    targetConfig, backend: activeBackend, runtimeSnapshot, deviceContext, eventBus,
    notificationAutoDismissMs: resolveNotificationAutoDismissMs(notificationAutoDismissMs),
    ...services, ...actions, inputManager, router, boot, hydrateFromBackend: hydrate,
    resolveAsset: (assetPath: string) => resolveStaticAssetUrl(assetPath, rtOpt),
    getBootStages: () => bootStages.slice(),
  });
};
