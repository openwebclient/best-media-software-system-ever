import type {
  IvsPlaybackTokenOptions,
  LiveChannelController,
  LiveChannelControllerOptions,
  LiveChannelRaidHandoff,
  LiveChannelState,
} from './types.ts';

/** Default live-edge threshold (in seconds) within which playback counts as "at live edge". */
export const DEFAULT_LIVE_EDGE_THRESHOLD_SEC = 4;

/** Formats elapsed broadcast duration from `startedAtMs` into `HH:MM:SS`. */
export function formatUptimeLabel(startedAtMs: number | null, nowMs: number): string {
  if (startedAtMs === null || !Number.isFinite(startedAtMs) || !Number.isFinite(nowMs)) return '00:00:00';

  const sec = Math.max(0, Math.floor((nowMs - startedAtMs) / 1000));
  const h = String(Math.floor(sec / 3600)).padStart(2, '0');
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

/** Validates an Amazon IVS / LL-HLS playback URL and appends a KMS-signed `?token=` cleanly. */
export function buildIvsPlaybackUrl(options: IvsPlaybackTokenOptions): string {
  const raw = options.playbackUrl.trim();
  if (!raw) throw new Error('playbackUrl is required.');

  let parsed: URL;
  try { parsed = new URL(raw); } catch { throw new Error(`Invalid playbackUrl: ${raw}`); }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`Unsupported protocol: ${parsed.protocol}`);
  }

  if (options.signedToken !== undefined) {
    const token = options.signedToken.trim();
    if (!token || /\s/.test(token)) throw new Error('Invalid signedToken.');
    parsed.searchParams.set('token', token);
  }

  return parsed.toString();
}

/** Creates a live channel header, live-edge lag recovery, follow/notify, and raid controller. */
export function createLiveChannelController(options: LiveChannelControllerOptions): LiveChannelController {
  const channelId = options.channelId.trim();
  if (!channelId) throw new Error('channelId is required.');

  const now = options.now ?? (() => Date.now());
  const title = options.title?.trim() || channelId;
  const threshold = Math.max(0.5, options.liveEdgeThresholdSec ?? DEFAULT_LIVE_EDGE_THRESHOLD_SEC);
  const listeners = new Set<(state: LiveChannelState) => void>();

  let isLive = Boolean(options.isLive);
  let viewerCount = Math.max(0, Math.floor(options.viewerCount ?? 0));
  let startedAtMs: number | null = isLive ? (options.startedAtMs ?? now()) : null;
  let following = Boolean(options.following);
  let notificationsEnabled = following && Boolean(options.notificationsEnabled);

  let liveEdgeSec = 0;
  let playheadSec = 0;
  let playbackUrl = options.playbackUrl ?? null;
  let raidTarget: LiveChannelRaidHandoff | null = null;

  const computeLiveEdgeLagSec = (): number => Math.max(0, Number((liveEdgeSec - playheadSec).toFixed(3)));

  const getState = (): LiveChannelState => {
    const liveEdgeLagSec = computeLiveEdgeLagSec();

    return {
      channelId, title, isLive, viewerCount, startedAtMs,
      uptimeLabel: isLive ? formatUptimeLabel(startedAtMs, now()) : '00:00:00',
      following, notificationsEnabled, liveEdgeSec, playheadSec, liveEdgeLagSec,
      atLiveEdge: liveEdgeLagSec <= threshold, playbackUrl, raidTarget,
    };
  };

  const emit = (): LiveChannelState => {
    const snap = getState();
    for (const fn of listeners) fn(snap);
    return snap;
  };

  return {
    getState,
    setLiveStatus: (nextLive: boolean, nextStart?: number | null) => {
      isLive = nextLive;
      startedAtMs = nextLive ? (nextStart ?? startedAtMs ?? now()) : null;
      if (nextLive) raidTarget = null;
      return emit();
    },
    setViewerCount: (n: number) => {
      viewerCount = Math.max(0, Math.floor(Number.isFinite(n) ? n : 0));
      return emit();
    },
    toggleFollow: () => {
      following = !following;
      if (!following) notificationsEnabled = false;
      emit();
      return following;
    },
    toggleNotifications: () => {
      notificationsEnabled = !notificationsEnabled;
      if (notificationsEnabled) following = true;
      emit();
      return notificationsEnabled;
    },
    updatePlaybackPosition: (head: number, edge: number) => {
      playheadSec = Math.max(0, Number.isFinite(head) ? head : 0);
      liveEdgeSec = Math.max(playheadSec, Number.isFinite(edge) ? edge : playheadSec);
      return emit().liveEdgeLagSec;
    },
    computeLiveEdgeLagSec,
    jumpToLiveEdge: () => {
      playheadSec = liveEdgeSec;
      options.onSeekToLiveEdge?.(liveEdgeSec);
      emit();
      return liveEdgeSec;
    },
    triggerRaid: (target) => {
      const targetChannelId = (typeof target === 'string' ? target : target.targetChannelId).trim();
      if (!targetChannelId) throw new Error('targetChannelId is required.');

      isLive = false;
      startedAtMs = null;
      raidTarget = {
        targetChannelId,
        targetTitle: typeof target === 'string' ? undefined : target.targetTitle,
        targetPlaybackUrl: typeof target === 'string' ? undefined : target.targetPlaybackUrl,
        triggeredAtMs: now(),
      };
      if (raidTarget.targetPlaybackUrl) playbackUrl = raidTarget.targetPlaybackUrl;
      return emit();
    },
    subscribe: (fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; },
    destroy: () => { listeners.clear(); },
  };
}
