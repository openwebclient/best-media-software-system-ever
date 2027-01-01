/** Canonical EventBus channel names for real-time Jellyfin `/socket` push events. */
export const JELLYFIN_PUSH_CHANNEL = Object.freeze({
  PLAYSTATE: 'jellyfin:playstate',
  COMMAND: 'jellyfin:command',
  SYNCPLAY: 'jellyfin:syncplay',
  LIBRARY_CHANGED: 'jellyfin:library-changed',
} as const);

/** Derived union of real-time Jellyfin push EventBus channel names. */
export type JellyfinPushChannel = (typeof JELLYFIN_PUSH_CHANNEL)[keyof typeof JELLYFIN_PUSH_CHANNEL];

const JELLYFIN_PUSH_CHANNEL_SET: ReadonlySet<string> = new Set(Object.values(JELLYFIN_PUSH_CHANNEL));

/** Runtime type guard for `JellyfinPushChannel`. */
export const isJellyfinPushChannel = (value: unknown): value is JellyfinPushChannel =>
  typeof value === 'string' && JELLYFIN_PUSH_CHANNEL_SET.has(value);

/** Canonical Jellyfin remote playstate command names received on `jellyfin:playstate`. */
export const JELLYFIN_PLAYSTATE_COMMAND = Object.freeze({
  PAUSE: 'Pause',
  UNPAUSE: 'Unpause',
  STOP: 'Stop',
  SEEK: 'Seek',
} as const);

/** Derived union of supported Jellyfin playstate command names. */
export type JellyfinPlaystateCommand = (typeof JELLYFIN_PLAYSTATE_COMMAND)[keyof typeof JELLYFIN_PLAYSTATE_COMMAND];

const JELLYFIN_PLAYSTATE_COMMAND_SET: ReadonlySet<string> = new Set(Object.values(JELLYFIN_PLAYSTATE_COMMAND));

/** Runtime type guard for `JellyfinPlaystateCommand`. */
export const isJellyfinPlaystateCommand = (value: unknown): value is JellyfinPlaystateCommand =>
  typeof value === 'string' && JELLYFIN_PLAYSTATE_COMMAND_SET.has(value);
