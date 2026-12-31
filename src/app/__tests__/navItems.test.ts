import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createCapabilityMap } from '@openwebclient/backend-contract';
import { createI18n } from '@openwebclient/core/i18n';
import { APP_ROUTE_METADATA } from '../composerRoutes.ts';
import { assertNavItemsCoveredByRoutes, buildNavItems } from '../navItems.ts';

describe('buildNavItems', () => {
  it('toggles admin, plans, libraries, and live-tv items and exposes /comics and /open-media', () => {
    const i18n = createI18n({ locale: 'en-US' });
    const full = buildNavItems(createCapabilityMap({ multiLibrary: true, liveTvEpg: true, serverAdmin: true }), i18n);
    const minimal = buildNavItems(createCapabilityMap({ multiLibrary: false, liveTvEpg: false, serverAdmin: false }), i18n);

    assert.ok(full.some((n) => n.path === '/admin'));
    assert.ok(full.some((n) => n.path === '/libraries'));
    assert.equal(full.some((n) => n.path === '/plans'), false);
    assert.ok(minimal.some((n) => n.path === '/plans'));
    assert.equal(minimal.some((n) => n.path === '/libraries'), false);
    assert.ok(full.some((n) => n.path === '/comics' && n.label === 'Comics & Manga'));
    assert.ok(minimal.some((n) => n.path === '/open-media' && n.label === 'Open Media'));
    assert.ok(minimal.some((n) => n.path === '/auth'));

    assert.doesNotThrow(() => assertNavItemsCoveredByRoutes(full, APP_ROUTE_METADATA));
    assert.doesNotThrow(() => assertNavItemsCoveredByRoutes(minimal, APP_ROUTE_METADATA));
    assert.throws(
      () => assertNavItemsCoveredByRoutes([{ path: '/dead-nav-link' }], APP_ROUTE_METADATA),
      /Dead nav/,
    );
  });
});
