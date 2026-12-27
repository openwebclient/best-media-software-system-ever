import { mountGate, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/session-expired` re-authentication compliance gate view. */
export function renderSessionExpiredView({ viewHost }: ViewRendererContext): void {
  mountGate(viewHost, { kind: 'session-expired' });
}
