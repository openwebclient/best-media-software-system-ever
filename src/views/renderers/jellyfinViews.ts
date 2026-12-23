import {
  OPEN_COMICS_AND_MANGA_LIBRARY, type SbcBookReader, type SbcMetadataEditor, type SbcMusicHub,
  type SbcPhotoViewer, type SbcServerAdminConsole, type SbcServerSwitcher, type SbcSetupWizard,
} from 'shared-browser-client-components';
import { selectCatalogState, selectSelectedItem } from '../../selectors/index.ts';
import { mountEl, renderPanelHeader, resolveCatalogArtworkUrl, type ViewRendererContext } from './rendererPrimitives.ts';

/** Renders the photo gallery viewer populated with real studio key-frame stills. */
export function renderPhotosView({ viewHost }: ViewRendererContext): void {
  mountEl<SbcPhotoViewer>(viewHost, 'sbc-photo-viewer', (v) => {
    v.photos = [
      { id: 'photo-1', title: 'Sintel — Key Frame Still', url: resolveCatalogArtworkUrl('feature-001', '') || '', resolution: '3840x2160' },
      { id: 'photo-2', title: 'Tears of Steel — Production Frame', url: resolveCatalogArtworkUrl('scifi-001', '') || '', resolution: '3840x2160' },
    ];
  });
}

/** View renderers for Jellyfin music, comics/books, photos, server switching, metadata, and admin console. */
export const JELLYFIN_VIEW_RENDERERS: Readonly<Record<string, (ctx: ViewRendererContext) => void>> = {
  music: ({ viewHost }) => {
    mountEl<SbcMusicHub>(viewHost, 'sbc-music-hub', (h) => {
      h.musicState = {
        albumTitle: 'Original Soundtrack', artistName: 'OpenClient Orchestra',
        tracks: [{ id: 'track-1', title: 'Main Overture', durationLabel: '3:42' }, { id: 'track-2', title: 'Night Skyline', durationLabel: '4:15' }],
        lyrics: [{ timeSec: 0, text: '[Instrumental Intro]' }, { timeSec: 12, text: 'Across the horizon of stars' }],
        chapters: [{ id: 'ch-1', title: 'Chapter 1: Departure', startSec: 0 }, { id: 'ch-2', title: 'Chapter 2: Arrival', startSec: 420 }],
      };
    });
  },
  books: ({ viewHost }) => {
    renderPanelHeader(viewHost, 'Open-Source Comics &amp; Manga Reader', 'Switch between Right-to-Left (RTL) Shonen &amp; Boxing Manga and Left-to-Right (LTR) Golden Age Action Comics.');
    const picker = mountEl(viewHost, 'div', (d) => { d.className = 'bmsse-comic-picker'; });
    const reader = mountEl<SbcBookReader>(viewHost, 'sbc-book-reader');

    const pick = (id: string): void => {
      const vol = OPEN_COMICS_AND_MANGA_LIBRARY.find((v) => v.id === id) ?? OPEN_COMICS_AND_MANGA_LIBRARY[0];
      picker.innerHTML = OPEN_COMICS_AND_MANGA_LIBRARY.map(
        (v) => `<button type="button" class="bmsse-comic-pill${v.id === vol?.id ? ' active' : ''}" data-comic="${v.id}" data-focusable="true">${v.kind} · ${v.title.split('—')[0]?.trim()} (${v.pages.length}p)</button>`,
      ).join('');
      if (vol) reader.bookState = { title: vol.title, format: vol.format, readingDirection: vol.readingDirection, pages: vol.pages, currentPage: 0 };
    };

    picker.addEventListener('click', (e) => {
      const c = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('button[data-comic]')?.dataset['comic'];
      if (c) pick(c);
    });
    pick(OPEN_COMICS_AND_MANGA_LIBRARY[0]?.id ?? '');
  },
  photos: renderPhotosView,
  servers: ({ app, viewHost }) => {
    const saved = app.serverRegistry.listServers();
    const fl = (f?: string): 'ott' | 'jellyfin' => (f === 'ott' ? 'ott' : 'jellyfin');
    mountEl<SbcServerSwitcher>(viewHost, 'sbc-server-switcher', (el) => {
      el.servers = saved.length > 0
        ? saved.map((s) => ({ id: s.id, name: s.name, url: s.url, flavor: fl(s.flavor), version: s.version }))
        : [{ id: app.backend.id, name: app.backend.label || 'Primary Jellyfin Server', url: 'http://localhost:8096', flavor: fl(app.backend.flavor) }];
      el.activeServerId = app.serverRegistry.getActiveServer()?.id || app.backend.id;
    });
  },
  wizard: ({ viewHost }) => { mountEl<SbcSetupWizard>(viewHost, 'sbc-setup-wizard'); },
  metadata: ({ route, state, viewHost }) => {
    const s = selectSelectedItem(state) || selectCatalogState(state).hero;
    mountEl<SbcMetadataEditor>(viewHost, 'sbc-metadata-editor', (el) => {
      el.item = { id: String(route.params['id'] || s?.['id'] || 'item-1'), title: String(s?.['title'] || 'Untitled Media'), overview: String(s?.['synopsis'] || ''), rating: String(s?.['rating'] || 'NR') };
    });
  },
  admin: ({ state, viewHost }) => {
    const i = state.adminInfo || {};
    mountEl<SbcServerAdminConsole>(viewHost, 'sbc-server-admin-console', (el) => {
      el.adminState = { serverName: String(i['ServerName'] ?? i['provider'] ?? 'OpenClient Media Server'), version: String(i['Version'] ?? '10.10.2'), hwAcceleration: 'videotoolbox', scheduledTasks: [{ id: 'scan-lib', name: 'Scan Media Library', state: 'Idle' }] };
    });
  },
};
