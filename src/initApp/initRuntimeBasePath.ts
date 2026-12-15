import {
  getRuntimeBasePathSnapshot,
  type ResolveBasePathOptions,
} from '@build-once-spa/runtime-base-path';

/** Boot-stage options for capturing the immutable runtime base-path resolution snapshot. */
export interface InitRuntimeBasePathOptions {
  runtimeGlobal?: ResolveBasePathOptions['runtimeGlobal'];
  recordStage?: (stage: string, detail?: Record<string, unknown>) => void;
}

export function initRuntimeBasePath({
  runtimeGlobal,
  recordStage,
}: InitRuntimeBasePathOptions = {}) {
  const runtimeSnapshot = getRuntimeBasePathSnapshot({ runtimeGlobal });
  if (typeof recordStage === 'function') {
    recordStage('runtime-base-path', { ...runtimeSnapshot });
  }
  return runtimeSnapshot;
}
