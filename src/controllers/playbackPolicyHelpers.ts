import type { PlaybackInfoResult, createAdBreakManager } from 'shared-browser-client-components';

const MATURE_RATINGS = new Set(['TV-MA', 'R', 'NC-17', '18+']);

export function isMatureRatingBlocked(
  isKidsProfile: boolean | undefined,
  rating: unknown,
  maturityUnlocked: boolean | undefined,
): boolean {
  return Boolean(isKidsProfile) && MATURE_RATINGS.has(String(rating || '').toUpperCase()) && !maturityUnlocked;
}

export function startInitialAdPod(
  playbackInfo: PlaybackInfoResult | null | undefined,
  adBreakManager: ReturnType<typeof createAdBreakManager> | null | undefined,
): void {
  if (!Array.isArray(playbackInfo?.adBreaks) || playbackInfo.adBreaks.length === 0 || !adBreakManager?.startPod) return;

  const firstPod = playbackInfo.adBreaks[0] as {
    id?: string;
    durationSec?: number;
    ads?: Array<{ id: string; durationSec: number }>;
  };

  adBreakManager.startPod(
    Array.isArray(firstPod?.ads) && firstPod.ads.length > 0
      ? { id: firstPod.id || 'pod-preroll', ads: firstPod.ads }
      : { id: firstPod?.id || 'pod-preroll', ads: [{ id: firstPod?.id || 'ad-1', durationSec: firstPod?.durationSec || 15 }] },
  );
}
