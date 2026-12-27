import crypto from 'node:crypto';
import http from 'node:http';
import { BEX_ERROR_CODES } from '#bootstrap/bexGateMapper';

export const STREAM_LIMIT_CODE = BEX_ERROR_CODES.STREAM_LIMIT_REACHED;

const MATURITY_RANK: Readonly<Record<string, number>> = { G: 1, PG: 2, 'PG-13': 3, 'TV-MA': 4 };

interface MockEntitlements {
  isPremium: boolean;
  maxConcurrentStreams: number;
  maxMaturityRating: string;
  countryCode: string;
}

interface DeviceCodeRecord {
  deviceCode: string;
  userCode: string;
  deviceId: string;
  status: 'PENDING' | 'APPROVED' | 'DENIED';
  userId: string | null;
  entitlements: MockEntitlements | null;
}

interface RefreshFamilyRecord {
  current: string;
  previous: Set<string>;
  generation: number;
  revoked: boolean;
  userId: string | null;
  deviceId: string;
  entitlements: MockEntitlements | null;
}

interface AccessTokenSession {
  userId: string | null;
  deviceId: string;
  entitlements: MockEntitlements | null;
}

/** Running handle for a local HTTP security-plane wire mock server. */
export interface SecurityPlaneMockHandle {
  baseUrl: string;
  close(): Promise<void>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asEntitlements(value: unknown): MockEntitlements {
  if (!isRecord(value)) {
    return { isPremium: false, maxConcurrentStreams: 1, maxMaturityRating: 'TV-MA', countryCode: 'US' };
  }
  const maxConcurrentStreams = typeof value['maxConcurrentStreams'] === 'number' && value['maxConcurrentStreams'] > 0
    ? value['maxConcurrentStreams']
    : 1;
  return {
    isPremium: Boolean(value['isPremium']),
    maxConcurrentStreams,
    maxMaturityRating: typeof value['maxMaturityRating'] === 'string' ? value['maxMaturityRating'] : 'TV-MA',
    countryCode: typeof value['countryCode'] === 'string' && value['countryCode'].trim()
      ? value['countryCode'].trim().toUpperCase()
      : 'US',
  };
}

async function readJson(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  const parsed: unknown = JSON.parse(raw);
  return isRecord(parsed) ? parsed : {};
}

function sendJson(
  res: http.ServerResponse,
  code: number,
  type: string,
  message: string,
  data?: unknown,
): void {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ code, type, message, data }));
}

export async function startFallbackSecurityPlaneMock(): Promise<SecurityPlaneMockHandle> {
  const deviceCodes = new Map<string, DeviceCodeRecord>();
  const userCodes = new Map<string, DeviceCodeRecord>();
  const families = new Map<string, RefreshFamilyRecord>();
  const tokens = new Map<string, AccessTokenSession>();
  const activeLeases = new Map<string, Map<string, string>>();

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const body = req.method === 'POST' ? await readJson(req) : {};

    if (req.method === 'POST' && url.pathname === '/v1/device-auth/start') {
      const deviceCode = crypto.randomUUID();
      const userCode = crypto.randomBytes(3).toString('hex').toUpperCase();
      const record: DeviceCodeRecord = {
        deviceCode,
        userCode,
        deviceId: asString(body['deviceId']),
        status: 'PENDING',
        userId: null,
        entitlements: null,
      };
      deviceCodes.set(deviceCode, record);
      userCodes.set(userCode, record);
      const verificationUri = 'https://activate.openclient.example/tv';
      sendJson(res, 201, 'DeviceAuthStarted', 'Device authorization started', {
        deviceCode,
        userCode,
        verificationUri,
        verificationUriComplete: `${verificationUri}?user_code=${encodeURIComponent(userCode)}`,
        intervalSec: 5,
        expiresAtEpochSec: Math.floor(Date.now() / 1000) + 600,
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/device-auth/approve') {
      const record = userCodes.get(asString(body['userCode']).trim().toUpperCase());
      if (!record) return sendJson(res, 404, 'NotFound', 'Unknown user code');
      record.status = body['approve'] === false ? 'DENIED' : 'APPROVED';
      record.userId = asString(body['userId']);
      record.entitlements = asEntitlements(body['entitlements']);
      sendJson(res, 200, 'Approved', 'Device approved', { approved: record.status === 'APPROVED' });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/device-auth/token') {
      const record = deviceCodes.get(asString(body['deviceCode']));
      if (!record) return sendJson(res, 400, 'InvalidGrant', 'Expired token', { errorCode: 'EXPIRED_TOKEN' });
      if (record.status === 'PENDING') {
        return sendJson(res, 428, 'AuthorizationPending', 'Pending approval', { errorCode: 'AUTHORIZATION_PENDING' });
      }
      if (record.status === 'DENIED') {
        deviceCodes.delete(record.deviceCode);
        return sendJson(res, 403, 'AccessDenied', 'Device authorization denied', { errorCode: 'ACCESS_DENIED' });
      }
      deviceCodes.delete(record.deviceCode);
      const familyId = crypto.randomUUID();
      const accessToken = crypto.randomUUID();
      const refreshToken = crypto.randomUUID();
      families.set(familyId, {
        current: refreshToken,
        previous: new Set<string>(),
        generation: 1,
        revoked: false,
        userId: record.userId,
        deviceId: record.deviceId,
        entitlements: record.entitlements,
      });
      tokens.set(accessToken, { userId: record.userId, deviceId: record.deviceId, entitlements: record.entitlements });
      sendJson(res, 200, 'TokensIssued', 'Tokens issued', {
        accessToken,
        refreshToken,
        familyId,
        generation: 1,
        expiresInSec: 900,
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/tokens/refresh') {
      const fam = families.get(asString(body['familyId']));
      const presented = asString(body['refreshToken']);
      if (!fam || fam.revoked || fam.previous.has(presented)) {
        if (fam) fam.revoked = true;
        sendJson(res, 401, 'Security Violation', 'Token reuse detected', { errorCode: BEX_ERROR_CODES.TOKEN_REUSE_REVOKED });
        return;
      }
      if (fam.current !== presented) {
        sendJson(res, 401, 'Unauthorized', 'Invalid refresh token', { errorCode: 'INVALID_REFRESH_TOKEN' });
        return;
      }
      fam.previous.add(fam.current);
      fam.generation += 1;
      fam.current = crypto.randomUUID();
      const accessToken = crypto.randomUUID();
      tokens.set(accessToken, { userId: fam.userId, deviceId: fam.deviceId, entitlements: fam.entitlements });
      sendJson(res, 200, 'TokensRotated', 'Tokens rotated', {
        accessToken,
        refreshToken: fam.current,
        familyId: asString(body['familyId']),
        generation: fam.generation,
        expiresInSec: 900,
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/playback/authorize') {
      const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      const session = tokens.get(token);
      if (!session || !session.userId || !session.entitlements) {
        return sendJson(res, 401, 'Unauthorized', 'Invalid access token', { errorCode: 'INVALID_ACCESS_TOKEN' });
      }

      const ent = session.entitlements;
      if (body['requiresPremium'] && !ent.isPremium) {
        return sendJson(res, 403, 'Business Restriction', 'Active premium subscription required.', {
          errorCode: BEX_ERROR_CODES.PREMIUM_REQUIRED,
        });
      }

      const reqRank = MATURITY_RANK[asString(body['maturityRating']) || 'G'] ?? 1;
      const maxRank = MATURITY_RANK[ent.maxMaturityRating] ?? 1;
      if (reqRank > maxRank) {
        return sendJson(res, 403, 'Business Restriction', 'Title exceeds profile maturity rating.', {
          errorCode: BEX_ERROR_CODES.MATURED_CONTENT,
        });
      }

      const allowed = Array.isArray(body['allowedCountries']) ? body['allowedCountries'] : [];
      if (allowed.length > 0 && !allowed.includes(ent.countryCode)) {
        return sendJson(res, 403, 'Business Restriction', 'Title is unavailable in this territory.', {
          errorCode: BEX_ERROR_CODES.GEO_LOCATION,
        });
      }

      const leases = activeLeases.get(session.userId) ?? new Map<string, string>();
      const sameDevice = [...leases.entries()].find(([, dev]) => dev === session.deviceId);
      if (!sameDevice && leases.size >= ent.maxConcurrentStreams) {
        return sendJson(res, 429, 'Business Restriction', `Concurrent stream limit (${ent.maxConcurrentStreams}) reached.`, {
          errorCode: STREAM_LIMIT_CODE,
          activeStreams: leases.size,
          maxConcurrentStreams: ent.maxConcurrentStreams,
        });
      }

      const leaseId = sameDevice?.[0] ?? crypto.randomUUID();
      leases.set(leaseId, session.deviceId);
      activeLeases.set(session.userId, leases);
      const mediaId = asString(body['mediaId']) || 'media-1';
      sendJson(res, 200, 'PlaybackAuthorized', 'Lease granted', {
        leaseId,
        mediaId,
        playbackToken: 'mock-pb-jwt',
        drmLicenseToken: 'mock-drm-jwt',
        signedManifestUrl: `https://cdn.openclient.example/media/${encodeURIComponent(mediaId)}/master.m3u8`,
        cloudfrontCookies: { 'CloudFront-Signature': 'mock-sig' },
        activeLeaseCount: leases.size,
        maxConcurrentStreams: ent.maxConcurrentStreams,
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/playback/heartbeat') {
      const leases = activeLeases.get(asString(body['userId']));
      const leaseId = asString(body['leaseId']);
      if (!leases || !leases.has(leaseId)) return sendJson(res, 404, 'NotFound', 'Lease not found');
      sendJson(res, 200, 'HeartbeatOk', 'Lease renewed', { leaseId });
      return;
    }

    if (req.method === 'DELETE' && url.pathname.startsWith('/v1/playback/leases/')) {
      const leaseId = decodeURIComponent(url.pathname.slice('/v1/playback/leases/'.length));
      const userId = url.searchParams.get('userId');
      if (userId) activeLeases.get(userId)?.delete(leaseId);
      sendJson(res, 200, 'LeaseReleased', 'Lease released', { leaseId });
      return;
    }

    sendJson(res, 404, 'NotFound', 'Route not found');
  });

  await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', () => resolve()); });
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Expected TCP address from local security plane mock server');
  }
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () => new Promise<void>((resolve) => { server.close(() => resolve()); }),
  };
}
