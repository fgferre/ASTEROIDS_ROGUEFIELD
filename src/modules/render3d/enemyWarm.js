// An enemy view kind made ready before its first spawn, as a job of the
// preparer (prepare.js; the warm-up's queue, warmUp.js): views of the kind
// in every look a run gives it (each rock variant, machines plain and
// Elite), compiled as drawn and as burning (their dissolve twins, on the
// broken copies a death draws), uploaded, then pooled hidden for the first
// spawns. Made while the menu shows, so no fight compiles one.

import { IS_DEV } from '../../core/env.js';
import { VARIANT_LOOKS } from './enemies/rocks.js';
import { INSTANCED_KINDS } from './instancedMachines.js';

// The looks a run gives `kind`: a rock's variants, a machine plain and
// Elite, a boss or a Herald as it is.
function looksOf(kind) {
  if (kind === 'asteroid') return Object.keys(VARIANT_LOOKS);
  if (kind.startsWith('boss') || kind.startsWith('herald')) return [false];
  return [false, true];
}

// Every drawable in `scene`.
function drawablesIn(scene) {
  const found = new Set();
  scene.traverse((object) => object.material && found.add(object));
  return found;
}

// The views of `mirror`'s `kind` (EnemyMirror), one a slice, hidden as they
// come: a frame may draw between slices. What they draw: their own meshes
// and every drawable the build added to the scene besides (a view's parts
// that stand apart from it: an Elite's affixes, a Warden's telegraphs, an
// instanced kind's instances, a rock variant's).
function* buildKind(mirror, kind) {
  const before = drawablesIn(mirror.scene);
  const views = [];
  for (const [i, look] of looksOf(kind).entries()) {
    const view = mirror.acquire(kind);
    view.seed = i;
    mirror.bind(view, { variant: look });
    if (look === true) mirror.affixViews.showAll(view);
    // hidden as a release leaves a view (EnemyMirror.release): until the
    // job is ready no frame may draw, and link, what it has not compiled
    view.object.visible = false;
    if (view.telegraph) view.telegraph.group.visible = false;
    if (view.affix) view.affix.group.visible = false;
    views.push(view);
    yield;
  }
  const instanced = INSTANCED_KINDS.has(kind);
  // an instanced kind's views share what they draw (before the plate
  // below makes one differ, as a fight may)
  if (instanced && IS_DEV) mirror.instances.assertShared(views);
  // the Bulwark's plate as broken: dark, a material only a fight shows
  views.forEach((view, i) => {
    if (view.plateMesh && i > 0)
      view.plateMesh.material = mirror.kit.darkMaterial;
  });
  // an instanced kind's parts in every look (the Elite's ring, the broken
  // plate), so their programs too
  if (instanced) views.forEach((view) => mirror.instances.prepare(view));
  // as burning: each mesh's twin on what a death draws it with, on a
  // stand-in beside it (the view itself stays as it is; a rock breaks
  // instead: rockBreak.js)
  const standIns = [];
  views
    .filter((view) => view.kind !== 'asteroid')
    .forEach((view) => {
      view.object.visible = true;
      const meshes = [];
      view.object.traverse((node) => node.isMesh && meshes.push(node));
      const burnt = mirror.dissolve.burnt(
        view,
        view.radius || 12,
        mirror.breakOf(view)
      );
      view.object.visible = false;
      burnt.forEach(([geometry, material], i) => {
        const standIn = new mirror.THREE.Mesh(geometry, material);
        standIn.receiveShadow = meshes[i].receiveShadow;
        standIn.castShadow = meshes[i].castShadow;
        meshes[i].add(standIn);
        standIns.push(standIn);
      });
    });
  const drawn = new Set(standIns);
  views.forEach((view) =>
    view.object.traverse((object) => object.material && drawn.add(object))
  );
  drawablesIn(mirror.scene).forEach((object) => {
    if (!before.has(object)) drawn.add(object);
  });
  return { views, drawn: [...drawn], standIns };
}

/**
 * The preparer's job (prepare.js) for `kind`'s views in `mirror`; once
 * ready they wait in its pool.
 */
export function kindJob(mirror, kind) {
  return {
    id: `enemy:${kind}`,
    maps: true,
    build: () => buildKind(mirror, kind),
    objects: ({ drawn }) => drawn,
    onReady: ({ views, standIns }) => {
      standIns.forEach((standIn) => standIn.removeFromParent());
      views.forEach((view) => mirror.pool(view));
    },
  };
}
