// Sentinel views (the bosses that end a sector), one per kind: a body of
// chamfered slabs and drums merged into one mesh (mergeStatic) under the
// panelled hull material, its moving pieces as their own meshes on pivots,
// and what lights up. The Wardens' views are in wardens.js. What the views
// share (hull material, modelling helpers, tones, core heat) is in
// sentinels/kit.js; each Sentinel has its own file, sentinels/<id>.js, named
// like its content file (src/content/bosses/<id>.js), whose default export
// builds its view: the file is found by that name, in SENTINEL_KINDS order.
// Its view kind is `boss-<id>` (enemyMirror.kindOf).

import { SENTINEL_KINDS } from '../../../data/enemies/boss.js';
import { createSentinelKit } from './sentinels/kit.js';

const files = import.meta.glob('./sentinels/*.js', { eager: true });

/** View kinds the Sentinels draw: `boss-<kind>`. */
export const SENTINEL_VIEW_KINDS = Object.keys(SENTINEL_KINDS).map(
  (kind) => `boss-${kind}`
);

/**
 * Sentinel views.
 * @param {object} kit - the mirror's toolkit (enemyMirror.js createKit).
 * @param {object} recipeViews - the recipe looks (recipes.js), which build
 *   each Sentinel's lights.
 */
export function createSentinelViews(kit, recipeViews) {
  const sentinelKit = createSentinelKit(kit, recipeViews);
  const VIEWS = Object.fromEntries(
    Object.keys(SENTINEL_KINDS).map((kind) => {
      const file = files[`./sentinels/${kind}.js`];
      if (!file) {
        throw new Error(
          `[sentinels] boss '${kind}' has no view: add src/modules/render3d/enemies/sentinels/${kind}.js`
        );
      }
      const view = file.default(sentinelKit);
      return [view.kind, view];
    })
  );

  return {
    has: (kind) => Boolean(VIEWS[kind]),
    create: (kind) => VIEWS[kind].create(kind),
    update: (view, boss, time) => VIEWS[view.kind].update(view, boss, time),
  };
}
