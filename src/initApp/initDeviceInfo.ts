import { getRuntimeBasePathSnapshot, type ResolveBasePathOptions } from '@build-once-spa/runtime-base-path';
import {
  createClientRouter, createDeviceContext, createInputManager,
  type CreateClientRouterOptions, type DeviceLifecycleHooks, type EventBus, type RouteDefinition, type RuntimeGlobalLike,
} from 'shared-browser-client-components';
import { APP_ROUTES } from '../routes.ts';
import type { ComposedBackendAdapter, TargetConfig } from '#types';

/** Boot-stage options for capturing the immutable runtime base-path resolution snapshot. */
export interface InitRuntimeBasePathOptions {
  runtimeGlobal?: ResolveBasePathOptions['runtimeGlobal'];
  recordStage?: (stage: string, detail?: Record<string, unknown>) => void;
}

/** Boot-stage options for resolving target device capabilities and input mode detection. */
export interface InitDeviceInfoOptions {
  targetConfig?: TargetConfig;
  backend?: Pick<ComposedBackendAdapter, 'id'>;
  eventBus?: EventBus | null;
  runtimeGlobal?: RuntimeGlobalLike | null;
  lifecycle?: Partial<DeviceLifecycleHooks>;
  recordStage?: (stage: string, detail?: Record<string, unknown>) => void;
}

/** Boot-stage options for initializing the client-side route table and runtime history adapter. */
export interface InitAppRouterOptions {
  eventBus?: EventBus | null;
  runtimeGlobal?: CreateClientRouterOptions['runtimeGlobal'];
  routes?: ReadonlyArray<RouteDefinition>;
}

export function initRuntimeBasePath({ runtimeGlobal, recordStage }: InitRuntimeBasePathOptions = {}) {
  const runtimeSnapshot = getRuntimeBasePathSnapshot(runtimeGlobal !== undefined ? { runtimeGlobal } : {});
  recordStage?.('runtime-base-path', { ...runtimeSnapshot });
  return runtimeSnapshot;
}

export function initDeviceInfo({ targetConfig, backend, eventBus, runtimeGlobal, lifecycle = {}, recordStage }: InitDeviceInfoOptions) {
  if (!targetConfig?.targetId) throw new TypeError('initDeviceInfo requires a non-empty targetId.');

  const deviceContext = createDeviceContext({
    targetId: targetConfig.targetId,
    overrides: targetConfig.deviceOverrides || {},
    ...(runtimeGlobal !== undefined ? { runtimeGlobal } : {}),
    lifecycle,
  });

  const inputManager = createInputManager({
    ...(eventBus !== undefined ? { eventBus } : {}),
    deviceContext,
  });

  recordStage?.('device-and-backend', { targetId: deviceContext.targetId, clientClass: deviceContext.clientClass, inputMode: inputManager.getMode(), packagedRuntime: deviceContext.packagedRuntime, backendId: backend?.id });
  return { deviceContext, inputManager };
}

export function initAppRouter({ eventBus, runtimeGlobal, routes = APP_ROUTES }: InitAppRouterOptions = {}) {
  return createClientRouter({
    routes,
    ...(eventBus !== undefined ? { eventBus } : {}),
    ...(runtimeGlobal !== undefined ? { runtimeGlobal } : {}),
  });
}
