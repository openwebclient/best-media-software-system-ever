import type {
  SbcBookReader,
  SbcMetadataEditor,
  SbcMusicHub,
  SbcPhotoViewer,
  SbcServerAdminConsole,
  SbcServerSwitcher,
  SbcSetupWizard,
} from 'shared-browser-client-components';
import { selectCatalogState, selectSelectedItem } from '../../selectors/index.ts';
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
  const reader = document.createElement('sbc-book-reader') as SbcBookReader;
  reader.bookState = {
    title: 'OpenClient Reader Sample',
    format: 'epub',
    pages: [
      { index: 0, chapterTitle: 'Chapter 1', text: 'Welcome to the built-in EPUB, PDF, and CBZ reader.' },
      { index: 1, chapterTitle: 'Chapter 2', text: 'Reading progress is emitted cleanly via sbc-reader-progress.' },
    ],
  };
  viewHost.appendChild(reader);
}

export function renderPhotosView({ viewHost }: ViewRendererContext): void {
  const viewer = document.createElement('sbc-photo-viewer') as SbcPhotoViewer;
  viewer.photos = [
    { id: 'photo-1', title: 'Studio Still 01', url: 'https://assets.example.com/still-01.jpg', resolution: '3840x2160' },
    { id: 'photo-2', title: 'Studio Still 02', url: 'https://assets.example.com/still-02.jpg', resolution: '3840x2160' },
  ];
  viewHost.appendChild(viewer);
}

export function renderServersView({ app, viewHost }: ViewRendererContext): void {
  const switcher = document.createElement('sbc-server-switcher') as SbcServerSwitcher;
  switcher.servers = [
    { id: app.backend.id, name: app.backend.label || 'Primary Server', url: 'http://localhost:8096', flavor: app.backend.flavor === 'ott' ? 'ott' : 'jellyfin' },
  ];
  switcher.activeServerId = app.backend.id;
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
