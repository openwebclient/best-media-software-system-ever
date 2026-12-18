#!/usr/bin/env node
import { runChromeCdpSmoke } from './chromeCdpSmoke.ts';

/** CLI configuration for post-deploy live-origin SHA freshness and Chrome CDP hydration checks. */
interface VerifyOptions {
  readonly url: string;
  readonly expectedSha: string;
  readonly attempts: number;
  readonly intervalMs: number;
  readonly settleMs: number;
}

const DEFAULT_URL = 'https://openwebclient.github.io/best-media-software-system-ever/';

function parseArgs(argv: readonly string[]): VerifyOptions {
  const get = (flag: string, fallback: string): string => {
    const idx = argv.indexOf(flag);
    return idx !== -1 && argv[idx + 1] ? argv[idx + 1]! : fallback;
  };

  return {
    url: get('--url', DEFAULT_URL).replace(/\/?$/, '/'),
    expectedSha: get('--expected-sha', process.env['GITHUB_SHA'] || '').trim(),
    attempts: Number(get('--attempts', '12')),
    intervalMs: Number(get('--interval-ms', '5000')),
    settleMs: Number(get('--settle-ms', '2500')),
  };
}

async function pollVersionManifest(
  opts: VerifyOptions,
): Promise<{ attempt: number; manifest: Record<string, unknown> }> {
  let lastSeen: unknown = null;

  for (let i = 1; i <= opts.attempts; i += 1) {
    try {
      const res = await fetch(`${opts.url}version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const json = (await res.json()) as Record<string, unknown>;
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
}

async function main(): Promise<void> {
  const opts = parseArgs(process.argv.slice(2));
  const versionCheck = await pollVersionManifest(opts);
  const smoke = await runChromeCdpSmoke(opts.url, opts.settleMs);

  const ok =
    smoke.consoleErrors.length === 0 &&
    smoke.pageExceptions.length === 0 &&
    smoke.failedAssets.length === 0 &&
    Boolean(smoke.dom.appNonEmpty) &&
    Boolean(smoke.dom.hasSideNav) &&
    smoke.layoutChecks.length > 0 &&
    smoke.layoutChecks.every((c) => c.ok);

  console.log(JSON.stringify({ ok, url: opts.url, versionCheck, ...smoke }, null, 2));
  if (!ok) process.exit(1);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
