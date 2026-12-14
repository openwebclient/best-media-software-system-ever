import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mockFactory } from 'shared-browser-client-components';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '../..');

export const createTargetConfigFixture = mockFactory({
  targetId: 'desktop-web',
  displayName: 'OpenClient Media (Desktop Web)',
  deliveryMode: 'hosted',
  authMode: 'email',
  featureFlags: { multiProfile: true, skipIntro: true, upNext: true },
});

export async function loadTargetJson(targetId) {
  return JSON.parse(
    await fs.readFile(path.join(REPO_ROOT, 'targets', `${targetId}.json`), 'utf8'),
  );
}
