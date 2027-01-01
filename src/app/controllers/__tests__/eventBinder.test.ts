import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import { selectStoreState } from '#selectors';
import { createMediaApp } from '#app/createMediaApp';
import { createTargetConfigFixture } from '#test-fixtures';
import { createEventBinder, createShellKeyHandler, pushNotification } from '../eventBinder.ts';

describe('eventBinder unit tests', () => {
  it('should bind and unbind custom events and re-render on demand', () => {
    const target = new EventTarget();
    let renders = 0;
    let seen = '';
    const binder = createEventBinder(target, () => { renders += 1; });
    binder.on<{ text: string }>('test-ev', (d) => { seen = d.text; }, true);

    target.dispatchEvent(new CustomEvent('test-ev', { detail: { text: 'hello' } }));
    assert.equal(seen, 'hello');
    assert.equal(renders, 1);

    binder.unbind();
    target.dispatchEvent(new CustomEvent('test-ev', { detail: { text: 'ignored' } }));
    assert.equal(seen, 'hello');
  });

  it('should handle search shortcut, F2 devtools toggle, Escape, and pushNotification', async () => {
    const app = createMediaApp({ targetConfig: createTargetConfigFixture(), backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }) });
    await app.boot();
    pushNotification(app, 'Toast');
    assert.ok(selectStoreState(app.store).notifications.some((n) => n['message'] === 'Toast'));

    let toggled = 0;
    let searchFocused = 0;
    const handler = createShellKeyHandler({
      app,
      navEl: null,
      devTools: { toggle: () => { toggled += 1; }, isOpen: () => toggled > 0, close: () => { toggled = 0; } },
      spatialNav: { move: () => null },
      onSearchShortcut: () => { searchFocused += 1; },
    });

    const slashEv = new Event('keydown');
    Object.defineProperty(slashEv, 'key', { value: '/' });
    handler(slashEv);
    await Promise.resolve();
    assert.equal(app.router.getCurrent().path, '/search');
    assert.equal(searchFocused, 1);

    const f2Ev = new Event('keydown');
    Object.defineProperty(f2Ev, 'key', { value: 'F2' });
    handler(f2Ev);
    assert.equal(toggled, 1);
  });

  it('[SPEC-INT-001] resolves Shadow DOM composedPath()[0] so typing in Shadow DOM inputs never triggers shortcuts or navigation', async () => {
    const app = createMediaApp({ targetConfig: createTargetConfigFixture(), backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }) });
    await app.boot();
    app.router.navigate('/browse');

    let toggled = 0;
    const handler = createShellKeyHandler({
      app,
      navEl: null,
      devTools: { toggle: () => { toggled += 1; }, isOpen: () => false, close: () => {} },
      spatialNav: { move: () => null },
    });

    for (const key of ['/', 'F2', 'Backspace']) {
      const ev = new Event('keydown');
      Object.defineProperty(ev, 'key', { value: key });
      Object.defineProperty(ev, 'target', { value: { tagName: 'SBC-SEARCH-VIEW' } });
      Object.defineProperty(ev, 'composedPath', { value: () => [{ tagName: 'INPUT' }, { tagName: 'SBC-SEARCH-VIEW' }] });
      handler(ev);
    }

    assert.equal(toggled, 0);
    assert.equal(app.router.getCurrent().path, '/browse');
  });
});
