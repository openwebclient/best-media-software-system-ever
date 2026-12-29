import { toNonNegInt } from './liveChatProtocol.ts';
import type {
  IvsPlaybackTokenOptions, LiveChannelController, LiveChannelControllerOptions, LiveChannelRaidHandoff, LiveChannelState,
} from './types.ts';

/** Default live-edge threshold (in seconds) within which playback counts as "at live edge". */
export const DEFAULT_LIVE_EDGE_THRESHOLD_SEC = 4;

/** Formats elapsed broadcast duration from `startedAtMs` into `HH:MM:SS`. */
export const formatUptimeLabel = (startedAtMs: number | null, nowMs: number): string => {
  if (startedAtMs === null || !Number.isFinite(startedAtMs) || !Number.isFinite(nowMs)) return '00:00:00';
  const sec = Math.max(0, Math.floor((nowMs - startedAtMs) / 1000));
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(Math.floor(sec / 3600))}:${p(Math.floor((sec % 3600) / 60))}:${p(sec % 60)}`;
};

/** Validates a Low-Latency HLS (LL-HLS) / live playback URL and appends a hardware-KMS-signed `?token=` cleanly. */
export const buildIvsPlaybackUrl = (options: IvsPlaybackTokenOptions): string => {
  const raw = options.playbackUrl.trim();
  if (!raw) throw new Error('playbackUrl is required.');

  let parsed: URL;
  try { parsed = new URL(raw); } catch { throw new Error(`Invalid playbackUrl: ${raw}`); }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error(`Unsupported protocol: ${parsed.protocol}`);

  if (options.signedToken !== undefined) {
    const token = options.signedToken.trim();
    if (!token || /\s/.test(token)) throw new Error('Invalid signedToken.');
    parsed.searchParams.set('token', token);
  }
  return parsed.toString();
};

/** Creates a live channel header, live-edge lag recovery, follow/notify, and raid controller. */
export const createLiveChannelController = (options: LiveChannelControllerOptions): LiveChannelController => {
  const channelId = options.channelId.trim();
  if (!channelId) throw new Error('channelId is required.');

  const now = options.now ?? (() => Date.now()), title = options.title?.trim() || channelId;
  const threshold = Math.max(0.5, options.liveEdgeThresholdSec ?? DEFAULT_LIVE_EDGE_THRESHOLD_SEC);
  const listeners = new Set<(state: LiveChannelState) => void>();

  let isLive = Boolean(options.isLive), viewerCount = toNonNegInt(options.viewerCount ?? 0);
  let startedAtMs: number | null = isLive ? (options.startedAtMs ?? now()) : null;
  let following = Boolean(options.following), notificationsEnabled = following && Boolean(options.notificationsEnabled);
  let liveEdgeSec = 0, playheadSec = 0, playbackUrl = options.playbackUrl ?? null, raidTarget: LiveChannelRaidHandoff | null = null;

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
  const emit = (): LiveChannelState => { const s = getState(); for (const fn of listeners) fn(s); return s; };

  return {
    getState, computeLiveEdgeLagSec,
    setLiveStatus: (nextLive: boolean, nextStart?: number | null) => {
      isLive = nextLive; startedAtMs = nextLive ? (nextStart ?? startedAtMs ?? now()) : null;
      if (nextLive) raidTarget = null;
      return emit();
    },
    setViewerCount: (n: number) => { viewerCount = toNonNegInt(n); return emit(); },
    toggleFollow: () => { following = !following; if (!following) notificationsEnabled = false; emit(); return following; },
    toggleNotifications: () => { notificationsEnabled = !notificationsEnabled; if (notificationsEnabled) following = true; emit(); return notificationsEnabled; },
    updatePlaybackPosition: (h: number, e: number) => {
      playheadSec = Math.max(0, Number.isFinite(h) ? h : 0);
      liveEdgeSec = Math.max(playheadSec, Number.isFinite(e) ? e : playheadSec);
      return emit().liveEdgeLagSec;
    },
    jumpToLiveEdge: () => { playheadSec = liveEdgeSec; options.onSeekToLiveEdge?.(liveEdgeSec); emit(); return liveEdgeSec; },
    triggerRaid: (target) => {
      const t = typeof target === 'string' ? { targetChannelId: target } : target;
      const targetChannelId = t.targetChannelId.trim();
      if (!targetChannelId) throw new Error('targetChannelId is required.');

      isLive = false; startedAtMs = null;
      const nextRaid: LiveChannelRaidHandoff = {
        targetChannelId,
        ...(t.targetTitle !== undefined ? { targetTitle: t.targetTitle } : {}),
        ...(t.targetPlaybackUrl !== undefined ? { targetPlaybackUrl: t.targetPlaybackUrl } : {}),
        triggeredAtMs: now(),
      };
      raidTarget = nextRaid;
      if (nextRaid.targetPlaybackUrl) playbackUrl = nextRaid.targetPlaybackUrl;
      return emit();
    },
    subscribe: (fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; },
    destroy: () => { listeners.clear(); },
  };
};
