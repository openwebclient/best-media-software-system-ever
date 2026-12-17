import crypto from 'node:crypto';
import http from 'node:http';

export const STREAM_LIMIT_CODE = 'BEX-STREAM-LIMIT-REACHED';

interface MockEntitlements {
  maxConcurrentStreams?: number;
}

interface DeviceCodeRecord {
  deviceCode: string;
  userCode: string;
  deviceId: string;
  approved: boolean;
  userId: string | null;
  entitlements: MockEntitlements | null;
}

interface RefreshFamilyRecord {
  current: string;
  generation: number;
  revoked: boolean;
}

interface AccessTokenSession {
  userId: string | null;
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

function asEntitlements(value: unknown): MockEntitlements | null {
  if (!isRecord(value)) return null;
  const maxConcurrentStreams = typeof value.maxConcurrentStreams === 'number'
    ? value.maxConcurrentStreams
    : undefined;
  return { maxConcurrentStreams };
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
  const activeLeases = new Map<string, Set<string>>();

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const body = req.method === 'POST' ? await readJson(req) : {};

    if (req.method === 'POST' && url.pathname === '/v1/device-auth/start') {
      const deviceCode = crypto.randomUUID();
      const userCode = crypto.randomBytes(3).toString('hex').toUpperCase();
      const record: DeviceCodeRecord = {
        deviceCode,
        userCode,
        deviceId: asString(body.deviceId),
        approved: false,
        userId: null,
        entitlements: null,
      };
      deviceCodes.set(deviceCode, record);
      userCodes.set(userCode, record);
      sendJson(res, 201, 'DeviceAuthStarted', 'Device authorization started', { deviceCode, userCode });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/device-auth/approve') {
      const record = userCodes.get(asString(body.userCode));
      if (!record) return sendJson(res, 404, 'NotFound', 'Unknown user code');
      record.approved = true;
      record.userId = asString(body.userId);
      record.entitlements = asEntitlements(body.entitlements);
      sendJson(res, 200, 'Approved', 'Device approved', { approved: true });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/device-auth/token') {
      const record = deviceCodes.get(asString(body.deviceCode));
      if (!record || !record.approved) return sendJson(res, 400, 'AuthorizationPending', 'Pending approval');
      const familyId = crypto.randomUUID();
      const accessToken = crypto.randomUUID();
      const refreshToken = crypto.randomUUID();
      families.set(familyId, { current: refreshToken, generation: 1, revoked: false });
      tokens.set(accessToken, { userId: record.userId, entitlements: record.entitlements });
      sendJson(res, 200, 'TokensIssued', 'Tokens issued', { accessToken, refreshToken, familyId });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/tokens/refresh') {
      const fam = families.get(asString(body.familyId));
      if (!fam || fam.revoked || fam.current !== asString(body.refreshToken)) {
        if (fam) fam.revoked = true;
        sendJson(res, 401, 'Unauthorized', 'Token reuse detected', { errorCode: 'TOKEN_REUSE_REVOKED' });
        return;
      }
      fam.generation += 1;
      fam.current = crypto.randomUUID();
      sendJson(res, 200, 'TokensRotated', 'Tokens rotated', { refreshToken: fam.current, generation: fam.generation });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/playback/authorize') {
      const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      const session = tokens.get(token);
      if (!session || !session.userId) return sendJson(res, 401, 'Unauthorized', 'Invalid access token');
      const leases = activeLeases.get(session.userId) ?? new Set<string>();
      const maxStreams = session.entitlements?.maxConcurrentStreams ?? 1;
      if (leases.size >= maxStreams) {
        sendJson(res, 429, 'StreamLimit', 'Concurrent stream limit reached', { errorCode: STREAM_LIMIT_CODE });
        return;
      }
      const leaseId = crypto.randomUUID();
      leases.add(leaseId);
      activeLeases.set(session.userId, leases);
      sendJson(res, 200, 'PlaybackAuthorized', 'Lease granted', {
        leaseId,
        cloudfrontCookies: { 'CloudFront-Signature': 'mock-sig' },
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/playback/heartbeat') {
      const leases = activeLeases.get(asString(body.userId));
      const leaseId = asString(body.leaseId);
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
