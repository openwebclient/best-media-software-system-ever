#!/usr/bin/env node
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isRecord } from '#utils';
import { runChromeCdpSmoke, type SmokeReport } from './chromeCdpSmoke.ts';
import { resolveLiveVerifyDefaults } from './config/index.ts';

/** CLI configuration for post-deploy live-origin SHA freshness and Chrome CDP hydration checks. */
export interface VerifyOptions {
  readonly url: string;
  readonly expectedSha: string;
  readonly attempts: number;
  readonly intervalMs: number;
  readonly settleMs: number;
}

/** Parses CLI flags for live-origin verification using composition-root defaults. */
export const parseVerifyArgs = (
  argv: readonly string[],
  defaults = resolveLiveVerifyDefaults(),
): VerifyOptions => {
  const get = (flag: string, fallback: string): string => {
    const idx = argv.indexOf(flag);
    const val = idx !== -1 ? argv[idx + 1] : undefined;
    return val || fallback;
  };

  return {
    url: get('--url', defaults.defaultUrl).replace(/\/?$/, '/'),
    expectedSha: get('--expected-sha', defaults.expectedSha).trim(),
    attempts: Number(get('--attempts', '12')),
    intervalMs: Number(get('--interval-ms', '5000')),
    settleMs: Number(get('--settle-ms', '2500')),
  };
};

/** Polls `version.json` on the live origin until `commitSha` matches `expectedSha`. */
export const pollVersionManifest = async (
  opts: VerifyOptions,
  fetchFn: typeof fetch = fetch,
): Promise<{ attempt: number; manifest: Record<string, unknown> }> => {
  let lastSeen: unknown = null;

  for (let i = 1; i <= opts.attempts; i += 1) {
    try {
      const res = await fetchFn(`${opts.url}version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const raw: unknown = await res.json();
        const json = isRecord(raw) ? raw : {};
        lastSeen = json;
        const sha = typeof json['commitSha'] === 'string' ? json['commitSha'] : '';
        if (sha && (!opts.expectedSha || sha === opts.expectedSha || sha.startsWith(opts.expectedSha))) {
          return { attempt: i, manifest: json };
        }
      }
    } catch (err: unknown) {
      lastSeen = { error: err instanceof Error ? err.message : String(err) };
    }

    if (i < opts.attempts) await new Promise<void>((r) => setTimeout(r, opts.intervalMs));
  }

  throw new Error(
    `version.json commitSha mismatch after ${opts.attempts} attempts (expected "${opts.expectedSha}", lastSeen=${JSON.stringify(lastSeen)})`,
  );
};

/** Evaluates whether a Chrome CDP smoke report passes all zero-error and containment invariants. */
export const isSmokeReportPassing = (smoke: SmokeReport): boolean => {
  return (
    smoke.consoleErrors.length === 0 &&
    smoke.pageExceptions.length === 0 &&
    smoke.failedAssets.length === 0 &&
    Boolean(smoke.dom.appNonEmpty) &&
    Boolean(smoke.dom.hasSideNav) &&
    smoke.layoutChecks.length > 0 &&
    smoke.layoutChecks.every((c) => c.ok)
  );
};

const main = async (): Promise<void> => {
  const opts = parseVerifyArgs(process.argv.slice(2));
  const versionCheck = await pollVersionManifest(opts);
  const smoke = await runChromeCdpSmoke(opts.url, opts.settleMs);
  const ok = isSmokeReportPassing(smoke);

  console.log(JSON.stringify({ ok, url: opts.url, versionCheck, ...smoke }, null, 2));
  if (!ok) process.exit(1);
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
