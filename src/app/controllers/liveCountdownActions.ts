import { DEFAULT_LIVE_CHANNELS } from '@openwebclient/backend-contract';
import { selectLiveTvFromStore } from '#selectors';
import type { ComposerApp } from '#types';
import { isRecord, readOptString } from '#utils';
import { beginPendingFeedback, claimPending, errorMessage, focusViewContainer } from '../../components/actionFeedback.ts';

/** Detail emitted by `SbcLiveCountdown` for `sbc-live-countdown-action`. */
export interface LiveCountdownActionDetail {
  action?: string;
  event?: unknown;
}

/** Dependencies for handling live-countdown Back/Tune actions with settled feedback. */
export interface LiveCountdownActionDeps {
  readonly app: ComposerApp;
  readonly rootContainer: EventTarget;
  readonly pending: Set<string>;
  readonly tr: (event: string, data?: object) => void;
  readonly nav: (path: string) => void;
  readonly notify: (message: string) => void;
}

interface CountdownTarget {
  readonly channelId?: string;
  readonly streamUrl?: string;
  readonly title: string;
}

const resolveCountdownTarget = (app: ComposerApp, event: unknown): CountdownTarget => {
  const eventId = readOptString(event, 'id');
  const live = selectLiveTvFromStore(app.store);
  const program = live.programs.find((p) => p.id === eventId);
  const fallbackChannels: Array<Record<string, unknown>> = DEFAULT_LIVE_CHANNELS.map((c) => ({ ...c }));
  const channels: Array<Record<string, unknown>> = live.channels.length > 0 ? live.channels : fallbackChannels;

  const explicitChannelId = readOptString(event, 'channelId') ?? readOptString(program, 'channelId');
  const channel = (explicitChannelId ? channels.find((c) => c['id'] === explicitChannelId) : undefined)
    ?? (eventId ? channels.find((c) => c['id'] === eventId) : undefined)
    ?? channels[0];
  const channelId = readOptString(channel, 'id') ?? explicitChannelId;
  const streamUrl = readOptString(event, 'streamUrl') ?? readOptString(channel, 'streamUrl');
  const title = readOptString(event, 'title') ?? readOptString(program, 'title') ?? readOptString(channel, 'title') ?? 'Live Broadcast';

  return {
    ...(channelId !== undefined ? { channelId } : {}),
    ...(streamUrl !== undefined ? { streamUrl } : {}),
    title,
  };
};

/** Handles `sbc-live-countdown-action`: Back navigates to `/live-tv`; Tune starts live playback. */
export const handleLiveCountdownAction = async (d: LiveCountdownActionDetail, deps: LiveCountdownActionDeps): Promise<void> => {
  const eventId = readOptString(d.event, 'id');
  if (d.action === 'back') {
    deps.tr('livetv:countdown_back', { eventId: eventId ?? null });
    deps.nav('/live-tv');
    deps.notify('Returned to Live TV guide.');
    focusViewContainer(deps.rootContainer);
    return;
  }
  if (d.action !== 'tune') return;

  const target = resolveCountdownTarget(deps.app, d.event);
  const key = `countdown:tune:${eventId ?? target.channelId ?? 'live'}`;
  if (!claimPending(deps.pending, key)) return;

  const feedback = beginPendingFeedback(
    deps.rootContainer,
    { tag: 'sbc-live-countdown', selector: 'button[data-action="tune"]' },
    'Tuning live…',
  );
  let navigated = false;
  try {
    if (target.channelId) {
      deps.tr('livetv:tune', { channelId: target.channelId, source: 'countdown' });
      const played = await deps.app.playItem(target.channelId);
      if (played) navigated = true;
    }
    if (!navigated && target.streamUrl) {
      deps.tr('livetv:tune', { channelId: target.channelId ?? null, iptv: true, source: 'countdown' });
      const result = await deps.app.playNetworkUrl(target.streamUrl, { title: target.title, isLive: true });
      if (isRecord(result) && result['blocked'] === true) {
        const reason = readOptString(result, 'reason') ?? 'stream unavailable';
        deps.tr('livetv:tune_failed', { reason });
        deps.notify(`Live tune blocked: ${reason}.`);
      } else {
        navigated = true;
      }
    }
    if (navigated) {
      deps.notify(`Tuning live: ${target.title}.`);
    } else if (!target.channelId && !target.streamUrl) {
      deps.tr('livetv:tune_failed', { reason: 'no-playable-channel' });
      deps.notify('Live tune failed: no playable channel found.');
    }
  } catch (error: unknown) {
    const reason = errorMessage(error);
    deps.tr('livetv:tune_failed', { reason });
    deps.notify(`Live tune failed: ${reason}`);
  } finally {
    deps.pending.delete(key);
    feedback.restore();
    if (navigated) focusViewContainer(deps.rootContainer);
    else feedback.focus();
  }
};
