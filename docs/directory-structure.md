# Directory Structure (`best-media-software-system-ever`)

Every source directory follows RFC-001 modularity rules: files stay `<= 150 LOC`, each subdirectory exports a barrel `index.ts`, and tests sit alongside their owning domain in `__tests__/` or in top-level `tests/`.

```text
best-media-software-system-ever/
├── .github/
│   ├── ISSUE_TEMPLATE/             # Bug report & feature request templates
│   ├── PULL_REQUEST_TEMPLATE.md    # Enforced by @build-once-spa/deploy-cli quality:check
│   └── workflows/
│       └── preview-release.yml     # Reusable Build-Once-SPA-Platform preview/release workflow
├── docs/                           # Architecture, directory map, testing/CI, localization guides
├── infra/
│   └── createMediaHostingStack.mjs # AWS CDK stack delegating to @build-once-spa/cdk-spa-preview
├── public/                         # Static public assets copied into composed releases
├── scripts/
│   └── compose-release.ts          # CLI entry for single-target or --target all release composition
├── src/
│   ├── index.ts                    # Public package barrel
│   ├── appStateTypes.ts            # ComposerState & target manifest TypeScript interfaces
│   ├── types.ts                    # ComposerApp & runtime service TypeScript contracts
│   ├── routes.ts                   # Canonical route table (VOD, Live TV, Music, Books, Photos, Admin, Wizard, Servers, Metadata)
│   ├── createMediaApp.ts           # Main DI application factory
│   ├── browserEntry.ts             # Browser bootstrap (?backend=jellyfin|ott|jellyfin-live)
│   ├── initApp/                    # Staged boot pipeline & 6 EventBus plugins
│   │   ├── initRuntimeBasePath.ts  #   Delegates base path & packaged fallback to runtime-base-path
│   │   ├── initDeviceInfo.ts       #   Builds DeviceContext & playback capability profile
│   │   ├── initAppRouter.ts        #   Mounts ClientRouter with APP_ROUTES
│   │   └── initStoreAndPlugins.ts  #   Creates ReactiveStore + registers 6 EventBus plugins
│   ├── bootstrap/                  # Media service creation & initial backend hydration
│   │   ├── createMediaServices.ts  #   Instantiates playback, audio, SyncPlay, downloads, cast, themeManager, consentManager
│   │   └── hydrateBackend.ts       #   Hydrates catalog, profiles, libraries, live TV & admin info
│   ├── controllers/                # Domain action controllers (playback, catalog, account, admin)
│   ├── selectors/                  # Memoized atomic state selectors
│   ├── views/                      # Framework-agnostic DOM mounting & symmetric CustomEvent wiring
│   │   ├── mountMediaViews.ts      #   Root shell, header backend switcher & navigation mount
│   │   ├── renderActiveView.ts     #   Route dispatch + automatic stopPlayback() on player exit
│   │   ├── bindViewEvents.ts       #   Core, player, end-slate & live-ended CustomEvent bindings
│   │   ├── bindEcosystemEvents.ts  #   Live TV, SyncPlay, Audio, Downloads, Cast & Profile events
│   │   ├── bindJellyfinEvents.ts   #   Music, Book Reader, Photo Viewer, Admin Console, Wizard, Server & Metadata events
│   │   ├── bindConsumerWebEvents.ts #  Calendar, Catalog Filter, Custom Lists, Community, Trailer & Account Migration events
│   │   └── renderers/              #   Pure per-route Web Component renderers
│   └── release/                    # Multi-target bundling & OEM packaging descriptors
│       ├── composeRelease.ts       #   Vite build + version.json stamping + target output
│       └── oemManifests.ts         #   Tizen config.xml (.wgt) & webOS appinfo.json (.ipk) emitters
├── targets/                        # Declarative JSON profiles for all 7 supported platforms
│   ├── desktop-web.json
│   ├── mobile-web.json
│   ├── tizen.json
│   ├── webos.json
│   ├── vidaa.json
│   ├── playstation.json
│   └── xbox.json
├── tests/                          # Cross-backend DI integration & live edge Chromium E2E suites
├── docker-compose.jellyfin.yml     # Optional local Jellyfin server for live DI testing
├── tsconfig.json                   # Strict TypeScript config -> dist-lib/
├── vite.config.mjs                 # Vite config integrating @build-once-spa/vite
└── package.json                    # Scripts & workspace dependencies
```
