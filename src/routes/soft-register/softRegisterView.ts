import { mountAcc, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/soft-register` deferred account registration prompt view. */
export function renderSoftRegisterView({ viewHost }: ViewRendererContext): void {
  mountAcc(viewHost, 'soft-register');
}
