import type {
  ProfileRecord,
  SbcAccountMigration,
  SbcCatalogFilterBar,
  SbcCommunityPanel,
  SbcComplianceGate,
  SbcCustomLists,
  SbcOnboardingSplash,
  SbcProfileCustomization,
  SbcReleaseCalendar,
  SbcTrailerPreview,
} from 'shared-browser-client-components';
import { selectCatalogState, selectProfilesState, selectSelectedItem } from '../../selectors/index.ts';
import { mountEl } from './artworkResolver.ts';
import type { ViewRendererContext } from './catalogViews.ts';

const mountGate = (viewHost: HTMLElement, config: SbcComplianceGate['config']): void => {
  mountEl<SbcComplianceGate>(viewHost, 'sbc-compliance-gate', (el) => { el.config = config; });
};

const mountAccountFlow = (viewHost: HTMLElement, mode: 'migrate' | 'soft-register'): void => {
  mountEl<SbcAccountMigration>(viewHost, 'sbc-account-migration', (el) => { el.mode = mode; });
};

/** View renderers for consumer-web discovery, community, onboarding, and compliance flows. */
export const CONSUMER_AND_LIFECYCLE_RENDERERS: Readonly<Record<string, (ctx: ViewRendererContext) => void>> = {
  calendar: ({ viewHost }) => {
    mountEl<SbcCatalogFilterBar>(viewHost, 'sbc-catalog-filter-bar');
    mountEl<SbcReleaseCalendar>(viewHost, 'sbc-release-calendar', (cal) => {
      cal.entries = [
        { id: 'sim-1', day: 'Mon', timeLabel: '14:00', title: 'Star Drifters', episodeLabel: 'EP 12', isDub: false },
        { id: 'sim-2', day: 'Mon', timeLabel: '16:30', title: 'Orbital Express', episodeLabel: 'EP 8', isDub: true },
      ];
    });
  },
  lists: ({ viewHost }) => {
    mountEl<SbcCustomLists>(viewHost, 'sbc-custom-lists', (el) => {
      el.lists = [{ id: 'list-weekend', name: 'Weekend Queue', itemIds: ['item-1', 'item-2'] }];
    });
  },
  community: ({ route, state, viewHost }) => {
    const selected = selectSelectedItem(state) || selectCatalogState(state).hero;
    const itemId = String(route.params['id'] || selected?.['id'] || 'item-1');

    mountEl<SbcTrailerPreview>(viewHost, 'sbc-trailer-preview', (el) => {
      el.item = {
        itemId,
        title: String(selected?.['title'] || 'Featured Preview'),
        posterUrl: String(selected?.['backdropUrl'] || selected?.['posterUrl'] || ''),
        trailerUrl: String(selected?.['trailerUrl'] || 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4'),
      };
    });
    mountEl<SbcCommunityPanel>(viewHost, 'sbc-community-panel', (el) => {
      el.itemId = itemId;
      el.comments = [
        { id: 'c-1', author: 'Viewer01', body: 'Incredible soundtrack and pacing.', rating: 5 },
        { id: 'c-2', author: 'Viewer02', body: 'The final reveal changes everything.', spoiler: true, rating: 5 },
      ];
    });
  },
  migration: ({ viewHost }) => mountAccountFlow(viewHost, 'migrate'),
  'soft-register': ({ viewHost }) => mountAccountFlow(viewHost, 'soft-register'),
  tos: ({ viewHost }) => mountGate(viewHost, { kind: 'tos', tosVersion: '2026-01' }),
  'force-update': ({ viewHost }) => mountGate(viewHost, { kind: 'force-update', version: '0.1.0', minVersion: '0.2.0' }),
  'session-expired': ({ viewHost }) => mountGate(viewHost, { kind: 'session-expired' }),
  onboarding: ({ viewHost }) => {
    mountEl<SbcOnboardingSplash>(viewHost, 'sbc-onboarding-splash', (el) => { el.setAttribute('mode', 'onboarding'); });
  },
  'profile-customize': ({ state, viewHost }) => {
    const profiles = selectProfilesState(state);
    const items = profiles.items as ProfileRecord[];
    const active = items.find((p) => p.id === profiles.activeProfileId) ?? items[0];

    mountEl<SbcProfileCustomization>(viewHost, 'sbc-profile-customization', (panel) => {
      panel.config = {
        mode: 'customize',
        profileId: active?.id,
        profileName: active?.name || 'Primary Profile',
        profiles: items.map((p, idx) => ({ id: p.id || `profile-${idx}`, name: p.name || 'Profile', isPrimary: idx === 0 })),
      };
    });
  },
};
