import { getRuntimeBasePathSnapshot } from '@build-once-spa/runtime-base-path';

/**
 * Stage 1 Gate: Resolves runtime base-path, publicPath, and packaged-app mode
 * strictly via `@build-once-spa/runtime-base-path` (RFC-001 §9.1 & §9.3).
 */
export function initRuntimeBasePath({ runtimeGlobal, recordStage } = {}) {
  const runtimeSnapshot = getRuntimeBasePathSnapshot({ runtimeGlobal });
  if (typeof recordStage === 'function') {
    recordStage('runtime-base-path', runtimeSnapshot);
  }
  return runtimeSnapshot;
}
