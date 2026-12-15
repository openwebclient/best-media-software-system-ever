import crypto from 'node:crypto';
import http from 'node:http';

export const STREAM_LIMIT_CODE = 'BEX-STREAM-LIMIT-REACHED';

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

function sendJson(res, code, type, message, data) {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ code, type, message, data }));
}

export async function startFallbackSecurityPlaneMock() {
  const deviceCodes = new Map();
  const userCodes = new Map();
  const families = new Map();
  const tokens = new Map();
  const activeLeases = new Map();

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const body = req.method === 'POST' ? await readJson(req) : {};

    if (req.method === 'POST' && url.pathname === '/v1/device-auth/start') {
      const deviceCode = crypto.randomUUID();
      const userCode = crypto.randomBytes(3).toString('hex').toUpperCase();
      const record = { deviceCode, userCode, deviceId: body.deviceId, approved: false, userId: null, entitlements: null };
      deviceCodes.set(deviceCode, record);
      userCodes.set(userCode, record);
      sendJson(res, 201, 'DeviceAuthStarted', 'Device authorization started', { deviceCode, userCode });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/device-auth/approve') {
      const record = userCodes.get(body.userCode);
      if (!record) return sendJson(res, 404, 'NotFound', 'Unknown user code');
      record.approved = true;
      record.userId = body.userId;
      record.entitlements = body.entitlements;
      sendJson(res, 200, 'Approved', 'Device approved', { approved: true });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/v1/device-auth/token') {
      const record = deviceCodes.get(body.deviceCode);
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
      const fam = families.get(body.familyId);
      if (!fam || fam.revoked || fam.current !== body.refreshToken) {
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
      if (!session) return sendJson(res, 401, 'Unauthorized', 'Invalid access token');
      const leases = activeLeases.get(session.userId) ?? new Set();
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
      const leases = activeLeases.get(body.userId);
      if (!leases || !leases.has(body.leaseId)) return sendJson(res, 404, 'NotFound', 'Lease not found');
      sendJson(res, 200, 'HeartbeatOk', 'Lease renewed', { leaseId: body.leaseId });
      return;
    }

    if (req.method === 'DELETE' && url.pathname.startsWith('/v1/playback/leases/')) {
      const leaseId = decodeURIComponent(url.pathname.slice('/v1/playback/leases/'.length));
      const userId = url.searchParams.get('userId');
      activeLeases.get(userId)?.delete(leaseId);
      sendJson(res, 200, 'LeaseReleased', 'Lease released', { leaseId });
      return;
    }

    sendJson(res, 404, 'NotFound', 'Route not found');
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
