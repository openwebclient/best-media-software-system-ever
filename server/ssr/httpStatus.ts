/** Canonical HTTP status codes returned by SSR route rendering and static asset handlers. */
export const HTTP_STATUS = Object.freeze({
  OK: 200,
  BAD_REQUEST: 400,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  INTERNAL_SERVER_ERROR: 500,
} as const);

/** Derived union of canonical SSR HTTP status codes. */
export type HttpStatus = (typeof HTTP_STATUS)[keyof typeof HTTP_STATUS];
