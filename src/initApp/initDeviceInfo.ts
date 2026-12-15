import {
  createDeviceContext,
  createInputManager,
  type DeviceLifecycleHooks,
  type EventBus,
  type RuntimeGlobalLike,
} from 'shared-browser-client-components';
import type { ComposedBackendAdapter, TargetConfig } from '../types.ts';

/** Boot-stage options for resolving target device capabilities and input mode detection. */
export interface InitDeviceInfoOptions {
  targetConfig?: TargetConfig;
  backend?: Pick<ComposedBackendAdapter, 'id'>;
  eventBus?: EventBus | null;
  runtimeGlobal?: RuntimeGlobalLike | null;
  lifecycle?: Partial<DeviceLifecycleHooks>;
  recordStage?: (stage: string, detail?: Record<string, unknown>) => void;
}

export function initDeviceInfo({
  targetConfig,
  backend,
  eventBus,
  runtimeGlobal,
  lifecycle = {},
  recordStage,
}: InitDeviceInfoOptions) {
  if (!targetConfig?.targetId) {
    throw new TypeError(
      'initDeviceInfo: targetConfig must contain a non-empty targetId',
    );
  }

  const deviceContext = createDeviceContext({
    targetId: targetConfig.targetId,
    overrides: targetConfig.deviceOverrides || {},
    runtimeGlobal,
    lifecycle,
  });
  const inputManager = createInputManager({ eventBus, deviceContext });

  if (typeof recordStage === 'function') {
    recordStage('device-and-backend', {
      targetId: deviceContext.targetId,
      clientClass: deviceContext.clientClass,
      inputMode: inputManager.getMode(),
      packagedRuntime: deviceContext.packagedRuntime,
      backendId: backend?.id,
    });
  }

  return { deviceContext, inputManager };
}
