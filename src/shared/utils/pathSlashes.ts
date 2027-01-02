const LEADING_SLASHES_PATTERN = /^\/+/;
const TRAILING_SLASHES_PATTERN = /\/+$/;

/** Removes one or more leading `/` characters from a URL path or segment. */
export const trimLeadingSlashes = (value: string): string => value.replace(LEADING_SLASHES_PATTERN, '');

/** Removes one or more trailing `/` characters from a URL origin, base path, or segment. */
export const trimTrailingSlashes = (value: string): string => value.replace(TRAILING_SLASHES_PATTERN, '');

/** Removes both leading and trailing `/` characters from a path segment. */
export const trimEdgeSlashes = (value: string): string => trimTrailingSlashes(trimLeadingSlashes(value));
