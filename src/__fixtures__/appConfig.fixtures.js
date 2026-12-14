import { mockFactory } from 'shared-browser-client-components';

export const mockTargetConfig = (args = {}) =>
  mockFactory({
    targetId: 'desktop-web',
    displayName: 'OpenClient Media — Test Target',
    featureFlags: {
      multiProfile: true,
      skipIntro: true,
      upNext: true,
    },
    deviceOverrides: {},
    ...args,
  })(args);
