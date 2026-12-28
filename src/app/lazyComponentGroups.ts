import { createLazyComponentRegistry, type ComponentGroupEntry, type CustomElementsRegistryLike } from '@openwebclient/ui-kit/lazy-registry';

/** Domain group keys supported by lazy composer Custom Element loaders. */
export type ComponentGroupId = 'shell' | 'discovery' | 'account' | 'player' | 'ecosystem';

/** Structural `CustomElementRegistry` subset accepted by lazy component loaders. */
export type ComposerCustomElementsRegistry = CustomElementsRegistryLike;

const GRP: ReadonlyArray<readonly [ComponentGroupId, string]> = [
  ['discovery', 'home browse details search watchlist library libraries calendar lists history community'],
  ['player', 'player open-media live-tv'],
  ['ecosystem', 'live-tv comics music photos downloads admin wizard community syncplay live-countdown cast'],
  ['account', 'profiles profile-customize settings auth plans servers error end-slate metadata migration soft-register tos force-update session-expired onboarding'],
];

const loadEl = async (p: Promise<Record<string, unknown>>): Promise<ReadonlyArray<ComponentGroupEntry>> =>
  Object.entries(await p).filter((kv): kv is [string, CustomElementConstructor] => kv[0].startsWith('Sbc') && typeof kv[1] === 'function')
    .map(([k, v]) => [k.replace('DevTools', 'Devtools').replace('SyncPlay', 'Syncplay').replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase(), v]);

const loadAll = (...ps: Array<Promise<ReadonlyArray<ComponentGroupEntry>>>): Promise<ReadonlyArray<ComponentGroupEntry>> =>
  Promise.all(ps).then((xs) => xs.flat());
const kit = () => loadEl(import('@openwebclient/ui-kit'));
const chr = () => loadEl(import('@openwebclient/ui-chrome'));
const cat = () => loadEl(import('@openwebclient/ui-catalog'));
const ply = () => loadEl(import('@openwebclient/ui-player'));

const viewGroups: Record<string, ComponentGroupId[]> = {};
for (const [id, views] of GRP) for (const v of views.split(' ')) (viewGroups[v] ??= ['shell']).push(id);

const registry = createLazyComponentRegistry<ComponentGroupId>({
  loaders: {
    shell: () => loadAll(kit(), chr()),
    discovery: cat,
    account: cat,
    player: ply,
    ecosystem: () => loadAll(
      loadEl(import('@openwebclient/ui-live')),
      loadEl(import('@openwebclient/ui-books')),
      loadEl(import('@openwebclient/ui-music')),
      loadEl(import('@openwebclient/ui-admin')),
      cat(),
      ply(),
    ),
  },
  viewGroups,
  tagGroupMap: {},
  defaultViewGroups: ['shell'],
});

/** Registers one domain group idempotently into `registry` using direct package chunk imports. */
export const registerComponentGroup = (g: ComponentGroupId, reg?: ComposerCustomElementsRegistry | null): Promise<string[]> =>
  registry.registerComponentGroup(g, reg);

/** Resolves the ordered component domain groups required to render `view`. */
export const resolveComponentGroupsForView = (view: string): readonly ComponentGroupId[] => viewGroups[view] ?? ['shell'];

/** Returns `true` when every component group required by `view` is registered in `registry`. */
export const areComposerComponentsLoadedForView = (view: string, reg?: ComposerCustomElementsRegistry | null): boolean =>
  registry.areComponentsLoadedForView(view, reg);

/** Ensures all Custom Element domain groups required by `view` are loaded and registered. */
export const ensureComposerComponentsForView = (view: string, reg?: ComposerCustomElementsRegistry | null): Promise<string[]> =>
  registry.ensureComponentsForView(view, reg);

/** Ensures `<sbc-audio-mini-player>` is registered on demand once an audio queue track is active. */
export const ensureAudioMiniPlayerRegistered = (reg?: ComposerCustomElementsRegistry | null): Promise<string[]> =>
  registry.registerComponentGroup('ecosystem', reg);
