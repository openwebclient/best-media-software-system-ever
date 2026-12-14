import {
  getRuntimeBasePathSnapshot,
  resolveStaticAssetUrl,
} from '@build-once-spa/runtime-base-path';
import {
  assertMediaBackendContract,
  createAccessibilityAnnouncer,
  createAudioQueue,
  createCastController,
  createClientRouter,
  createDefaultClientState,
  createDeviceContext,
  createDownloadManager,
  createDrmController,
  createErrorManager,
  createEventBus,
  createFeatureFlags,
  createI18n,
  createInMemoryBackendAdapter,
  createInputManager,
  createPlaybackEngine,
  createReactiveStore,
  createSyncPlayController,
  createTelemetryPipeline,
  registerAllComponents,
} from 'shared-browser-client-components';

export const APP_ROUTES = Object.freeze([
  { path: '/', view: 'home' },
  { path: '/libraries', view: 'libraries' },
  { path: '/browse', view: 'browse' },
  { path: '/items/:id', view: 'details' },
  { path: '/watch/:id', view: 'player' },
  { path: '/search', view: 'search' },
  { path: '/watchlist', view: 'watchlist' },
  { path: '/history', view: 'history' },
  { path: '/live-tv', view: 'live-tv' },
  { path: '/syncplay', view: 'syncplay' },
  { path: '/downloads', view: 'downloads' },
  { path: '/cast', view: 'cast' },
  { path: '/profiles', view: 'profiles' },
  { path: '/plans', view: 'plans' },
  { path: '/settings', view: 'settings' },
  { path: '/admin', view: 'admin' },
  { path: '/auth', view: 'auth' },
  { path: '/error', view: 'error' },
  { path: '*', view: 'error' },
]);

/**
 * Staged async, framework-agnostic, plain-JS media application composer.
 * Stitches `shared-browser-client-components` with ANY injected `MediaBackendContract`
 * (Streaming OTT / SVOD API, Jellyfin Server API, or custom backend) while delegating
 * runtime base-path & packaged `file://` behavior strictly to `@build-once-spa/runtime-base-path`.
 */
export function createMediaApp({
  targetConfig,
  backend = createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
  runtimeGlobal,
  telemetrySinks = [],
  lifecycle = {},
} = {}) {
  if (!targetConfig || !targetConfig.targetId) {
    throw new Error('createMediaApp requires a targetConfig with a valid targetId.');
  }

  const activeBackend = assertMediaBackendContract(backend);
  const eventBus = createEventBus();
  const bootStages = [];

  function recordStage(stage, detail = {}) {
    const entry = { stage, timestamp: Date.now(), ...detail };
    bootStages.push(entry);
    eventBus.emit('app:boot-stage', entry);
  }

  // Stage 1: Runtime base-path snapshot via @build-once-spa/runtime-base-path
  const runtimeSnapshot = getRuntimeBasePathSnapshot({ runtimeGlobal });
  recordStage('runtime-base-path', runtimeSnapshot);

  // Stage 2: Invert platform capabilities (DeviceContext + InputManager) & backend DI contract
  const deviceContext = createDeviceContext({
    targetId: targetConfig.targetId,
    overrides: targetConfig.deviceOverrides || {},
    runtimeGlobal,
    lifecycle,
  });
  const inputManager = createInputManager({ eventBus, deviceContext });
  recordStage('device-and-backend', {
    targetId: deviceContext.targetId,
    clientClass: deviceContext.clientClass,
    inputMode: inputManager.getMode(),
    packagedRuntime: deviceContext.packagedRuntime,
    backendId: activeBackend.id,
    backendCapabilities: activeBackend.capabilities,
  });

  // Stage 3: Reactive store & domain controllers (all consuming injected backend)
  const initialState = createDefaultClientState();
  initialState.featureFlags = { ...(targetConfig.featureFlags || {}) };
  initialState.libraries = [];
  initialState.liveTv = { channels: [], programs: [], timers: [] };
  initialState.adminInfo = null;

  const store = createReactiveStore({ initialState, eventBus });
  const featureFlags = createFeatureFlags({
    defaults: { multiProfile: true, skipIntro: true, upNext: true },
    platformOverrides: targetConfig.featureFlags || {},
    eventBus,
  });
  const i18n = createI18n({
    locale: 'en-US',
    eventBus,
  });
  const telemetry = createTelemetryPipeline({ deviceContext, sinks: telemetrySinks, eventBus });
  const announcer = createAccessibilityAnnouncer({ eventBus });
  const errorManager = createErrorManager({ eventBus, store });
  const drm = createDrmController({ deviceContext, eventBus });
  const playback = createPlaybackEngine({ deviceContext, eventBus, store });
  const audioQueue = createAudioQueue({ eventBus });
  const syncPlay = createSyncPlayController({ backend: activeBackend, eventBus });
  const downloads = createDownloadManager({ backend: activeBackend, eventBus });
  const cast = createCastController({ backend: activeBackend, eventBus });

  recordStage('reactive-services', {
    backendId: activeBackend.id,
    flags: featureFlags.getAll(),
  });

  // Stage 4: Subpath-aware router delegating strictly to @build-once-spa/runtime-base-path
  const router = createClientRouter({
    routes: APP_ROUTES,
    eventBus,
    runtimeGlobal,
  });

  async function hydrateFromBackend() {
    const [libraries, homeFeed, watchlist, profiles, channels, programs, timers] =
      await Promise.all([
        activeBackend.catalog.getLibraries(),
        activeBackend.catalog.getHomeFeed(),
        activeBackend.userData.getWatchlist(),
        activeBackend.profiles.list(),
        activeBackend.capabilities.liveTvEpg ? activeBackend.liveTv.getChannels() : Promise.resolve([]),
        activeBackend.capabilities.liveTvEpg ? activeBackend.liveTv.getGuide() : Promise.resolve([]),
        activeBackend.capabilities.dvrTimers ? activeBackend.liveTv.listTimers() : Promise.resolve([]),
      ]);

    const adminInfo = activeBackend.capabilities.serverAdmin
      ? await activeBackend.admin.getServerInfo().catch(() => null)
      : null;

    if (activeBackend.capabilities.syncPlay) {
      await syncPlay.refreshGroups().catch(() => []);
    }
    if (activeBackend.capabilities.remoteCast) {
      await cast.discoverSessions().catch(() => []);
    }

    store.dispatch('STATE/PATCH', {
      session: activeBackend.auth.getSession(),
      libraries,
      catalog: {
        hero: homeFeed.hero,
        continueWatching: homeFeed.continueWatching || [],
        nextUp: homeFeed.nextUp || [],
        rails: homeFeed.rails || [],
        selectedItem: homeFeed.hero,
        searchResults: (homeFeed.rails?.[0]?.items || []),
        query: '',
      },
      watchlist,
      profiles: {
        items: profiles,
        activeProfileId: activeBackend.auth.getSession().activeProfileId || profiles[0]?.id || null,
      },
      liveTv: { channels, programs, timers },
      adminInfo,
    });
  }

  async function openItemDetails(itemId) {
    const item = await activeBackend.catalog.getItemDetails(itemId);
    store.dispatch('STATE/PATCH', {
      catalog: { ...store.getState().catalog, selectedItem: item },
    });
    telemetry.track('catalog:view_details', { itemId: item.id, backendId: activeBackend.id });
    return router.navigate(`/items/${item.id}`);
  }

  let lastPlaybackInfo = null;

  async function playItem(itemId) {
    const item = await activeBackend.catalog.getItemDetails(itemId);
    if (item.kind === 'AUDIO' && activeBackend.capabilities.audioQueue) {
      const queueState = audioQueue.enqueue(item, { playNow: true });
      telemetry.track('audio:play', { itemId: item.id, backendId: activeBackend.id });
      announcer.announce(`Playing audio ${item.title}`);
      return queueState;
    }

    const playbackInfo = await activeBackend.playback.resolvePlaybackInfo(item.id, {
      lowMemoryMode: deviceContext.playbackProfile.lowMemoryMode,
    });
    lastPlaybackInfo = playbackInfo;
    const state = playback.load(item, { playbackInfo });
    await activeBackend.playback.reportProgress({
      itemId: item.id,
      positionSec: state.positionSec,
      state: state.status,
      sessionToken: playbackInfo.sessionToken,
      playSessionId: playbackInfo.playSessionId,
    });
    store.dispatch('HISTORY/RECORD', { id: item.id, title: item.title });
    telemetry.track('playback:start', {
      itemId: item.id,
      backendId: activeBackend.id,
      playMethod: state.playMethod,
      maxBitrateKbps: state.hardwareConfig.maxBitrateKbps,
    });
    announcer.announce(`Playing ${item.title}`);
    router.navigate(`/watch/${item.id}`);
    return state;
  }

  async function toggleWatchlist(item) {
    const currentlySaved = store.getState().watchlist.some((w) => w.id === item.id);
    await activeBackend.userData.toggleWatchlist(item.id, !currentlySaved);
    const updated = await activeBackend.userData.getWatchlist();
    store.dispatch('STATE/PATCH', { watchlist: updated });
    store.dispatch('NOTIFICATION/PUSH', {
      message: `${!currentlySaved ? 'Added to' : 'Removed from'} watchlist: ${item.title}`,
    });
    return updated;
  }

  async function searchCatalog(query) {
    const results = await activeBackend.catalog.search(query);
    store.dispatch('STATE/PATCH', {
      catalog: { ...store.getState().catalog, query: String(query || ''), searchResults: results },
    });
    telemetry.track('catalog:search', { query, count: results.length, backendId: activeBackend.id });
    return results;
  }

  async function scheduleRecording({ programId, channelId, name }) {
    const timer = await activeBackend.liveTv.scheduleTimer({ programId, channelId, name });
    const timers = await activeBackend.liveTv.listTimers();
    store.dispatch('STATE/PATCH', {
      liveTv: { ...store.getState().liveTv, timers },
    });
    store.dispatch('NOTIFICATION/PUSH', { message: `Scheduled DVR timer: ${name}` });
    return timer;
  }

  async function triggerLibraryScan() {
    const res = await activeBackend.admin.triggerLibraryRefresh();
    const adminInfo = await activeBackend.admin.getServerInfo();
    store.dispatch('STATE/PATCH', { adminInfo });
    store.dispatch('NOTIFICATION/PUSH', { message: 'Library scan started on server.' });
    return res;
  }

  async function upsertProfile(profile) {
    const created = await activeBackend.profiles.upsert(profile);
    const items = await activeBackend.profiles.list();
    store.dispatch('STATE/PATCH', {
      profiles: { ...store.getState().profiles, items },
    });
    store.dispatch('NOTIFICATION/PUSH', { message: `Saved profile: ${created.name}` });
    return created;
  }

  async function removeProfile(profileId) {
    await activeBackend.profiles.remove(profileId);
    const items = await activeBackend.profiles.list();
    store.dispatch('STATE/PATCH', {
      profiles: { ...store.getState().profiles, items },
    });
    return items;
  }

  function setLocale(nextLocale) {
    const result = i18n.setLocale(nextLocale);
    store.dispatch('SETTINGS/UPDATE', { appLanguage: result.locale, textDirection: result.dir });
    return result;
  }

  async function clearWatchHistory() {
    const res = await activeBackend.userData.clearWatchHistory();
    store.dispatch('HISTORY/CLEAR');
    store.dispatch('NOTIFICATION/PUSH', { message: 'Watch history cleared.' });
    return res;
  }

  async function boot() {
    const registeredTags = registerAllComponents();
    await hydrateFromBackend();
    const stopRouter = router.start();
    recordStage('ready', {
      registeredComponentCount: registeredTags.length,
      initialRoute: router.getCurrent().path,
      backendId: activeBackend.id,
    });
    telemetry.track('app:ready', {
      targetId: deviceContext.targetId,
      backendId: activeBackend.id,
      basePath: router.basePath,
      packaged: router.packaged,
    });
    eventBus.emit('app:ready', {
      targetId: deviceContext.targetId,
      backendId: activeBackend.id,
      basePath: router.basePath,
      bootStages: bootStages.slice(),
    });
    return {
      stop() {
        stopRouter();
      },
    };
  }

  return Object.freeze({
    targetConfig,
    backend: activeBackend,
    runtimeSnapshot,
    deviceContext,
    eventBus,
    store,
    featureFlags,
    i18n,
    telemetry,
    announcer,
    errorManager,
    drm,
    inputManager,
    playback,
    getLastPlaybackInfo: () => lastPlaybackInfo,
    audioQueue,
    syncPlay,
    downloads,
    cast,
    router,
    boot,
    hydrateFromBackend,
    openItemDetails,
    playItem,
    toggleWatchlist,
    searchCatalog,
    scheduleRecording,
    triggerLibraryScan,
    upsertProfile,
    removeProfile,
    setLocale,
    clearWatchHistory,
    resolveAsset: (assetPath) => resolveStaticAssetUrl(assetPath, { runtimeGlobal }),
    getBootStages: () => bootStages.slice(),
  });
}
