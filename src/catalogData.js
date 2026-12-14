export const DEFAULT_CATALOG = Object.freeze({
  hero: {
    id: 'feature-001',
    title: 'Atmospheric Physics: Field Recordings',
    kind: 'FEATURE',
    rating: 'PG',
    year: 2026,
    durationSec: 3420,
    durationLabel: '57m',
    synopsis:
      'Reference public-domain style documentary item demonstrating build-once delivery and unified input across desktop browsers, Smart TVs, and game consoles.',
    skipSegments: [
      { label: 'Intro', startSec: 20, endSec: 75 },
      { label: 'Credits', startSec: 3320, endSec: 3420 },
    ],
    episodes: [
      { id: 'ep-101', title: 'Part 1: Troposphere Dynamics', durationSec: 1710, durationLabel: '28m' },
      { id: 'ep-102', title: 'Part 2: Stratospheric Currents', durationSec: 1710, durationLabel: '29m' },
    ],
  },
  rails: [
    {
      id: 'rail-featured',
      title: 'Featured Releases',
      items: [
        {
          id: 'feature-001',
          title: 'Atmospheric Physics: Field Recordings',
          kind: 'FEATURE',
          rating: 'PG',
          year: 2026,
          durationSec: 3420,
          durationLabel: '57m',
          synopsis: 'Reference documentary stream.',
        },
        {
          id: 'series-002',
          title: 'Systems Architecture Foundations',
          kind: 'SERIES',
          rating: 'G',
          year: 2026,
          durationSec: 2700,
          durationLabel: '45m',
          synopsis: 'Modular engineering lecture series.',
          episodes: [
            { id: 'ep-201', title: 'Episode 1: Dependency Inversion', durationSec: 1350, durationLabel: '22m' },
            { id: 'ep-202', title: 'Episode 2: Edge Cache Discipline', durationSec: 1350, durationLabel: '23m' },
          ],
        },
        {
          id: 'live-003',
          title: 'Open Observatory Live Feed',
          kind: 'LIVE',
          rating: 'NR',
          year: 2026,
          durationSec: 0,
          durationLabel: 'LIVE',
          isLive: true,
          synopsis: '24/7 continuous telemetry and reference stream.',
        },
      ],
    },
    {
      id: 'rail-catalog',
      title: 'Browse Catalog',
      items: [
        {
          id: 'doc-004',
          title: 'Marine Acoustics Archive',
          kind: 'DOCUMENTARY',
          rating: 'G',
          year: 2025,
          durationSec: 3100,
          durationLabel: '52m',
          synopsis: 'Deep-ocean acoustic field survey.',
        },
        {
          id: 'doc-005',
          title: 'Precision Optics & Microscopy',
          kind: 'DOCUMENTARY',
          rating: 'PG',
          year: 2026,
          durationSec: 2880,
          durationLabel: '48m',
          synopsis: 'High-contrast imaging study.',
        },
      ],
    },
  ],
});

export function flattenCatalogItems(catalog = DEFAULT_CATALOG) {
  const map = new Map();
  if (catalog.hero) map.set(catalog.hero.id, catalog.hero);
  for (const rail of catalog.rails || []) {
    for (const item of rail.items || []) {
      if (!map.has(item.id)) map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}
