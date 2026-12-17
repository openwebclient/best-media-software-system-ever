import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mockFactory } from 'shared-browser-client-components';
import type { TargetConfig } from '../types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, '../..');

export type TargetConfigFixture = TargetConfig & { deliveryMode?: string };

export const createTargetConfigFixture = mockFactory<TargetConfigFixture>({
  targetId: 'desktop-web',
  displayName: 'OpenClient Media (Desktop Web)',
  deliveryMode: 'hosted',
  authMode: 'email',
  featureFlags: { multiProfile: true, skipIntro: true, upNext: true },
});

export async function loadTargetJson(targetId: string): Promise<TargetConfigFixture> {
  return JSON.parse(
    await fs.readFile(path.join(REPO_ROOT, 'targets', `${targetId}.json`), 'utf8'),
  );
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
}

export function assertRecord(value: unknown, msg?: string): Record<string, unknown> {
  if (!isRecord(value)) {
    assert.fail(msg ?? 'Expected object record');
  }
  return value;
}

export function assertString(value: unknown, msg?: string): string {
  if (typeof value !== 'string') {
    assert.fail(msg ?? `Expected string, got ${typeof value}`);
  }
  return value;
}

export function requireHeroId(hero: Record<string, unknown> | null): string {
  if (!hero || typeof hero['id'] !== 'string') {
    assert.fail('Expected catalog hero with string id');
  }
  return hero['id'];
}

export function requireMediaRef(entry: Record<string, unknown> | null): { id: string; title?: string } {
  if (!entry || typeof entry['id'] !== 'string') {
    assert.fail('Expected media entry with string id');
  }
  return typeof entry['title'] === 'string'
    ? { id: entry['id'], title: entry['title'] }
    : { id: entry['id'] };
}
