import type {
  SbcAccountMenu,
  SbcAccountMigration,
  SbcAdminDashboard,
  SbcAuthGate,
  SbcComplianceGate,
  SbcMetadataEditor,
  SbcOnboardingSplash,
  SbcPaywallPlans,
  SbcProfileCustomization,
  SbcProfileManager,
  SbcServerAdminConsole,
  SbcServerSwitcher,
  SbcSettingsRouter,
  SbcSetupWizard,
  SbcStepFlowModal,
} from '@openwebclient/ui-account';
import type {
  SbcCarousel,
  SbcCatalogFilterBar,
  SbcCommunityPanel,
  SbcContentDetails,
  SbcCustomLists,
  SbcDownloadsPanel,
  SbcHero,
  SbcMusicHub,
  SbcReleaseCalendar,
  SbcSearchView,
  SbcTrailerPreview,
} from '@openwebclient/ui-catalog';
import type {
  SbcDevToolsOverlay,
  SbcErrorScreen,
  SbcGlossaryPanel,
  SbcGuidedTour,
  SbcLayoutInspector,
  SbcPersonaLens,
} from '@openwebclient/ui-chrome';
import type { SbcNotificationCenter, SbcSideNav } from '@openwebclient/ui-kit';
import type { SbcVideoPlayer } from '@openwebclient/ui-player';
import type {
  SbcAudioMiniPlayer,
  SbcCastPicker,
  SbcEndSlate,
  SbcEpisodeDrawer,
  SbcLiveCountdown,
  SbcLiveTvGuide,
  SbcSourceLauncher,
  SbcSubtitlePreviewer,
  SbcSyncPlayPanel,
} from '@openwebclient/ui-player-chrome';
import type { SbcRecyclerRail } from '@openwebclient/ui-recycler';
import type { SbcBookReader, SbcPhotoViewer } from '@openwebclient/ui-reader';

declare global {
  interface HTMLElementTagNameMap {
    'sbc-account-menu': SbcAccountMenu;
    'sbc-account-migration': SbcAccountMigration;
    'sbc-admin-dashboard': SbcAdminDashboard;
    'sbc-audio-mini-player': SbcAudioMiniPlayer;
    'sbc-auth-gate': SbcAuthGate;
    'sbc-book-reader': SbcBookReader;
    'sbc-carousel': SbcCarousel;
    'sbc-cast-picker': SbcCastPicker;
    'sbc-catalog-filter-bar': SbcCatalogFilterBar;
    'sbc-community-panel': SbcCommunityPanel;
    'sbc-compliance-gate': SbcComplianceGate;
    'sbc-content-details': SbcContentDetails;
    'sbc-custom-lists': SbcCustomLists;
    'sbc-devtools-overlay': SbcDevToolsOverlay;
    'sbc-downloads-panel': SbcDownloadsPanel;
    'sbc-end-slate': SbcEndSlate;
    'sbc-episode-drawer': SbcEpisodeDrawer;
    'sbc-error-screen': SbcErrorScreen;
    'sbc-glossary-panel': SbcGlossaryPanel;
    'sbc-guided-tour': SbcGuidedTour;
    'sbc-hero': SbcHero;
    'sbc-layout-inspector': SbcLayoutInspector;
    'sbc-live-countdown': SbcLiveCountdown;
    'sbc-live-tv-guide': SbcLiveTvGuide;
    'sbc-metadata-editor': SbcMetadataEditor;
    'sbc-music-hub': SbcMusicHub;
    'sbc-notification-center': SbcNotificationCenter;
    'sbc-onboarding-splash': SbcOnboardingSplash;
    'sbc-paywall-plans': SbcPaywallPlans;
    'sbc-persona-lens': SbcPersonaLens;
    'sbc-photo-viewer': SbcPhotoViewer;
    'sbc-profile-customization': SbcProfileCustomization;
    'sbc-profile-manager': SbcProfileManager;
    'sbc-recycler-rail': SbcRecyclerRail;
    'sbc-release-calendar': SbcReleaseCalendar;
    'sbc-search-view': SbcSearchView;
    'sbc-server-admin-console': SbcServerAdminConsole;
    'sbc-server-switcher': SbcServerSwitcher;
    'sbc-settings-router': SbcSettingsRouter;
    'sbc-setup-wizard': SbcSetupWizard;
    'sbc-step-flow-modal': SbcStepFlowModal;
    'sbc-side-nav': SbcSideNav;
    'sbc-source-launcher': SbcSourceLauncher;
    'sbc-subtitle-previewer': SbcSubtitlePreviewer;
    'sbc-syncplay-panel': SbcSyncPlayPanel;
    'sbc-trailer-preview': SbcTrailerPreview;
    'sbc-video-player': SbcVideoPlayer;
  }
}
