import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { assertRecord, createTargetConfigFixture, loadTargetJson } from '#test-fixtures';
import { OEM_CANVAS_BACKGROUND_COLOR } from '../../../src/shared/styles/themeTokens.ts';
import { buildTvLauncherIconPng, renderTizenConfigXml, renderWebosAppInfo } from '../oemManifests.ts';

describe('oemManifests unit tests', () => {
  it('should generate valid PNG header bytes for TV launcher icons', () => {
    const png = buildTvLauncherIconPng(64);
    assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  });

  it('should render Tizen config.xml and webOS appinfo.json using theme canvas token', () => {
    const cfg = createTargetConfigFixture({
      targetId: 'webos',
      displayName: 'OpenClient LG TV',
      packaging: { format: 'ipk', appId: 'org.openclient.tv', vendor: 'OpenClient' },
    });
    const xml = renderTizenConfigXml(cfg, 'rel-42');
    assert.match(xml, /OpenClient LG TV/);
    assert.match(xml, /rel-42/);

    const rawInfo = assertRecord(JSON.parse(renderWebosAppInfo(cfg, 'rel-42')));
    assert.equal(rawInfo['bgColor'], OEM_CANVAS_BACKGROUND_COLOR);
    assert.equal(rawInfo['id'], 'org.openclient.tv');
  });

  it('should load valid target JSON configs and emit Tizen <widget> & webOS releaseId manifests', async () => {
    const desktop = await loadTargetJson('desktop-web');
    const tizen = await loadTargetJson('tizen');
    const webos = await loadTargetJson('webos');

    assert.equal(desktop.targetId, 'desktop-web');
    assert.equal(tizen.targetId, 'tizen');
    assert.equal(webos.targetId, 'webos');

    assert.match(renderTizenConfigXml(tizen, 'rel-1'), /<widget /);
    const webosInfo = assertRecord(JSON.parse(renderWebosAppInfo(webos, 'rel-1')));
    assert.equal(webosInfo['releaseId'], 'rel-1');
  });
});
