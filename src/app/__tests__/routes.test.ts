import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createCapabilityMap } from '@openwebclient/backend-contract';
import { createI18n } from '@openwebclient/core/i18n';
import { APP_ROUTES, buildNavItems } from '../routes.ts';

describe('APP_ROUTES and buildNavItems', () => {
  it('should declare wildcard fallback and 1:1 parameterized library/details/player routes with direct renderers', () => {
    assert.ok(APP_ROUTES.some((r) => r.path === '/library/:id' && r.view === 'library' && typeof r.render === 'function'));
    assert.ok(APP_ROUTES.some((r) => r.path === '/details/:id' && r.view === 'details' && typeof r.render === 'function'));
    assert.ok(APP_ROUTES.some((r) => r.path === '/player/:id' && r.view === 'player' && typeof r.render === 'function'));
    assert.ok(APP_ROUTES.some((r) => r.path === '/watch/:id' && r.view === 'player' && typeof r.render === 'function'));
    assert.ok(APP_ROUTES.some((r) => r.path === '/live-tv' && r.view === 'live-tv' && typeof r.render === 'function'));
    assert.ok(APP_ROUTES.some((r) => r.path === '*' && r.view === 'error' && typeof r.render === 'function'));
  });

  it('should toggle admin, plans, libraries, and live-tv items based on backend capabilities', () => {
    const i18n = createI18n({ locale: 'en-US' });
    const full = buildNavItems(createCapabilityMap({ multiLibrary: true, liveTvEpg: true, serverAdmin: true }), i18n);
    const minimal = buildNavItems(createCapabilityMap({ multiLibrary: false, liveTvEpg: false, serverAdmin: false }), i18n);

    assert.ok(full.some((n) => n.path === '/admin'));
    assert.ok(full.some((n) => n.path === '/libraries'));
    assert.equal(full.some((n) => n.path === '/plans'), false);
    assert.ok(minimal.some((n) => n.path === '/plans'));
    assert.equal(minimal.some((n) => n.path === '/libraries'), false);
  });

  it('should declare /history route and gate admin nav across full Jellyfin vs minimal OTT capabilities', () => {
    assert.ok(APP_ROUTES.some((r) => r.path === '/history' && r.view === 'history'));
    const i18n = createI18n({ locale: 'en-US' });

    const jfNav = buildNavItems(
      createCapabilityMap({ multiLibrary: true, liveTvEpg: true, syncPlay: true, remoteCast: true, serverAdmin: true, offlineDownloads: true }),
      i18n,
    );
    const ottNav = buildNavItems(
      createCapabilityMap({ multiLibrary: false, liveTvEpg: false, syncPlay: false, remoteCast: false, serverAdmin: false, offlineDownloads: true }),
      i18n,
    );

    assert.ok(jfNav.some((n) => n.path === '/admin'));
    assert.equal(ottNav.some((n) => n.path === '/admin'), false);
    assert.ok(jfNav.some((n) => n.path === '/comics'));
    assert.ok(jfNav.some((n) => n.path === '/open-media'));
    assert.ok(jfNav.some((n) => n.path === '/auth'));
    assert.ok(ottNav.some((n) => n.path === '/comics'));
    assert.ok(ottNav.some((n) => n.path === '/open-media'));
    assert.ok(ottNav.some((n) => n.path === '/auth'));
  });
});
