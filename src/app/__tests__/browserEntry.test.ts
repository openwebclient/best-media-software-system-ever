import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createTargetConfigFixture } from '../../__tests__/fixtures.ts';
import { createSelectedBackend, parseTargetConfigPayload, runBrowserEntry, withTarget } from '../browserEntry.ts';

describe('browserEntry helpers', () => {
  it('should parse valid target manifests and reject invalid payloads', () => {
    const parsed = parseTargetConfigPayload({
      targetId: 'tizen',
      displayName: 'Samsung Tizen TV',
      authMode: 'quick-connect',
      featureFlags: { virtualKeyboard: true },
    });
    assert.equal(parsed.targetId, 'tizen');
    assert.equal(parsed.displayName, 'Samsung Tizen TV');
    assert.equal(parsed.authMode, 'quick-connect');
    assert.throws(() => parseTargetConfigPayload({}), /missing targetId/);
  });

  it('should apply TV safe-area insets and virtual keyboard flags when switching to TV targets', () => {
    const base = createTargetConfigFixture();
    const tv = withTarget(base, 'tizen');
    assert.equal(tv.targetId, 'tizen');
    assert.equal(tv.deviceOverrides?.safeAreaInsetPx, 32);
    assert.equal(tv.featureFlags?.['virtualKeyboard'], true);

    const desktop = withTarget(tv, 'desktop-web');
    assert.equal(desktop.deviceOverrides?.safeAreaInsetPx, 0);
    assert.equal(desktop.featureFlags?.['virtualKeyboard'], false);
  });

  it('should construct jellyfin, ott, jellyfin-live, and ott-live backend adapters via DI', () => {
    assert.equal(createSelectedBackend('jellyfin', null).id, 'jellyfin-in-memory');
    assert.equal(createSelectedBackend('ott', null).id, 'streaming-ott-in-memory');
    assert.equal(createSelectedBackend('jellyfin-live', 'http://localhost:8096').id, 'jellyfin');
    assert.equal(createSelectedBackend('ott-live', 'https://api.ott.example.com').id, 'streaming-ott');
  });

  it('should no-op safely in SSR/Node environments where window and document are absent', () => {
    assert.doesNotThrow(() => runBrowserEntry());
  });
});
