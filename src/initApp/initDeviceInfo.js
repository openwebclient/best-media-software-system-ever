import {
  createDeviceContext,
  createInputManager,
} from 'shared-browser-client-components';

/**
 * Stage 2 Gate: Instantiates platform capability contract (`DeviceContext`)
 * and unified spatial/pointer/gamepad `InputManager` (RFC-001 §6.1 & §9.3).
 */
export function initDeviceInfo({
  targetConfig,
  backend,
  eventBus,
  runtimeGlobal,
  lifecycle = {},
  recordStage,
}) {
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
