import { mountEl, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/admin` server administration and scheduled-tasks console view. */
export function renderAdminView({ state, viewHost }: ViewRendererContext): void {
  const i = state.adminInfo || {};
  mountEl(viewHost, 'sbc-server-admin-console', {
    adminState: { serverName: String(i['ServerName'] ?? i['provider'] ?? 'OpenClient Server'), version: String(i['Version'] ?? '10.10.2'), hwAcceleration: 'videotoolbox', scheduledTasks: [{ id: 'scan-lib', name: 'Scan Library', state: 'Idle' }] },
  });
}
