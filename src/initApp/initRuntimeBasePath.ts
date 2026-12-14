import {
  getRuntimeBasePathSnapshot,
  type ResolveBasePathOptions,
} from '@build-once-spa/runtime-base-path';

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
    recordStage('runtime-base-path', runtimeSnapshot as unknown as Record<string, unknown>);
  }
  return runtimeSnapshot;
}
