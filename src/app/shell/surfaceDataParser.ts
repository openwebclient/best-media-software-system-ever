import type {
  GlossaryDictionary, GlossaryEntry, GuidedTourStep, PersonaLensEntry, PersonaLensMetric,
} from 'shared-browser-client-components';
import { isRecord, pickStrings, readOptNumber, readOptString, toRecordArray } from '#utils';

/** Static RFC-005 §4 surface payloads hydrated from `#bmsse-surface-data` in `index.html`. */
export interface MediaSurfaceData {
  readonly personaEntries?: readonly PersonaLensEntry[];
  readonly tourSteps?: readonly GuidedTourStep[];
  readonly glossary?: GlossaryDictionary;
}

const strArr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** Parses `#bmsse-surface-data` JSON into typed PersonaLens, GuidedTour, and Glossary payloads. */
export function toMediaSurfaceData(raw: unknown): MediaSurfaceData | null {
  if (!isRecord(raw)) return null;

  const personaEntries: PersonaLensEntry[] = toRecordArray(raw['personaEntries']).flatMap((e) => {
    const id = readOptString(e, 'id'), label = readOptString(e, 'label');
    if (!id || !label) return [];
    const metrics: PersonaLensMetric[] = toRecordArray(e['metrics']).flatMap((m) =>
      typeof m['label'] === 'string' && typeof m['value'] === 'string' ? [{ label: m['label'], value: m['value'] }] : [],
    );
    return [{ id, label, headline: readOptString(e, 'headline') ?? label, summary: readOptString(e, 'summary') ?? '', metrics, highlights: strArr(e['highlights']) }];
  });

  const tourSteps: GuidedTourStep[] = toRecordArray(raw['tourSteps']).flatMap((s, i) => {
    const id = readOptString(s, 'id'), title = readOptString(s, 'title');
    if (!id || !title) return [];
    return [{
      id, stepNumber: readOptNumber(s, 'stepNumber') ?? i + 1, title,
      why: readOptString(s, 'why') ?? readOptString(s, 'summary') ?? '', ctaLabel: readOptString(s, 'ctaLabel') ?? 'Continue',
    }];
  });

  const glossary: Record<string, GlossaryEntry> = {};
  for (const [k, v] of isRecord(raw['glossary']) ? Object.entries(raw['glossary']) : []) {
    if (!isRecord(v) || typeof v['term'] !== 'string') continue;
    const definition = readOptString(v, 'definition') ?? readOptString(v, 'plainDefinition');
    if (!definition) continue;
    glossary[k] = {
      term: v['term'], definition, ...pickStrings(v, ['category', 'formalExpansion']),
      ...(Array.isArray(v['aliases']) ? { aliases: strArr(v['aliases']) } : {}),
    };
  }

  return { personaEntries, tourSteps, glossary };
}
