/** Matches SSR item detail or player routes (`/details/:id` or `/player/:id`). */
export const SSR_ITEM_ROUTE_PATTERN = /^\/(details|player)\/([^/]+)$/;

/** Matches SSR library catalog routes (`/library/:id`). */
export const SSR_LIBRARY_ROUTE_PATTERN = /^\/library\/([^/]+)$/;
