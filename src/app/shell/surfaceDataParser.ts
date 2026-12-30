import type {
  GlossaryDictionary, GlossaryEntry, GuidedTourStep, PersonaLensEntry, PersonaLensMetric,
} from '@openwebclient/ui-chrome';
import { isRecord, pickStrings, readOptNumber, readOptString, toRecordArray } from '#utils';

/** Static RFC-005 §4 surface payloads hydrated from `#bmsse-surface-data` in `index.html`. */
export interface MediaSurfaceData {
  readonly personaEntries?: readonly PersonaLensEntry[];
  readonly tourSteps?: readonly GuidedTourStep[];
  readonly glossary?: GlossaryDictionary;
}

const strArr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const s = readOptString, rec = toRecordArray;

/** Parses `#bmsse-surface-data` JSON into typed PersonaLens, GuidedTour, and Glossary payloads. */
export const toMediaSurfaceData = (raw: unknown): MediaSurfaceData | null => {
  if (!isRecord(raw)) return null;

  const personaEntries: PersonaLensEntry[] = rec(raw['personaEntries']).flatMap((e) => {
    const id = s(e, 'id'), label = s(e, 'label');
    if (!id || !label) return [];
    const metrics: PersonaLensMetric[] = rec(e['metrics']).flatMap((m) =>
      typeof m['label'] === 'string' && typeof m['value'] === 'string' ? [{ label: m['label'], value: m['value'] }] : [],
    );
    return [{ id, label, headline: s(e, 'headline') ?? label, summary: s(e, 'summary') ?? '', metrics, highlights: strArr(e['highlights']) }];
  });

  const tourSteps: GuidedTourStep[] = rec(raw['tourSteps']).flatMap((x, i) => {
    const id = s(x, 'id'), title = s(x, 'title');
    if (!id || !title) return [];
    return [{
      id, stepNumber: readOptNumber(x, 'stepNumber') ?? i + 1, title,
      why: s(x, 'why') ?? s(x, 'summary') ?? '', ctaLabel: s(x, 'ctaLabel') ?? 'Continue',
    }];
  });

  const glossary: Record<string, GlossaryEntry> = {};
  for (const [k, v] of isRecord(raw['glossary']) ? Object.entries(raw['glossary']) : []) {
    if (!isRecord(v) || typeof v['term'] !== 'string') continue;
    const definition = s(v, 'definition') ?? s(v, 'plainDefinition');
    if (!definition) continue;
    glossary[k] = {
      term: v['term'], definition, ...pickStrings(v, ['category', 'formalExpansion']),
      ...(Array.isArray(v['aliases']) ? { aliases: strArr(v['aliases']) } : {}),
    };
  }

  return { personaEntries, tourSteps, glossary };
};
