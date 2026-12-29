import path from 'node:path';

/** Resolved defaults for the Jellyfin drop-in and TV packaging scripts. */
export interface ScriptServerDefaults {
  readonly jellyfinServerUrl: string | undefined;
  readonly npmRegistryUrl: string | undefined;
}

/** Resolved defaults for the reference SSR HTTP server script. */
export interface SsrScriptDefaults {
  readonly port: number;
  readonly distDir: string;
  readonly targetId: string;
  readonly basePath: string;
}

/** Resolved defaults for headless Chrome CDP smoke verification. */
export interface ChromeSmokeDefaults {
  readonly chromeBins: readonly string[];
}

/** Resolved defaults for live-origin SHA freshness verification. */
export interface LiveVerifyDefaults {
  readonly defaultUrl: string;
  readonly expectedSha: string;
}

/** Resolves Jellyfin server URL and npm registry defaults at the script composition boundary. */
export const resolveScriptEnvDefaults = (
  env: Readonly<Record<string, string | undefined>> = process.env,
): ScriptServerDefaults => {
  return Object.freeze({
    jellyfinServerUrl: env['JELLYFIN_SERVER_URL'] || undefined,
    npmRegistryUrl: env['NPM_REGISTRY_URL'] || undefined,
  });
};

/** Resolves SSR server CLI defaults from `process.env` and repository root. */
export const resolveSsrScriptDefaults = (
  repoRoot: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): SsrScriptDefaults => {
  return Object.freeze({
    port: Number(env['PORT'] || 4180),
    distDir: path.resolve(repoRoot, env['SSR_DIST_DIR'] || 'dist'),
    targetId: env['SSR_TARGET'] || 'desktop-web',
    basePath: env['SSR_BASE_PATH'] || '/',
  });
};

/** Resolves candidate Chrome/Chromium executable paths with `CHROME_PATH` first. */
export const resolveChromeSmokeDefaults = (
  env: Readonly<Record<string, string | undefined>> = process.env,
): ChromeSmokeDefaults => {
  return Object.freeze({
    chromeBins: Object.freeze(
      [
        env['CHROME_PATH'] ?? '',
        '/usr/bin/google-chrome',
        '/usr/bin/google-chrome-stable',
        '/usr/bin/chromium',
        '/usr/bin/chromium-browser',
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      ].filter(Boolean),
    ),
  });
};

/** Resolves live-origin post-deploy verification defaults. */
export const resolveLiveVerifyDefaults = (
  env: Readonly<Record<string, string | undefined>> = process.env,
): LiveVerifyDefaults => {
  return Object.freeze({
    defaultUrl: 'https://openwebclient.github.io/best-media-software-system-ever/',
    expectedSha: (env['GITHUB_SHA'] || '').trim(),
  });
};
