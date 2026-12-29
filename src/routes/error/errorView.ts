import { mountEl, toErrorScreenInfo, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/error` and `*` fallback error-recovery screen view. */
export const renderErrorView = ({ route, state, viewHost }: ViewRendererContext): void => {
  mountEl(viewHost, 'sbc-error-screen', { errorInfo: toErrorScreenInfo(state.activeError, route.path) });
};

export { toErrorScreenInfo };
