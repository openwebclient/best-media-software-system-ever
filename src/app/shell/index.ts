export { mountDevToolsAndAutomation } from './mountDevToolsAndAutomation.ts';
export type { ComposerDevToolsOptions } from './mountDevToolsAndAutomation.ts';
export { mountMediaViews } from './mountMediaViews.ts';
export type { MountMediaViewsOptions } from './mountMediaViews.ts';
export {
  queryComposerShellRefs, createComposerOpsSignals, syncAudioMiniPlayerBar
} from './mountShellHelpers.ts';
export type { ComposerShellRefs } from './mountShellHelpers.ts';
export {
  DEFAULT_NOTIFICATION_AUTO_DISMISS_MS, createNotificationAutoDismiss,
  resolveNotificationAutoDismissMs
} from './notificationAutoDismiss.ts';
export type {
  NotificationAutoDismissController, NotificationAutoDismissOptions
} from './notificationAutoDismiss.ts';
export { renderActiveView, teardownHostVideos, teardownPlayerContext } from './renderActiveView.ts';
export type { PlayerMountContext, RenderActiveViewArgs } from './renderActiveView.ts';
export { renderMediaShellHtml, mountMediaSurfaceChrome } from './renderMediaShellHtml.ts';
export type { MediaSurfaceData, MediaSurfaceChromeCallbacks } from './renderMediaShellHtml.ts';
export {
  syncShellDisplayLayout, buildComposerLayoutControl, applyComposerDisplayTheme,
  repositionHomeTourSlot, handleNavUtilityAction, resolveComposerNavActivePath, isPlayheadOnlyTick,
  COMPOSER_LAYOUT_MODES, readThemeMode
} from './shellChromeHelpers.ts';
export { toMediaSurfaceData } from './surfaceDataParser.ts';
