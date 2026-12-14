import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createI18n } from 'shared-browser-client-components';
import { renderTizenConfigXml, renderWebosAppInfo } from '../release/oemManifests.js';
import { APP_ROUTES, buildNavItems } from '../routes.js';
import { loadTargetJson } from './fixtures.mjs';

describe('Routes, Target Configs & OEM Release Manifests', () => {
  it('declares all canonical routes including /history and builds capability-gated navigation', () => {
    assert.ok(APP_ROUTES.some((r) => r.path === '/history' && r.view === 'history'));
    const i18n = createI18n({ locale: 'en-US' });

    const jfNav = buildNavItems(
      { multiLibrary: true, liveTvEpg: true, syncPlay: true, remoteCast: true, serverAdmin: true, offlineDownloads: true },
      i18n,
    );
    const ottNav = buildNavItems(
      { multiLibrary: false, liveTvEpg: false, syncPlay: false, remoteCast: false, serverAdmin: false, offlineDownloads: true },
      i18n,
    );

    assert.ok(jfNav.some((n) => n.path === '/admin'));
    assert.equal(ottNav.some((n) => n.path === '/admin'), false);
  });

  it('loads valid target JSON configs and emits Tizen config.xml & webOS appinfo.json manifests', async () => {
    const desktop = await loadTargetJson('desktop-web');
    const tizen = await loadTargetJson('tizen');
    const webos = await loadTargetJson('webos');

    assert.equal(desktop.targetId, 'desktop-web');
    assert.equal(tizen.targetId, 'tizen');
    assert.equal(webos.targetId, 'webos');

    assert.match(renderTizenConfigXml(tizen, 'rel-1'), /<widget /);
    assert.equal(JSON.parse(renderWebosAppInfo(webos, 'rel-1')).releaseId, 'rel-1');
  });
});
