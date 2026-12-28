import {
  areComponentsLoadedForView,
  COMPONENT_VIEW_GROUPS,
  ensureComponentsForTags,
  ensureComponentsForView,
  getLoadedComponentGroups,
  registerComponentGroup,
  type ComponentGroupId,
} from '@openwebclient/all/lazy-registry';

/** Structural `CustomElementRegistry` subset accepted by lazy component loaders. */
export type ComposerCustomElementsRegistry = NonNullable<Parameters<typeof registerComponentGroup>[1]>;

/** Additional composer-only route view to component group mappings augmenting `COMPONENT_VIEW_GROUPS`. */
export const COMPOSER_EXTRA_VIEW_GROUPS: Readonly<Record<string, readonly ComponentGroupId[]>> = Object.freeze({
  calendar: ['shell', 'discovery'],
  lists: ['shell', 'discovery'],
  history: ['shell', 'discovery'],
  community: ['shell', 'discovery', 'ecosystem'],
  'live-countdown': ['shell', 'ecosystem'],
  cast: ['shell', 'ecosystem'],
  'end-slate': ['shell', 'account'],
  metadata: ['shell', 'account'],
  migration: ['shell', 'account'],
  'soft-register': ['shell', 'account'],
  tos: ['shell', 'account'],
  'force-update': ['shell', 'account'],
  'session-expired': ['shell', 'account'],
  onboarding: ['shell', 'account'],
});

/** Resolves the ordered component domain groups required to render `view`. */
export function resolveComponentGroupsForView(view: string): readonly ComponentGroupId[] {
  if (Object.prototype.hasOwnProperty.call(COMPOSER_EXTRA_VIEW_GROUPS, view)) {
    return COMPOSER_EXTRA_VIEW_GROUPS[view] ?? ['shell'];
  }

  return COMPONENT_VIEW_GROUPS[view] ?? ['shell'];
}

/** Returns `true` when every component group required by `view` is registered in `registry`. */
export function areComposerComponentsLoadedForView(
  view: string,
  registry?: ComposerCustomElementsRegistry | null,
): boolean {
  if (Object.prototype.hasOwnProperty.call(COMPOSER_EXTRA_VIEW_GROUPS, view)) {
    const activeRegistry = registry === undefined
      ? (typeof customElements !== 'undefined' ? customElements : null)
      : registry;
    if (!activeRegistry) return true;

    const loaded = new Set(getLoadedComponentGroups(activeRegistry));
    return resolveComponentGroupsForView(view).every((group) => loaded.has(group));
  }

  return areComponentsLoadedForView(view, registry);
}

/** Ensures all Custom Element domain groups required by `view` are loaded and registered. */
export async function ensureComposerComponentsForView(
  view: string,
  registry?: ComposerCustomElementsRegistry | null,
): Promise<string[]> {
  if (Object.prototype.hasOwnProperty.call(COMPOSER_EXTRA_VIEW_GROUPS, view)) {
    const groups = resolveComponentGroupsForView(view);
    const lists = await Promise.all(groups.map((group) => registerComponentGroup(group, registry)));
    return lists.flat();
  }

  return ensureComponentsForView(view, registry);
}

/** Ensures `<sbc-audio-mini-player>` is registered on demand once an audio queue track is active. */
export async function ensureAudioMiniPlayerRegistered(
  registry?: ComposerCustomElementsRegistry | null,
): Promise<string[]> {
  return ensureComponentsForTags(['sbc-audio-mini-player'], registry);
}
