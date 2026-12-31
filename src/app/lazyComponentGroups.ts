import { createStandardComponentRegistry } from '@openwebclient/app-kit/app';
import type { ComponentGroupId } from '@openwebclient/app-kit/routing';
import type { ComponentGroupEntry, ComponentGroupLoader, CustomElementsRegistryLike } from '@openwebclient/ui-kit/lazy-registry';

export type { ComponentGroupId };

/** Structural `CustomElementRegistry` subset accepted by lazy component loaders. */
export type ComposerCustomElementsRegistry = CustomElementsRegistryLike;

const loadEl = async (p: Promise<Record<string, unknown>>): Promise<ReadonlyArray<ComponentGroupEntry>> =>
  Object.entries(await p).filter((kv): kv is [string, CustomElementConstructor] => kv[0].startsWith('Sbc') && typeof kv[1] === 'function')
    .map(([k, v]) => [k.replace('DevTools', 'Devtools').replace('SyncPlay', 'Syncplay').replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase(), v]);

const loadAll = (...ps: Array<Promise<ReadonlyArray<ComponentGroupEntry>>>): Promise<ReadonlyArray<ComponentGroupEntry>> =>
  Promise.all(ps).then((xs) => xs.flat());

const cat = () => loadEl(import('@openwebclient/ui-catalog'));
const pchr = () => loadEl(import('@openwebclient/ui-player-chrome'));
const acc = () => loadEl(import('@openwebclient/ui-account'));

const loaders: Readonly<Record<ComponentGroupId, ComponentGroupLoader>> = {
  shell: () => loadAll(loadEl(import('@openwebclient/ui-kit')), loadEl(import('@openwebclient/ui-chrome'))),
  discovery: () => loadAll(cat(), loadEl(import('@openwebclient/ui-recycler'))),
  player: () => loadAll(loadEl(import('@openwebclient/ui-player')), pchr()),
  account: acc,
  live: pchr,
  books: () => loadEl(import('@openwebclient/ui-reader')),
  music: () => loadAll(cat(), pchr()),
  admin: acc,
};

const registry = createStandardComponentRegistry({
  loaders,
  tagGroupMap: {},
});

/** Registers one domain group idempotently into `registry` using direct package chunk imports. */
export const registerComponentGroup = (g: ComponentGroupId, reg?: ComposerCustomElementsRegistry | null): Promise<string[]> =>
  registry.registerComponentGroup(g, reg);

/** Returns `true` when every component group required by `view` is registered in `registry`. */
export const areComposerComponentsLoadedForView = (view: string, reg?: ComposerCustomElementsRegistry | null): boolean =>
  registry.areComponentsLoadedForView(view, reg);

/** Ensures all Custom Element domain groups required by `view` are loaded and registered. */
export const ensureComposerComponentsForView = (view: string, reg?: ComposerCustomElementsRegistry | null): Promise<string[]> =>
  registry.ensureComponentsForView(view, reg);

/** Ensures `<sbc-audio-mini-player>` is registered on demand once an audio queue track is active. */
export const ensureAudioMiniPlayerRegistered = (reg?: ComposerCustomElementsRegistry | null): Promise<string[]> =>
  registry.registerComponentGroup('music', reg);
