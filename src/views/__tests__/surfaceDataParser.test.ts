import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { toMediaSurfaceData } from '../surfaceDataParser.ts';

describe('surfaceDataParser unit tests', () => {
  it('should return null on non-object input and parse persona, tour, and glossary entries', () => {
    assert.equal(toMediaSurfaceData(null), null);
    const parsed = toMediaSurfaceData({
      personaEntries: [{ id: 'cto', label: 'CTO', metrics: [{ label: 'Cost', value: '$0' }], highlights: ['Fast'] }],
      tourSteps: [{ id: 'step-1', title: 'Browse', summary: 'Explore' }],
      glossary: { lrud: { term: 'LRUD', plainDefinition: 'D-pad nav' } },
    });
    assert.equal(parsed?.personaEntries?.[0]?.id, 'cto');
    assert.equal(parsed?.tourSteps?.[0]?.why, 'Explore');
    assert.equal(parsed?.glossary?.['lrud']?.definition, 'D-pad nav');
  });
});
