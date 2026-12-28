import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createCapabilityMap } from '@openwebclient/backend-contract';
import { createI18n } from '@openwebclient/core/i18n';
import { buildNavItems } from '#app/navItems';
import { renderPhotosView } from '../photosView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('[SPEC-VIS-001] photosView and navigation completeness', () => {
  it('renders /photos with real non-example.com URLs and exposes /comics and /auth in nav', async () => {
    const nav = buildNavItems(createCapabilityMap({ multiLibrary: false, liveTvEpg: true, serverAdmin: false }), createI18n({ locale: 'en-US' }));
    assert.ok(nav.some((i) => i.path === '/comics'));
    assert.ok(nav.some((i) => i.path === '/auth'));

    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderPhotosView({ app, view: 'photos', route: { path: '/photos', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    const el = created.find((e) => e.tagName === 'SBC-PHOTO-VIEWER');
    const photos = el && Array.isArray(el['photos']) ? el['photos'] : [];
    assert.ok(photos.length >= 2);
    for (const p of photos) {
      const url = typeof p === 'object' && p !== null ? String(Reflect.get(p, 'url') ?? '') : '';
      assert.ok(url.length > 0 && !url.includes('example.com'), `unexpected photo url: ${url}`);
    }
  });
});
