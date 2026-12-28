/** Domain group keys supported by lazy composer Custom Element loaders. */
export type ComponentGroupId = 'shell' | 'discovery' | 'account' | 'player' | 'ecosystem';

/** Structural `CustomElementRegistry` subset accepted by lazy component loaders. */
export interface ComposerCustomElementsRegistry {
  get(name: string): CustomElementConstructor | undefined;
  define(name: string, constructor: CustomElementConstructor): void;
}

type Entry = readonly [string, CustomElementConstructor];
const GRP: ReadonlyArray<readonly [ComponentGroupId, string]> = [
  ['discovery', ' home browse details search watchlist library libraries calendar lists history community '],
  ['player', ' player open-media live-tv '],
  ['ecosystem', ' live-tv comics music photos downloads admin wizard community syncplay live-countdown cast '],
  ['account', ' profiles profile-customize settings auth plans servers error end-slate metadata migration soft-register tos force-update session-expired onboarding '],
];

const isEl = (v: unknown): v is CustomElementConstructor => typeof v === 'function';

async function loadEl(p: Promise<Record<string, unknown>>): Promise<ReadonlyArray<Entry>> {
  const out: Entry[] = [];
  for (const [k, v] of Object.entries(await p)) {
    if (k.startsWith('Sbc') && isEl(v)) out.push([k.replace('DevTools', 'Devtools').replace('SyncPlay', 'Syncplay').replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase(), v]);
  }
  return out;
}

const cat = () => loadEl(import('@openwebclient/ui-catalog'));
const LOADERS: Readonly<Record<ComponentGroupId, () => Promise<ReadonlyArray<Entry>>>> = {
  shell: () => loadEl(import('@openwebclient/ui-kit')), discovery: cat, account: cat,
  player: () => loadEl(import('@openwebclient/ui-player')), ecosystem: () => loadEl(import('@openwebclient/ui-ecosystem')),
};

const pending = new WeakMap<ComposerCustomElementsRegistry, Map<ComponentGroupId, Promise<string[]>>>();
const done = new WeakMap<ComposerCustomElementsRegistry, Set<ComponentGroupId>>();
const defReg = (): ComposerCustomElementsRegistry | null => (typeof customElements < 'u' ? customElements : null);

/** Registers one domain group idempotently into `registry` using direct package chunk imports. */
export async function registerComponentGroup(g: ComponentGroupId, reg: ComposerCustomElementsRegistry | null = defReg()): Promise<string[]> {
  if (!reg || typeof reg.define !== 'function') return [];
  let m = pending.get(reg);
  if (!m) { m = new Map(); pending.set(reg, m); }
  const hit = m.get(g);
  if (hit) return hit;

  const task = (async (): Promise<string[]> => {
    const entries = await LOADERS[g]();
    const tags: string[] = [];

    for (const [t, c] of entries) if (!reg.get(t)) { reg.define(t, c); tags.push(t); }

    let s = done.get(reg);
    if (!s) { s = new Set(); done.set(reg, s); }
    s.add(g);

    return tags;
  })().catch((e: unknown) => { m.delete(g); throw e; });

  m.set(g, task);
  return task;
}

/** Resolves the ordered component domain groups required to render `view`. */
export const resolveComponentGroupsForView = (view: string): readonly ComponentGroupId[] => {
  const out: ComponentGroupId[] = ['shell'];
  for (const [id, views] of GRP) if (views.includes(` ${view} `)) out.push(id);
  return out;
};

/** Returns `true` when every component group required by `view` is registered in `registry`. */
export function areComposerComponentsLoadedForView(view: string, reg: ComposerCustomElementsRegistry | null = defReg()): boolean {
  const s = reg ? done.get(reg) : null;
  return !reg || Boolean(s && resolveComponentGroupsForView(view).every((g) => s.has(g)));
}

/** Ensures all Custom Element domain groups required by `view` are loaded and registered. */
export const ensureComposerComponentsForView = async (view: string, reg: ComposerCustomElementsRegistry | null = defReg()): Promise<string[]> =>
  (await Promise.all(resolveComponentGroupsForView(view).map((g) => registerComponentGroup(g, reg)))).flat();

/** Ensures `<sbc-audio-mini-player>` is registered on demand once an audio queue track is active. */
export const ensureAudioMiniPlayerRegistered = (reg: ComposerCustomElementsRegistry | null = defReg()): Promise<string[]> =>
  registerComponentGroup('ecosystem', reg);
