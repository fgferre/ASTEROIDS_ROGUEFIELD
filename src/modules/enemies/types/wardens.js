import { BOSS_KINDS, bossFactoryKey } from '../../../data/enemies/boss.js';

// Boss class per `bossKind` (src/data/enemies/boss.js BOSS_KINDS: the Wardens,
// the Sentinels and Sovereign) and the factory key EnemySystem registers it
// under. A boss's class is the default export of bosses/<id>.js, named like
// its content file (src/content/bosses/<id>.js): the file registers it, in
// BOSS_KINDS order. Every one keeps type 'boss'.
const files = import.meta.glob('./bosses/*.js', { eager: true });

export const WARDEN_CLASSES = Object.freeze(
  Object.fromEntries(
    Object.keys(BOSS_KINDS).map((kind) => {
      const file = files[`./bosses/${kind}.js`];
      if (!file) {
        throw new Error(
          `[wardens] boss '${kind}' has no class: add src/modules/enemies/types/bosses/${kind}.js`
        );
      }
      return [kind, file.default];
    })
  )
);

/** A boss kind's factory key (bossFactoryKey); an unknown kind is Prime's. */
export function wardenFactoryKey(kind) {
  return WARDEN_CLASSES[kind] ? bossFactoryKey(kind) : 'boss';
}
