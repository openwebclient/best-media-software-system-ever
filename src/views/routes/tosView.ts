import { mountGate, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/tos` terms-of-service acceptance compliance gate view. */
export function renderTosView({ viewHost }: ViewRendererContext): void {
  mountGate(viewHost, { kind: 'tos', tosVersion: '2026-01' });
}
