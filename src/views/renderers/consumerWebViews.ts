import type {
  SbcAccountMigration,
  SbcCatalogFilterBar,
  SbcCommunityPanel,
  SbcCustomLists,
  SbcReleaseCalendar,
  SbcTrailerPreview,
} from 'shared-browser-client-components';
import { selectCatalogState, selectSelectedItem } from '../../selectors/index.ts';
import type { ViewRendererContext } from './catalogViews.ts';

export function renderCalendarView({ viewHost }: ViewRendererContext): void {
  const filterBar = document.createElement('sbc-catalog-filter-bar') as SbcCatalogFilterBar;
  const calendar = document.createElement('sbc-release-calendar') as SbcReleaseCalendar;
  calendar.entries = [
    { id: 'sim-1', day: 'Mon', timeLabel: '14:00', title: 'Star Drifters', episodeLabel: 'EP 12', isDub: false },
    { id: 'sim-2', day: 'Mon', timeLabel: '16:30', title: 'Orbital Express', episodeLabel: 'EP 8', isDub: true },
  ];
  viewHost.appendChild(filterBar);
  viewHost.appendChild(calendar);
}

export function renderListsView({ viewHost }: ViewRendererContext): void {
  const lists = document.createElement('sbc-custom-lists') as SbcCustomLists;
  lists.lists = [
    { id: 'list-weekend', name: 'Weekend Queue', itemIds: ['item-1', 'item-2'] },
  ];
  viewHost.appendChild(lists);
}

export function renderCommunityView({ route, state, viewHost }: ViewRendererContext): void {
  const catalog = selectCatalogState(state);
  const selected = selectSelectedItem(state) || catalog.hero;
  const itemId = String(route.params['id'] || selected?.['id'] || 'item-1');

  const trailer = document.createElement('sbc-trailer-preview') as SbcTrailerPreview;
  trailer.item = {
    itemId,
    title: String(selected?.['title'] || 'Featured Preview'),
    posterUrl: String(selected?.['backdropUrl'] || selected?.['posterUrl'] || ''),
    trailerUrl: String(selected?.['trailerUrl'] || 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4'),
  };

  const community = document.createElement('sbc-community-panel') as SbcCommunityPanel;
  community.itemId = itemId;
  community.comments = [
    { id: 'c-1', author: 'Viewer01', body: 'Incredible soundtrack and pacing.', rating: 5 },
    { id: 'c-2', author: 'Viewer02', body: 'The final reveal changes everything.', spoiler: true, rating: 5 },
  ];

  viewHost.appendChild(trailer);
  viewHost.appendChild(community);
}

export function renderMigrationView({ viewHost }: ViewRendererContext): void {
  const el = document.createElement('sbc-account-migration') as SbcAccountMigration;
  el.mode = 'migrate';
  viewHost.appendChild(el);
}

export function renderSoftRegisterView({ viewHost }: ViewRendererContext): void {
  const el = document.createElement('sbc-account-migration') as SbcAccountMigration;
  el.mode = 'soft-register';
  viewHost.appendChild(el);
}
