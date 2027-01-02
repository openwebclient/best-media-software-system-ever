import type { ViewRendererContext } from '../../components/index.ts';

/** Redirects legacy `/servers` route to `/settings?tab=servers`, preserving `reauth` and `next` query parameters. */
export const renderServersView = ({ app, route }: ViewRendererContext): void => {
  const params = new URLSearchParams({ tab: 'servers' });
  const reauth = route?.query?.['reauth'];
  const next = route?.query?.['next'];
  if (typeof reauth === 'string' && reauth) params.set('reauth', reauth);
  if (typeof next === 'string' && next) params.set('next', next);
  app.router.navigate(`/settings?${params.toString()}`);
};
