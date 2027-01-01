import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { SbcStepFlowModal } from '@openwebclient/ui-account';
import { startMockJellyfinServer } from '../../../../tests/helpers/mockJellyfinServer.ts';
import { jellyfinConnectionStore } from '../../../shared/state/jellyfinConnectionStore.ts';
import { openJellyfinStepFlowModal } from '../jellyfinStepFlow.ts';

type StepFlowPlugin = NonNullable<Parameters<SbcStepFlowModal['openFlow']>[0]>;

describe('openJellyfinStepFlowModal', () => {
  it('opens <sbc-step-flow-modal> with JellyfinAuthFlowPlugin and authenticates against loopback server', async () => {
    const server = await startMockJellyfinServer({ serverName: 'StepFlow NAS', expectedPassword: 'demo' });
    let capturedPlugin: StepFlowPlugin | undefined;
    let authenticatedCalls = 0;

    const fakeModal = {
      openFlow(plugin: StepFlowPlugin) {
        capturedPlugin = plugin;
      },
    };
    const rootContainer: unknown = {
      ownerDocument: { createElement: () => fakeModal },
      querySelector: () => null,
      appendChild: () => fakeModal,
    };
    const isHtmlElement = (v: unknown): v is HTMLElement => typeof v === 'object' && v !== null;
    assert.ok(isHtmlElement(rootContainer));

    try {
      await openJellyfinStepFlowModal({
        rootContainer,
        defaultServerUrl: server.baseUrl,
        onAuthenticated: () => { authenticatedCalls += 1; },
      });

      const plugin = capturedPlugin;
      assert.ok(plugin, 'Expected openFlow to be called with plugin');
      assert.equal(plugin.id, 'jellyfin-auth');
      assert.equal(plugin.steps.length, 3);

      const ctx = plugin.initialContext?.() ?? {};
      const step1 = plugin.steps[0];
      const step2 = plugin.steps[1];
      const step3 = plugin.steps[2];
      assert.ok(step1 && step2 && step3);

      const badProbe = await step1.validateAndAdvance({ serverUrl: 'not-a-url' }, ctx);
      assert.equal(badProbe.ok, false);

      const okProbe = await step1.validateAndAdvance({ serverUrl: server.baseUrl }, ctx);
      assert.equal(okProbe.ok, true);

      const okMethod = await step2.validateAndAdvance({ method: 'password' }, ctx);
      assert.equal(okMethod.ok, true);

      const badAuth = await step3.validateAndAdvance({ username: 'alex', password: 'wrong' }, ctx);
      assert.equal(badAuth.ok, false);

      const okAuth = await step3.validateAndAdvance({ username: 'alex', password: 'demo' }, ctx);
      assert.equal(okAuth.ok, true);

      await plugin.onComplete?.(ctx);
      assert.equal(authenticatedCalls, 1);
      assert.equal(jellyfinConnectionStore.getConnection()?.serverName, 'StepFlow NAS');
    } finally {
      jellyfinConnectionStore.disconnect();
      await server.close();
    }
  });
});
