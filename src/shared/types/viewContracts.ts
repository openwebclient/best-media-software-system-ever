import type { RouteState } from '@build-once-spa/client-router';
import type { DeviceContext } from '@openwebclient/platform/types';
import type { ContainerDisplayMatrixController } from '@openwebclient/ui-chrome/layout';
import type { SbcVideoPlayer } from '@openwebclient/ui-player/SbcVideoPlayer';
import type { ComposerState } from './appState.ts';
import type { ComposerApp } from './services.ts';

/** Supported deterministic display layout modes, nav chrome, density, and override provenance unions. */
export type DisplayLayoutMode = 'tv-10ft' | 'tv-compact' | 'mobile-compact' | 'tablet-split' | 'desktop-standard' | 'desktop-wide';
export type DisplayNavChrome = 'collapsed-rail' | 'bottom-bar' | 'top-bar-drawer' | 'top-bar';
export type DisplayDensity = 'compact' | 'comfortable' | 'spacious';
export type DisplayHeroDensity = 'compact' | 'standard';
export type DisplayOverrideSource = 'api' | 'query' | 'none';

/** Immutable row in `DISPLAY_LAYOUT_MATRIX`. */
export interface DisplayMatrixRow {
  readonly mode: DisplayLayoutMode;
  readonly navChrome: DisplayNavChrome;
  readonly sideNavLayout: 'rail' | 'drawer' | 'top-bar' | 'bottom-bar';
  readonly gridColumns: number;
  readonly density: DisplayDensity;
  readonly minHitTargetPx: number;
}

/** Observed container CSS dimensions and minimal device capability input. */
export interface ContainerDimensions { readonly width: number; readonly height: number; }
export type DisplayDeviceInput = Partial<Pick<DeviceContext, 'clientClass' | 'inputModalities'>> & {
  readonly formFactor?: string;
  readonly inputMode?: string;
};

/** Toggleable strict-binding flag and explicit mode, device/dimension simulation, or 0..1 scale override inputs. */
export interface DisplayResolveOptions {
  readonly strictBinding?: boolean;
  readonly overrideMode?: DisplayLayoutMode | null;
  readonly overrideScale?: number | null;
  readonly overrideDevice?: DisplayDeviceInput | null;
  readonly overrideDimensions?: ContainerDimensions | null;
  readonly overrideSource?: DisplayOverrideSource;
}

/** Resolved display layout contract stamped onto DOM attributes and emitted on resize. */
export interface ResolvedDisplayLayout extends DisplayMatrixRow {
  readonly heroDensity: DisplayHeroDensity;
  readonly width: number;
  readonly height: number;
  readonly strictBinding: boolean;
  readonly isOverridden: boolean;
  readonly overrideSource: DisplayOverrideSource;
  readonly overrideScale: number | null;
}

/** Binding options for `bindContainerDisplayMatrix` including URL query override and window injection. */
export interface DisplayMatrixOptions extends DisplayResolveOptions {
  readonly search?: string;
  readonly windowRef?: (Pick<Window, 'addEventListener' | 'removeEventListener'> & {
    readonly innerWidth?: number;
    readonly innerHeight?: number;
  }) | null;
}

/** Live controller for toggling strict binding, explicit mode/device/0..1 overrides, sweeps, and zero-leak cleanup. */
export interface DisplayMatrixController {
  readonly rawController: ContainerDisplayMatrixController;
  getCurrent(): ResolvedDisplayLayout;
  setStrictBinding(enabled: boolean): ResolvedDisplayLayout;
  setOverrideMode(mode: DisplayLayoutMode | null): ResolvedDisplayLayout;
  setOverrideScale(scale01: number | null): ResolvedDisplayLayout;
  setSimulation(sim: { readonly device?: DisplayDeviceInput | null; readonly width?: number; readonly height?: number } | null): ResolvedDisplayLayout;
  runScaleSweep(stops?: readonly number[]): ResolvedDisplayLayout[];
  refresh(): ResolvedDisplayLayout;
  cleanup(): void;
}

/** Shell mounting options for runtime backend/target switching and keyboard listener attachment. */
export interface MountMediaViewsOptions {
  onSwitchBackend?: ((nextMode: string) => void) | null;
  onSwitchTarget?: ((nextTargetId: string) => void) | null;
  onConnectJellyfin?: (() => void | Promise<void>) | null;
  onDisconnectJellyfin?: (() => void | Promise<void>) | null;
  windowRef?: Pick<Window, 'addEventListener' | 'removeEventListener'> | null;
}

/** Mutable handle preserving the mounted `<sbc-video-player>` instance and active stream URL across re-renders. */
export interface PlayerMountContext {
  el: SbcVideoPlayer | null;
  loadedStreamUrl: string | null;
}

/** Route, reactive state, host container, and persistent player context passed to `renderActiveView`. */
export interface RenderActiveViewArgs {
  app: ComposerApp;
  view: string;
  route: RouteState;
  state: ComposerState;
  viewHost: HTMLElement;
  playerContext: PlayerMountContext;
}
