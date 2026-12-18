import {
  OPEN_COMICS_AND_MANGA_LIBRARY,
  type SbcBookReader,
  type SbcMetadataEditor,
  type SbcMusicHub,
  type SbcPhotoViewer,
  type SbcServerAdminConsole,
  type SbcServerSwitcher,
  type SbcSetupWizard,
} from 'shared-browser-client-components';
import { selectCatalogState, selectSelectedItem } from '../../selectors/index.ts';
import { resolveCatalogArtworkUrl } from './artworkResolver.ts';
import type { ViewRendererContext } from './catalogViews.ts';

export function renderMusicView({ viewHost }: ViewRendererContext): void {
  const hub = document.createElement('sbc-music-hub') as SbcMusicHub;
  hub.musicState = {
    albumTitle: 'Original Soundtrack',
    artistName: 'OpenClient Orchestra',
    tracks: [
      { id: 'track-1', title: 'Main Overture', durationLabel: '3:42' },
      { id: 'track-2', title: 'Night Skyline', durationLabel: '4:15' },
    ],
    lyrics: [
      { timeSec: 0, text: '[Instrumental Intro]' },
      { timeSec: 12, text: 'Across the horizon of stars' },
    ],
    chapters: [
      { id: 'ch-1', title: 'Chapter 1: Departure', startSec: 0 },
      { id: 'ch-2', title: 'Chapter 2: Arrival', startSec: 420 },
    ],
  };
  viewHost.appendChild(hub);
}

export function renderBooksView({ viewHost }: ViewRendererContext): void {
  const picker = document.createElement('div');
  picker.className = 'bmsse-comic-picker';

  const reader = document.createElement('sbc-book-reader') as SbcBookReader;
  let activeId = OPEN_COMICS_AND_MANGA_LIBRARY[0]?.id ?? '';

  function selectVolume(id: string): void {
    activeId = id;
    const vol = OPEN_COMICS_AND_MANGA_LIBRARY.find((v) => v.id === activeId) ?? OPEN_COMICS_AND_MANGA_LIBRARY[0];

    picker.innerHTML = OPEN_COMICS_AND_MANGA_LIBRARY.map(
      (v) => `<button type="button" class="bmsse-comic-pill${v.id === vol?.id ? ' active' : ''}" data-comic="${v.id}" data-focusable="true">${v.kind} · ${v.title.split('—')[0]?.trim()} (${v.pages.length}p)</button>`,
    ).join('');

    if (vol) {
      reader.bookState = {
        title: vol.title,
        format: vol.format,
        readingDirection: vol.readingDirection,
        pages: vol.pages,
        currentPage: 0,
      };
    }
  }

  picker.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('button[data-comic]');
    if (btn?.dataset['comic']) selectVolume(btn.dataset['comic']);
  });

  selectVolume(activeId);
  viewHost.appendChild(picker);
  viewHost.appendChild(reader);
}

export function renderPhotosView({ viewHost }: ViewRendererContext): void {
  const viewer = document.createElement('sbc-photo-viewer') as SbcPhotoViewer;
  viewer.photos = [
    {
      id: 'photo-1',
      title: 'Sintel — Key Frame Still',
      url: resolveCatalogArtworkUrl('feature-001', '') || './artwork/sintel.jpg',
      resolution: '3840x2160',
    },
    {
      id: 'photo-2',
      title: 'Tears of Steel — Production Frame',
      url: resolveCatalogArtworkUrl('scifi-001', '') || './artwork/scifi.jpg',
      resolution: '3840x2160',
    },
  ];
  viewHost.appendChild(viewer);
}

export function renderServersView({ app, viewHost }: ViewRendererContext): void {
  const switcher = document.createElement('sbc-server-switcher') as SbcServerSwitcher;
  const saved = app.serverRegistry.listServers();

  switcher.servers = saved.length > 0
    ? saved.map((s) => ({
        id: s.id,
        name: s.name,
        url: s.url,
        flavor: s.flavor === 'ott' ? 'ott' : 'jellyfin',
        version: s.version,
      }))
    : [
        {
          id: app.backend.id,
          name: app.backend.label || 'Primary Jellyfin Server',
          url: 'http://localhost:8096',
          flavor: app.backend.flavor === 'ott' ? 'ott' : 'jellyfin',
        },
      ];
  switcher.activeServerId = app.serverRegistry.getActiveServer()?.id || app.backend.id;
  viewHost.appendChild(switcher);
}

export function renderWizardView({ viewHost }: ViewRendererContext): void {
  viewHost.appendChild(document.createElement('sbc-setup-wizard') as SbcSetupWizard);
}

export function renderMetadataView({ route, state, viewHost }: ViewRendererContext): void {
  const catalog = selectCatalogState(state);
  const selected = selectSelectedItem(state) || catalog.hero;
  const editor = document.createElement('sbc-metadata-editor') as SbcMetadataEditor;
  editor.item = {
    id: String(route.params['id'] || selected?.['id'] || 'item-1'),
    title: String(selected?.['title'] || 'Untitled Media'),
    overview: String(selected?.['synopsis'] || ''),
    rating: String(selected?.['rating'] || 'NR'),
  };
  viewHost.appendChild(editor);
}

export function renderServerAdminConsoleView({ state, viewHost }: ViewRendererContext): void {
  const consoleEl = document.createElement('sbc-server-admin-console') as SbcServerAdminConsole;
  const info = state.adminInfo || {};
  consoleEl.adminState = {
    serverName: String(info['ServerName'] ?? info['provider'] ?? 'OpenClient Media Server'),
    version: String(info['Version'] ?? '10.10.2'),
    hwAcceleration: 'videotoolbox',
    scheduledTasks: [{ id: 'scan-lib', name: 'Scan Media Library', state: 'Idle' }],
  };
  viewHost.appendChild(consoleEl);
}
