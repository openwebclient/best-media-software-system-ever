import { getRuntimeBasePathSnapshot, type ResolveBasePathOptions } from '@build-once-spa/runtime-base-path';
import type { EventBus } from '@openwebclient/core/types';
import { createDeviceContext } from '@openwebclient/platform/deviceContext';
import { createInputManager } from '@openwebclient/platform/input';
import type { DeviceLifecycleHooks, RuntimeGlobalLike } from '@openwebclient/platform/types';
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

export const initRuntimeBasePath = ({ runtimeGlobal, recordStage }: InitRuntimeBasePathOptions = {}) => {
  const runtimeSnapshot = getRuntimeBasePathSnapshot(runtimeGlobal !== undefined ? { runtimeGlobal } : {});
  recordStage?.('runtime-base-path', { ...runtimeSnapshot });
  return runtimeSnapshot;
};

/** Boot-stage feature flags gating lazy device-lab module loading. */
export const DEVICE_FEATURE_FLAG = /*#__PURE__*/ Object.freeze({
  TV_DEVICE_LAB: 'tvDeviceLab',
} as const);

/** Closed union of device boot-stage feature flag keys. */
export type DeviceFeatureFlag = (typeof DEVICE_FEATURE_FLAG)[keyof typeof DEVICE_FEATURE_FLAG];

export const initDeviceInfo = ({ targetConfig, backend, eventBus, runtimeGlobal, lifecycle = {}, recordStage }: InitDeviceInfoOptions) => {
  if (!targetConfig?.targetId) throw new TypeError('non-empty targetId');

  if (targetConfig.featureFlags?.[DEVICE_FEATURE_FLAG.TV_DEVICE_LAB]) void import('../../features/device/index.ts');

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
};
