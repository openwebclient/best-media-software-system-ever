import {
  createAccountAndPrivacyActions,
  type AccountAndPrivacyDeps,
} from './accountAndPrivacyActions.ts';
import {
  createPlaybackAndCatalogActions,
  type PlaybackAndCatalogDeps,
} from './playbackAndCatalogActions.ts';
import {
  createUserAndAdminActions,
  type UserAndAdminDeps,
} from './userAndAdminActions.ts';

export type MediaActionsControllerDeps = PlaybackAndCatalogDeps &
  UserAndAdminDeps &
  AccountAndPrivacyDeps;

export function createMediaActionsController(deps: MediaActionsControllerDeps) {
  if (!deps?.backend || !deps?.deviceContext || !deps?.store || !deps?.router) {
    throw new TypeError(
      'createMediaActionsController: backend, deviceContext, store, and router are required',
    );
  }

  return Object.freeze({
    ...createPlaybackAndCatalogActions(deps),
    ...createUserAndAdminActions(deps),
    ...createAccountAndPrivacyActions(deps),
  });
}
