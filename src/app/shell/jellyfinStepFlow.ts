import { createJellyfinBackendAdapter } from '@openwebclient/backend-jellyfin';
import { JELLYFIN_AUTH_METHOD, createJellyfinAuthFlowPlugin } from '@openwebclient/ui-account';
import {
  jellyfinConnectionStore,
  normalizeJellyfinServerUrl,
  probeJellyfinServer,
  sanitizeJellyfinDiagnostic,
} from '../../shared/state/jellyfinConnectionStore.ts';
import { registerComponentGroup } from '../lazyComponentGroups.ts';

/** Options for launching `<sbc-step-flow-modal>` with `createJellyfinAuthFlowPlugin`. */
export interface OpenJellyfinStepFlowOptions {
  readonly rootContainer: HTMLElement;
  readonly defaultServerUrl?: string;
  readonly onAuthenticated?: () => void;
}

/** Lazy-loads `@openwebclient/ui-account` and opens `<sbc-step-flow-modal>` for Jellyfin connect/switch. */
export const openJellyfinStepFlowModal = async ({
  rootContainer,
  defaultServerUrl,
  onAuthenticated,
}: OpenJellyfinStepFlowOptions): Promise<void> => {
  await registerComponentGroup('account');
  const doc = rootContainer.ownerDocument;
  if (!doc) return;

  let modal = rootContainer.querySelector('sbc-step-flow-modal');
  if (!modal) {
    modal = doc.createElement('sbc-step-flow-modal');
    rootContainer.appendChild(modal);
  }

  let probedServerName = '';
  const savedUrl = defaultServerUrl ?? jellyfinConnectionStore.getConnection()?.serverUrl ?? '';

  const plugin = createJellyfinAuthFlowPlugin({
    defaultServerUrl: savedUrl,
    probeServer: async (rawUrl) => {
      try {
        const normalized = normalizeJellyfinServerUrl(rawUrl);
        const res = await probeJellyfinServer(normalized);
        if (!res.ok) return { ok: false, error: res.message };
        probedServerName = res.serverName || normalized;
        return {
          ok: true,
          serverName: probedServerName,
          authMethods: [JELLYFIN_AUTH_METHOD.PASSWORD, JELLYFIN_AUTH_METHOD.QUICK_CONNECT],
        };
      } catch (err: unknown) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) };
      }
    },
    authenticatePassword: async ({ serverUrl, username, password }) => {
      try {
        const normalized = normalizeJellyfinServerUrl(serverUrl);
        const adapter = createJellyfinBackendAdapter({ serverUrl: normalized });
        const res = await adapter.auth.signInWithPassword({ username, password });

        if (!res.accessToken) return { ok: false, error: 'Authentication failed: missing access token.' };
        return {
          ok: true,
          session: {
            serverUrl: normalized,
            serverName: probedServerName || normalized,
            user: { id: res.user?.id || username, name: res.user?.name || username },
            accessToken: res.accessToken,
          },
        };
      } catch (err: unknown) {
        return { ok: false, error: sanitizeJellyfinDiagnostic(err instanceof Error ? err.message : String(err)) };
      }
    },
    authenticateQuickConnect: async ({ serverUrl }) => {
      try {
        const normalized = normalizeJellyfinServerUrl(serverUrl);
        const adapter = createJellyfinBackendAdapter({ serverUrl: normalized });
        const init = await adapter.auth.initiateQuickConnect();

        const deadline = Date.now() + 60_000;
        while (Date.now() < deadline) {
          const poll = await adapter.auth.pollQuickConnect(init.secret);
          if (poll.authenticated && poll.accessToken) {
            return {
              ok: true,
              session: {
                serverUrl: normalized,
                serverName: probedServerName || normalized,
                user: { id: poll.user?.id || 'qc-user', name: poll.user?.name || 'QuickConnect User' },
                accessToken: poll.accessToken,
              },
            };
          }
          await new Promise((r) => setTimeout(r, 1500));
        }

        return { ok: false, error: `Quick Connect code ${init.code} timed out.` };
      } catch (err: unknown) {
        return { ok: false, error: sanitizeJellyfinDiagnostic(err instanceof Error ? err.message : String(err)) };
      }
    },
    onAuthenticated: (session) => {
      jellyfinConnectionStore.setConnection({
        serverUrl: session.serverUrl,
        serverName: session.serverName,
        userId: session.user.id,
        username: session.user.name,
        accessToken: session.accessToken,
      });
      onAuthenticated?.();
    },
  });

  modal.openFlow(plugin);
};
