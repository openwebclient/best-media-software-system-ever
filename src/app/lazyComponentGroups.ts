import { createStandardComponentRegistry } from '@openwebclient/app-kit/app';
import { VIEW_COMPONENT_GROUPS, type ComponentGroupId } from '@openwebclient/app-kit/routing';
import type { ComponentGroupEntry, CustomElementsRegistryLike } from '@openwebclient/ui-kit/lazy-registry';

export type { ComponentGroupId };

/** Structural `CustomElementRegistry` subset accepted by lazy component loaders. */
export type ComposerCustomElementsRegistry = CustomElementsRegistryLike;

const loadEl = async (p: Promise<Record<string, unknown>>): Promise<ReadonlyArray<ComponentGroupEntry>> =>
  Object.entries(await p).filter((kv): kv is [string, CustomElementConstructor] => kv[0].startsWith('Sbc') && typeof kv[1] === 'function')
    .map(([k, v]) => [k.replace('DevTools', 'Devtools').replace('SyncPlay', 'Syncplay').replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase(), v]);

const loadAll = (...ps: Array<Promise<ReadonlyArray<ComponentGroupEntry>>>): Promise<ReadonlyArray<ComponentGroupEntry>> =>
  Promise.all(ps).then((xs) => xs.flat());

const kit = () => loadEl(import('@openwebclient/ui-kit'));
const chr = () => loadEl(import('@openwebclient/ui-chrome'));
const cat = () => loadEl(import('@openwebclient/ui-catalog'));
const rec = () => loadEl(import('@openwebclient/ui-recycler'));
const ply = () => loadEl(import('@openwebclient/ui-player'));
const pchr = () => loadEl(import('@openwebclient/ui-player-chrome'));
const acc = () => loadEl(import('@openwebclient/ui-account'));
const rdr = () => loadEl(import('@openwebclient/ui-reader'));

const registry = createStandardComponentRegistry({
  loaders: {
    shell: () => loadAll(kit(), chr()),
    discovery: () => loadAll(cat(), rec()),
    player: () => loadAll(ply(), pchr()),
    account: acc,
    live: pchr,
    books: rdr,
    music: () => loadAll(cat(), pchr()),
    admin: acc,
  },
  tagGroupMap: {},
});

/** Registers one domain group idempotently into `registry` using direct package chunk imports. */
export const registerComponentGroup = (g: ComponentGroupId, reg?: ComposerCustomElementsRegistry | null): Promise<string[]> =>
  registry.registerComponentGroup(g, reg);

/** Resolves the ordered component domain groups required to render `view`. */
export const resolveComponentGroupsForView = (view: string): readonly ComponentGroupId[] =>
  (Object.hasOwn(VIEW_COMPONENT_GROUPS, view) ? VIEW_COMPONENT_GROUPS[view as keyof typeof VIEW_COMPONENT_GROUPS] : null) ?? ['shell'];

/** Returns `true` when every component group required by `view` is registered in `registry`. */
export const areComposerComponentsLoadedForView = (view: string, reg?: ComposerCustomElementsRegistry | null): boolean =>
  registry.areComponentsLoadedForView(view, reg);

/** Ensures all Custom Element domain groups required by `view` are loaded and registered. */
export const ensureComposerComponentsForView = (view: string, reg?: ComposerCustomElementsRegistry | null): Promise<string[]> =>
  registry.ensureComponentsForView(view, reg);

/** Ensures `<sbc-audio-mini-player>` is registered on demand once an audio queue track is active. */
export const ensureAudioMiniPlayerRegistered = (reg?: ComposerCustomElementsRegistry | null): Promise<string[]> =>
  registry.registerComponentGroup('music', reg);
