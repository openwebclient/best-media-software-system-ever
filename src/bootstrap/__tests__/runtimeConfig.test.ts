import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  renderOpenClientConfigScript,
  resolveRuntimeBootConfig,
} from '../runtimeConfig.ts';

describe('Runtime Drop-In Config (Docker & Jellyfin --webdir)', () => {
  describe('resolveRuntimeBootConfig precedence', () => {
    it('should default to in-memory jellyfin mode when no query or injected config is present', () => {
      const cfg = resolveRuntimeBootConfig({ search: '', origin: 'http://localhost:8080' });
      assert.deepEqual(cfg, { mode: 'jellyfin', serverUrl: null, uiMode: 'web' });
    });

    it('should promote to jellyfin-live and resolve same-origin when injected config targets --webdir', () => {
      const cfg = resolveRuntimeBootConfig({
        origin: 'http://media.lan:8096',
        injectedConfig: { serverUrl: 'same-origin' },
      });
      assert.deepEqual(cfg, { mode: 'jellyfin-live', serverUrl: 'http://media.lan:8096', uiMode: 'web' });
    });

    it('should resolve relative reverse-proxy paths like /jellyfin against browser origin', () => {
      const cfg = resolveRuntimeBootConfig({
        origin: 'http://localhost:8080',
        injectedConfig: { backendMode: 'jellyfin-live', serverUrl: '/jellyfin' },
      });
      assert.deepEqual(cfg, { mode: 'jellyfin-live', serverUrl: 'http://localhost:8080/jellyfin', uiMode: 'web' });
    });

    it('should let URL ?backend and ?server override injected Docker config', () => {
      const cfg = resolveRuntimeBootConfig({
        search: '?backend=ott-live&server=https://ott.example.com',
        origin: 'http://localhost:8080',
        injectedConfig: { backendMode: 'jellyfin-live', serverUrl: '/jellyfin' },
      });
      assert.deepEqual(cfg, { mode: 'ott-live', serverUrl: 'https://ott.example.com', uiMode: 'web' });
    });

    it('should enable 10-foot tv uiMode via ?ui=tv query param or injected TV package config', () => {
      assert.equal(resolveRuntimeBootConfig({ search: '?ui=tv' }).uiMode, 'tv');
      assert.equal(resolveRuntimeBootConfig({ injectedConfig: { uiMode: 'tv' } }).uiMode, 'tv');
    });
  });

  describe('renderOpenClientConfigScript serialization', () => {
    it('should escape HTML script-breaking characters cleanly', () => {
      const js = renderOpenClientConfigScript({
        backendMode: 'jellyfin-live',
        serverUrl: 'https://jf.local/?x=</script>&y=1',
      });
      assert.equal(js.includes('</script>'), false);
      assert.ok(js.includes('window.__OPENCLIENT_CONFIG__'));
      assert.ok(js.includes('\\u003c/script\\u003e'));
    });
  });
});
