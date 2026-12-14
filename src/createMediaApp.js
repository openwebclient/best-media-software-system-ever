import {
  getRuntimeBasePathSnapshot,
  resolveStaticAssetUrl,
} from '@build-once-spa/runtime-base-path';
import {
  createAccessibilityAnnouncer,
  createClientRouter,
  createDefaultClientState,
  createDeviceContext,
  createErrorManager,
  createEventBus,
  createFeatureFlags,
  createI18n,
  createInputManager,
  createPlaybackEngine,
  createReactiveStore,
  createTelemetryPipeline,
  registerAllComponents,
} from 'shared-browser-client-components';

import { DEFAULT_CATALOG, flattenCatalogItems } from './catalogData.js';

export const APP_ROUTES = Object.freeze([
  { path: '/', view: 'home' },
  { path: '/browse', view: 'browse' },
  { path: '/items/:id', view: 'details' },
  { path: '/watch/:id', view: 'player' },
  { path: '/search', view: 'search' },
  { path: '/watchlist', view: 'watchlist' },
  { path: '/history', view: 'history' },
  { path: '/profiles', view: 'profiles' },
  { path: '/settings', view: 'settings' },
  { path: '/auth', view: 'auth' },
  { path: '*', view: 'error' },
]);

/**
 * Staged async application composer (framework-agnostic, plain JS, event-based/reactive).
 * Stitches `shared-browser-client-components` together for a targeted client platform
 * while delegating runtime base-path, asset prefixing, and packaged `file://` behavior
 * strictly to `@build-once-spa/runtime-base-path`.
 */
export function createMediaApp({
  targetConfig,
  catalog = DEFAULT_CATALOG,
  runtimeGlobal,
  telemetrySinks = [],
  lifecycle = {},
} = {}) {
  if (!targetConfig || !targetConfig.targetId) {
    throw new Error('createMediaApp requires a targetConfig with a valid targetId.');
  }

  const eventBus = createEventBus();
  const bootStages = [];

  function recordStage(stage, detail = {}) {
    const entry = { stage, timestamp: Date.now(), ...detail };
    bootStages.push(entry);
    eventBus.emit('app:boot-stage', entry);
  }

  // Stage 1: Runtime base-path snapshot via @build-once-spa/runtime-base-path (never re-implemented)
  const runtimeSnapshot = getRuntimeBasePathSnapshot({ runtimeGlobal });
  recordStage('runtime-base-path', runtimeSnapshot);

  // Stage 2: Invert platform capabilities via DeviceContext + unified InputManager
  const deviceContext = createDeviceContext({
    targetId: targetConfig.targetId,
    overrides: targetConfig.deviceOverrides || {},
    runtimeGlobal,
    lifecycle,
  });
  const inputManager = createInputManager({ eventBus, deviceContext });
  recordStage('device-context', {
    targetId: deviceContext.targetId,
    clientClass: deviceContext.clientClass,
    inputMode: inputManager.getMode(),
    packagedRuntime: deviceContext.packagedRuntime,
  });

  // Stage 3: Reactive store, feature flags, i18n, telemetry, error manager, playback engine
  const initialState = createDefaultClientState();
  initialState.catalog = {
    hero: catalog.hero,
    rails: catalog.rails,
    selectedItem: catalog.hero,
    searchResults: flattenCatalogItems(catalog),
    query: '',
  };
  initialState.profiles = {
    items: [
      { id: 'profile-primary', name: 'Primary', maturity: 'All Ratings' },
      { id: 'profile-family', name: 'Family', maturity: 'PG & Under' },
    ],
    activeProfileId: 'profile-primary',
  };
  initialState.featureFlags = { ...(targetConfig.featureFlags || {}) };

  const store = createReactiveStore({ initialState, eventBus });
  const featureFlags = createFeatureFlags({
    defaults: { multiProfile: true, skipIntro: true, upNext: true },
    platformOverrides: targetConfig.featureFlags || {},
    eventBus,
  });
  const i18n = createI18n({
    locale: 'en-US',
    dictionaries: {
      'en-US': {
        'nav.home': 'Home',
        'nav.browse': 'Browse',
        'nav.search': 'Search',
        'nav.watchlist': 'Watchlist',
        'nav.history': 'History',
        'nav.profiles': 'Profiles',
        'nav.settings': 'Settings',
      },
    },
    eventBus,
  });
  const telemetry = createTelemetryPipeline({
    deviceContext,
    sinks: telemetrySinks,
    eventBus,
  });
  const announcer = createAccessibilityAnnouncer({ eventBus });
  const errorManager = createErrorManager({ eventBus, store });
  const playback = createPlaybackEngine({ deviceContext, eventBus, store });
  recordStage('reactive-services', {
    enabledViews: targetConfig.enabledViews || [],
    flags: featureFlags.getAll(),
  });

  // Stage 4: Subpath-aware router delegating to @build-once-spa/runtime-base-path
  const enabledViews = new Set(targetConfig.enabledViews || APP_ROUTES.map((r) => r.view));
  const activeRoutes = APP_ROUTES.filter((r) => r.view === 'error' || enabledViews.has(r.view));
  const router = createClientRouter({
    routes: activeRoutes,
    eventBus,
    runtimeGlobal,
  });

  const allItems = flattenCatalogItems(catalog);

  function findItem(id) {
    return allItems.find((item) => item.id === id) || catalog.hero;
  }

  function openItemDetails(id) {
    const item = findItem(id);
    store.dispatch('STATE/PATCH', {
      catalog: { ...store.getState().catalog, selectedItem: item },
    });
    telemetry.track('catalog:view_details', { itemId: item.id });
    return router.navigate(`/items/${item.id}`);
  }

  function playItem(id) {
    const item = findItem(id);
    const idx = allItems.findIndex((i) => i.id === item.id);
    const upNextItem = allItems[(idx + 1) % allItems.length] || null;
    const state = playback.load(item, { upNextItem });
    store.dispatch('HISTORY/RECORD', { id: item.id, title: item.title });
    telemetry.track('playback:start', {
      itemId: item.id,
      maxBitrateKbps: state.hardwareConfig.maxBitrateKbps,
    });
    announcer.announce(`Playing ${item.title}`);
    router.navigate(`/watch/${item.id}`);
    return state;
  }

  function searchCatalog(query) {
    const q = String(query || '').trim().toLowerCase();
    const matches = q
      ? allItems.filter(
          (item) =>
            item.title.toLowerCase().includes(q) ||
            String(item.synopsis || '').toLowerCase().includes(q),
        )
      : allItems;
    store.dispatch('STATE/PATCH', {
      catalog: { ...store.getState().catalog, query: String(query || ''), searchResults: matches },
    });
    telemetry.track('catalog:search', { query: q, count: matches.length });
    return matches;
  }

  async function boot() {
    const registeredTags = registerAllComponents();
    const stopRouter = router.start();
    recordStage('ready', {
      registeredComponentCount: registeredTags.length,
      initialRoute: router.getCurrent().path,
    });
    telemetry.track('app:ready', {
      targetId: deviceContext.targetId,
      basePath: router.basePath,
      packaged: router.packaged,
    });
    eventBus.emit('app:ready', {
      targetId: deviceContext.targetId,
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
    runtimeSnapshot,
    deviceContext,
    eventBus,
    store,
    featureFlags,
    i18n,
    telemetry,
    announcer,
    errorManager,
    inputManager,
    playback,
    router,
    boot,
    openItemDetails,
    playItem,
    searchCatalog,
    resolveAsset: (assetPath) => resolveStaticAssetUrl(assetPath, { runtimeGlobal }),
    getBootStages: () => bootStages.slice(),
  });
}
