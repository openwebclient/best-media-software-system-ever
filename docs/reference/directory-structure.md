<div align="center">

# Directory Structure

**`best-media-software-system-ever` — Annotated map of `src/`, `targets/`, `infra/`, `scripts/` & `tests/`**

[![Back to README](https://img.shields.io/badge/Docs-README-0ea5e9.svg)](../../README.md)
[![Architecture](https://img.shields.io/badge/Docs-Architecture-6366f1.svg)](../explanation/architecture.md)
[![RFC-001 Compliant](https://img.shields.io/badge/RFC--001-%3C%3D150%20LOC%20%7C%20Barrels-22c55e.svg)](../../CONTRIBUTING.md)

[<kbd>&nbsp;README&nbsp;</kbd>](../../README.md) [<kbd>&nbsp;Architecture&nbsp;</kbd>](../explanation/architecture.md) [<kbd>&nbsp;Testing & CI&nbsp;</kbd>](../how-to/testing-and-ci.md) [<kbd>&nbsp;Localization&nbsp;</kbd>](../how-to/localization.md)

</div>

> [!NOTE]
> Every source directory follows RFC-001 modularity rules: non-test files stay `<= 150 LOC`, each subdirectory exports a barrel `index.ts`, and tests sit alongside their owning domain in `__tests__/` or in top-level `tests/`.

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
│   ├── compose-release.ts          # CLI entry for single-target or --target all release composition
│   ├── serve-ssr.ts                # Reference Node SSR HTTP server entrypoint (`npm run serve:ssr`)
│   └── sync-component-registry.ts  # Injectable npm registry sync helper for @openwebclient/* packages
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
│   ├── ssr/                        # Runtime-agnostic SSR renderer, Node/Edge server & client hydration
│   │   ├── renderSsrRoute.ts       #   SEO/OpenGraph/JSON-LD route renderer using renderSsrDocument
│   │   ├── ssrHtmlHelpers.ts       #   HTML escaping, route matching & browser importmap injection
│   │   ├── createSsrHttpServer.ts  #   Node node:http server & Web-Standard Edge Fetch handler
│   │   ├── hydrateInitialState.ts  #   Browser window.__OPENCLIENT_INITIAL_STATE__ parser & store seeder
│   │   └── index.ts                #   SSR barrel export
│   ├── views/                      # Framework-agnostic DOM mounting & symmetric CustomEvent wiring
│   │   ├── mountMediaViews.ts      #   Root shell, header backend switcher & navigation mount
│   │   ├── renderActiveView.ts     #   Route dispatch + automatic stopPlayback() on player exit
│   │   ├── bindViewEvents.ts       #   Core, player, end-slate & live-ended CustomEvent bindings
│   │   ├── bindEcosystemEvents.ts  #   Live TV, SyncPlay, Audio, Downloads, Cast & Profile events
│   │   ├── bindJellyfinEvents.ts   #   Music, Book Reader, Photo Viewer, Admin Console, Wizard, Server & Metadata events
│   │   ├── bindConsumerWebEvents.ts #  Calendar, Catalog Filter, Custom Lists, Community, Trailer & Account Migration events
│   │   ├── renderers/              #   Shared view primitives, catalog helpers & details payload builders
│   │   └── routes/                 #   Strict 1-file-per-route Web Component view renderers (38 routes)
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
