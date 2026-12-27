import { isRecord, safeJsonParse } from '#utils';

/**
 * Configuration for the optional OpenClient Security Plane HTTP DI client.
 */
export interface SecurityPlaneClientOptions {
  baseUrl: string;
  fetchImpl?: typeof fetch;
}

/**
 * Standard JSON envelope returned by OpenClient Security Plane endpoints.
 */
export interface SecurityPlaneEnvelope<T = Record<string, unknown>> {
  code: number;
  type: string;
  message: string;
  data?: T;
}

/**
 * Playback authorization request forwarded to the authoritative Security Plane lease API.
 */
export interface SecurityPlanePlaybackRequest {
  accessToken: string;
  mediaId: string;
  requiresPremium?: boolean;
  maturityRating?: 'G' | 'PG' | 'PG-13' | 'TV-MA';
  allowedCountries?: ReadonlyArray<string>;
}

/** User entitlement profile attached when approving an RFC 8628 device activation. */
export interface SecurityPlaneEntitlements {
  isPremium?: boolean;
  maxConcurrentStreams?: number;
  maxMaturityRating?: 'G' | 'PG' | 'PG-13' | 'TV-MA';
  countryCode?: string;
}

/** Second-screen approval payload sent to `/v1/device-auth/approve`. */
export interface SecurityPlaneApproveRequest {
  userCode: string;
  userId: string;
  approve?: boolean;
  entitlements?: SecurityPlaneEntitlements;
}

/**
 * Narrow HTTP contract connecting the media composer to an optional zero-trust
 * Security Plane service without taking a build-time dependency on backend code.
 */
export interface SecurityPlaneClient {
  startDeviceAuth(deviceId: string, clientClass?: string): Promise<SecurityPlaneEnvelope>;
  approveDeviceCode(request: SecurityPlaneApproveRequest): Promise<SecurityPlaneEnvelope>;
  exchangeDeviceCode(deviceCode: string): Promise<SecurityPlaneEnvelope>;
  rotateRefreshToken(familyId: string, refreshToken: string): Promise<SecurityPlaneEnvelope>;
  authorizePlayback(request: SecurityPlanePlaybackRequest): Promise<SecurityPlaneEnvelope>;
  heartbeatLease(userId: string, leaseId: string): Promise<SecurityPlaneEnvelope>;
  releaseLease(userId: string, leaseId: string): Promise<SecurityPlaneEnvelope>;
}

/**
 * Creates an optional HTTP DI client speaking the OpenClient Security Plane OpenAPI 3.1 contract.
 */
export function createSecurityPlaneClient(options: SecurityPlaneClientOptions): SecurityPlaneClient {
  const baseUrl = typeof options?.baseUrl === 'string' ? options.baseUrl.trim().replace(/\/+$/, '') : '';
  if (!baseUrl) throw new TypeError('baseUrl is required.');

  const fetchFn = options.fetchImpl ?? globalThis.fetch;

  async function request(
    method: string,
    path: string,
    body?: object,
    headers: Record<string, string> = {},
  ): Promise<SecurityPlaneEnvelope> {
    const res = await fetchFn(`${baseUrl}${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });

    const raw = await res.text();
    const parsed = raw ? safeJsonParse(raw) : null;
    const r = isRecord(parsed) ? parsed : null;

    const code = r && typeof r['code'] === 'number' ? r['code'] : res.status;
    const type = r && typeof r['type'] === 'string' ? r['type'] : 'HttpError';
    const message = r && typeof r['message'] === 'string' ? r['message'] : (raw.slice(0, 160) || res.statusText || 'Error');
    const data = r && isRecord(r['data']) ? r['data'] : undefined;
    return { code, type, message, ...(data !== undefined ? { data } : {}) };
  }

  const post = (path: string, body: object, headers?: Record<string, string>) => request('POST', path, body, headers);

  return {
    startDeviceAuth: (deviceId: string, clientClass = 'smart-tv') => post('/v1/device-auth/start', { deviceId, clientClass }),
    approveDeviceCode: (payload: SecurityPlaneApproveRequest) => post('/v1/device-auth/approve', payload),
    exchangeDeviceCode: (deviceCode: string) => post('/v1/device-auth/token', { deviceCode }),
    rotateRefreshToken: (familyId: string, refreshToken: string) => post('/v1/tokens/refresh', { familyId, refreshToken }),
    authorizePlayback: ({ accessToken, ...payload }: SecurityPlanePlaybackRequest) =>
      post('/v1/playback/authorize', payload, { authorization: `Bearer ${accessToken}` }),
    heartbeatLease: (userId: string, leaseId: string) => post('/v1/playback/heartbeat', { userId, leaseId }),
    releaseLease: (userId: string, leaseId: string) =>
      request('DELETE', `/v1/playback/leases/${encodeURIComponent(leaseId)}?userId=${encodeURIComponent(userId)}`),
  };
}
