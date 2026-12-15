<div align="center">

# Codebase Tour — `best-media-software-system-ever`

**10-minute guided map for new engineers: staged app bootstrap, multi-backend DI, thin view composers, runtime-agnostic SSR, and 7-target release packaging.**

[<kbd>&nbsp;Back to README&nbsp;</kbd>](./README.md) [<kbd>&nbsp;Architecture&nbsp;</kbd>](./docs/architecture.md) [<kbd>&nbsp;Directory Map&nbsp;</kbd>](./docs/directory-structure.md) [<kbd>&nbsp;Demo&nbsp;</kbd>](./DEMO.md)

</div>

---

## 1. The 60-Second Mental Model

1. **Composition root (`createMediaApp`):** Stitches `shared-browser-client-components` + any DI backend (Jellyfin, Streaming OTT, or InMemory) + optional HTTP `SecurityPlaneClient` + `@build-once-spa/runtime-base-path` through 4 linear staged gates.
2. **Thin declarative views:** `src/views/` mounts `<sbc-*>` Custom Elements, binds DOM events to controller actions (`src/controllers/`), and reads state exclusively through atomic `select*` selectors (`src/selectors/`).
3. **One codebase -> 7 target releases + SSR:** Declarative JSON profiles in [`targets/`](./targets/) drive [`composeRelease.ts`](./src/release/composeRelease.ts) for `desktop-web`, `mobile-web`, `tizen` (`.wgt`), `webos` (`.ipk`), `vidaa`, `playstation`, and `xbox`, while [`src/ssr/`](./src/ssr/index.ts) serves SEO-indexed HTML and hydrates client state cleanly.

---

## 2. Read These 5 Files in Order

| Step | File | What to Look For |
| :-: | :--- | :--- |
| **1** | [`src/createMediaApp.ts`](./src/createMediaApp.ts) | Staged boot pipeline (`initRuntimeBasePath` -> `initDeviceInfo` -> `initStoreAndPlugins` -> `initAppRouter`) |
| **2** | [`src/controllers/mediaActionsController.ts`](./src/controllers/mediaActionsController.ts) | Composes playback/catalog, account/privacy, and user/admin actions without DOM coupling |
| **3** | [`src/views/mountMediaViews.ts`](./src/views/mountMediaViews.ts) | Shell DOM mount, spatial focus wiring, backend switcher, and symmetric teardown |
| **4** | [`src/ssr/renderSsrRoute.ts`](./src/ssr/renderSsrRoute.ts) | OpenGraph/JSON-LD SSR rendering + XSS-safe `window.__OPENCLIENT_INITIAL_STATE__` hydration |
| **5** | [`src/release/composeRelease.ts`](./src/release/composeRelease.ts) | Builds target-specific `dist/targets/<target>/` bundles, `sw.js`, and Tizen/webOS manifests |

---

## 3. Subsystem Deep-Dive Map

| Layer | Start Here | Key Modules | Tests |
| :--- | :--- | :--- | :--- |
| **Staged Bootstrap (`initApp`)** | [`src/initApp/index.ts`](./src/initApp/index.ts) | [`initRuntimeBasePath.ts`](./src/initApp/initRuntimeBasePath.ts), [`initDeviceInfo.ts`](./src/initApp/initDeviceInfo.ts), [`initStoreAndPlugins.ts`](./src/initApp/initStoreAndPlugins.ts) | [`src/initApp/__tests__/`](./src/initApp/__tests__/) |
| **Backend & Security DI** | [`src/bootstrap/index.ts`](./src/bootstrap/index.ts) | [`hydrateBackend.ts`](./src/bootstrap/hydrateBackend.ts), [`createJellyfinPushPlugin.ts`](./src/bootstrap/createJellyfinPushPlugin.ts), [`createSecurityPlaneClient.ts`](./src/bootstrap/createSecurityPlaneClient.ts) | [`src/bootstrap/__tests__/`](./src/bootstrap/__tests__/) |
| **Domain Controllers** | [`src/controllers/index.ts`](./src/controllers/index.ts) | [`playbackAndCatalogActions.ts`](./src/controllers/playbackAndCatalogActions.ts), [`accountAndPrivacyActions.ts`](./src/controllers/accountAndPrivacyActions.ts), [`userAndAdminActions.ts`](./src/controllers/userAndAdminActions.ts) | [`src/controllers/__tests__/`](./src/controllers/__tests__/) |
| **Views & Renderers** | [`src/views/index.ts`](./src/views/index.ts) | [`renderActiveView.ts`](./src/views/renderActiveView.ts), [`renderers/index.ts`](./src/views/renderers/index.ts), [`bindViewEvents.ts`](./src/views/bindViewEvents.ts) | [`src/views/__tests__/`](./src/views/__tests__/) |
| **SSR & Edge Handler** | [`src/ssr/index.ts`](./src/ssr/index.ts) | [`createSsrHttpServer.ts`](./src/ssr/createSsrHttpServer.ts), [`ssrHtmlHelpers.ts`](./src/ssr/ssrHtmlHelpers.ts), [`hydrateInitialState.ts`](./src/ssr/hydrateInitialState.ts) | [`src/ssr/__tests__/`](./src/ssr/__tests__/) |
| **E2E & Cross-Repo Integration** | [`tests/`](./tests/) | [`ssrChromiumHydration.test.mjs`](./tests/ssrChromiumHydration.test.mjs), [`securityPlaneIntegration.test.mjs`](./tests/securityPlaneIntegration.test.mjs), [`liveJellyfinIntegration.test.mjs`](./tests/liveJellyfinIntegration.test.mjs) | `npm run test:e2e` |

---

## 4. Common Engineering Recipes ("Where Do I Edit?")

- **Add a new route/screen:** Register the route in [`src/routes.ts`](./src/routes.ts), add a renderer under [`src/views/renderers/`](./src/views/renderers/index.ts), wire events in [`bindViewEvents.ts`](./src/views/bindViewEvents.ts), and add specs in [`mountAndRenderers.test.mjs`](./src/views/__tests__/mountAndRenderers.test.mjs).
- **Add a new platform release target:** Add `targets/<target>.json`, update [`oemManifests.ts`](./src/release/oemManifests.ts) if OEM metadata is needed, and verify with `npm run build:all-targets`.
- **Connect to `openclient-security-plane`:** Use [`createSecurityPlaneClient`](./src/bootstrap/createSecurityPlaneClient.ts) and see the live wire flow in [`tests/securityPlaneIntegration.test.mjs`](./tests/securityPlaneIntegration.test.mjs).
