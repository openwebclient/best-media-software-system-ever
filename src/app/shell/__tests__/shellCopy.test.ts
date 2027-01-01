import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_SHELL_LABELS, SHELL_LABEL_KEY, isShellLabelKey, resolveShellLabel } from '../shellCopy.ts';

describe('src/app/shell/shellCopy', () => {
  it('validates shell label keys with isShellLabelKey', () => {
    for (const key of Object.values(SHELL_LABEL_KEY)) {
      assert.equal(isShellLabelKey(key), true);
      assert.ok(DEFAULT_SHELL_LABELS[key].length > 0);
    }
    assert.equal(isShellLabelKey('unknown.key'), false);
    assert.equal(isShellLabelKey(42), false);
  });

  it('resolves translator overrides and falls back to English defaults', () => {
    assert.equal(resolveShellLabel(SHELL_LABEL_KEY.GUEST_DISPLAY_NAME), 'Guest');
    assert.equal(
      resolveShellLabel(SHELL_LABEL_KEY.CONNECT_JELLYFIN, (k) =>
        k === SHELL_LABEL_KEY.CONNECT_JELLYFIN ? 'Conectar Jellyfin' : undefined),
      'Conectar Jellyfin',
    );
    assert.equal(resolveShellLabel(SHELL_LABEL_KEY.HOME_TITLE, () => undefined), 'Home');
  });
});
