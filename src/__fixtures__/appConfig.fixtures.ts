import { mockFactory } from 'shared-browser-client-components';
import type { TargetConfig } from '../types.ts';

export const mockTargetConfig = (args: Partial<TargetConfig> = {}): TargetConfig =>
  mockFactory<Record<string, unknown>>({
    targetId: 'desktop-web',
    displayName: 'OpenClient Media — Test Target',
    featureFlags: {
      multiProfile: true,
      skipIntro: true,
      upNext: true,
    },
    deviceOverrides: {},
    ...args,
  })(args) as unknown as TargetConfig;
