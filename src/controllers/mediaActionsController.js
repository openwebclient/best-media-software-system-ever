import { createAccountAndPrivacyActions } from './accountAndPrivacyActions.js';
import { createPlaybackAndCatalogActions } from './playbackAndCatalogActions.js';
import { createUserAndAdminActions } from './userAndAdminActions.js';

export function createMediaActionsController(deps) {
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
