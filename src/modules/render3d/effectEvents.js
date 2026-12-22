// Renderer3D's answers to the field's bursts, kills, hits, burnt-out shots,
// pickups and muzzle flashes: listeners registered on the renderer itself
// (its registerEventListener), split from Renderer3D.js by subject.

import { PALETTE } from '../../data/constants/palette.js';
import { rgbOf } from './batches.js';
import { BLAST_LOOK } from './blasts.js';
import { SPARK_KIND } from './hitSparks.js';
import { DECAL_KIND } from './scorchDecals.js';
import { shotColor } from './weaponMirror.js';
import { strikeOf } from './enemies/rocks.js';
import { isBossEnemy } from '../physics/bossTuning.js';

// proposta 20/12: a Herald dies bigger than a machine and smaller than a
// Warden: its pieces (enemyMirror.js breakOf), a fireball (BLAST_LOOK.herald)
// and a violet flash of HERALD_FLASH (a Warden's is 4, dissolve.js).
export const HERALD_FLASH = 2.6;
const HERALD_MARK_IN = 0.6;

// Where a shot entered a rock (21/11, 35: "o incandescente tem que ser
// aonde o tiro efetivamente tocou a pedra"), from its centre: back along the
// shot's flight from where it was caught, inside the rock, to its edge;
// straight out from the centre for a hit with no flight.
export function shotContact(enemy, position, vx, vy) {
  const radius = enemy.radius || 12;
  const px = position.x - enemy.x;
  const py = position.y - enemy.y;
  const speed = Math.hypot(vx, vy);
  if (speed > 1e-3) {
    const ux = vx / speed;
    const uy = vy / speed;
    const along = px * ux + py * uy;
    const room = along * along - (px * px + py * py - radius * radius);
    if (room >= 0) {
      const back = along + Math.sqrt(room);
      return { x: px - ux * back, y: py - uy * back };
    }
  }
  const out = Math.hypot(px, py) || 1;
  return { x: (px / out) * radius, y: (py / out) * radius };
}

/** Registers the effect listeners on the renderer `r`. */
export function registerEffectEvents(r) {
  // A burst (flak, a missile) explodes: a fireball rolling into soot, hot
  // streaks all round and incandescent fragments.
  r.registerEventListener('flak-burst', (data) => {
    const { position, angle, radius, look, fizzled } = data || {};
    if (!position) return;
    // a missile spent on nothing at the end of its range pops small
    const missile = look === 'seeker' && !fizzled;
    const kind = look === 'seeker' ? (missile ? 'seeker' : 'spent') : 'flak';
    burst(r, position, radius || 30, kind, angle || 0, missile);
  });
  // a Grapeshot bolt glances off what it struck: a spray of hot metal
  r.registerEventListener('flak-glanced', (data) => {
    const { position: p, normal: n, direction: d } = data || {};
    if (!p) return;
    r.hitSparks.emit(p.x, p.y, n.x, n.y, d.x, d.y, true, SPARK_KIND.metal);
  });
  // Thermite's slag spat out of the hole, the Storm Warhead's bolt striking
  r.registerEventListener('missile-sparks', (data) => {
    const { x, y, nx, ny, heavy, kind } = data || {};
    r.hitSparks.emit(x, y, nx, ny, 0, 0, heavy, SPARK_KIND[kind]);
  });
  // a Caster's shell lands in fire, smoke and pieces of its casing
  r.registerEventListener('caster-shell-landed', (data) => {
    if (data?.position) burst(r, data.position, data.radius, 'shell', 0);
  });
  // a split asteroid lives on as its fragments: only real deaths burn;
  // a machine that dies flashes at its own core
  r.registerEventListener('enemy-destroyed', (data) => {
    const enemy = data?.enemy;
    if (!enemy) return;
    if (!data.fragments?.length) r.three?.enemies.markDead(enemy);
    else if (enemy.type === 'asteroid')
      r.three?.enemies.splitRock(enemy, data.fragments);
    if (enemy.type === 'herald') heraldDeath(r, enemy);
    if (enemy.type !== 'asteroid' && !isBossEnemy(enemy)) {
      r.killPops.emit(enemy.x, enemy.y, enemy.radius || 12);
      // an Elite's gold blades fly off with its pieces
      const { x, y } = enemy;
      if (enemy.elite)
        r.hitSparks.emit(x, y, 1, 0, 0, 0, true, SPARK_KIND.gold);
    }
  });
  r.registerEventListener('bullet-hit', (data) => {
    const { position, enemy, bullet } = data || {};
    if (!position || data.blocked) return;
    const rock = enemy?.type === 'asteroid';
    // what a rock is made of: stone, metal (iron) or glass (crystal)
    const strike = rock ? strikeOf(enemy) : 'metal';
    const vx = bullet?.vx || 0;
    const vy = bullet?.vy || 0;
    // on a rock everything starts where the shot touched it
    const at = rock ? shotContact(enemy, position, vx, vy) : null;
    const nx = at ? at.x : enemy ? position.x - enemy.x : 0;
    const ny = at ? at.y : enemy ? position.y - enemy.y : 0;
    const x = at ? enemy.x + at.x : position.x;
    const y = at ? enemy.y + at.y : position.y;
    r.hitSparks.emit(
      x,
      y,
      nx,
      ny,
      vx,
      vy,
      Boolean(data.killed),
      SPARK_KIND[strike]
    );
    // the hit lights what it struck in the shot's own colour
    const combat = r.cachedCombat;
    const color =
      r.three && bullet && combat ? shotColor(combat, bullet) : null;
    const rgb = color ? rgbOf(r.three.THREE, color) : null;
    // (Reduce Flashing dims it as it dims the screen's flashes)
    if (rgb && enemy) {
      r.three.flashes.hit(x, y, rgb, data.damage * (r.flashScale ?? 1));
    }
    // what survives the hit keeps its heat where it was struck: a rock a
    // patch of lava, a machine (a Herald too) a white-hot spot, and the
    // machine jolts, a Herald less (EnemyMirror.jolt); a machine it kills
    // breaks with the shot's push
    if (!enemy || !bullet || isBossEnemy(enemy)) return;
    const view = r.three?.enemies.views.get(enemy.id || enemy);
    if (!view) return;
    if (data.killed) {
      if (!rock) r.three.enemies.killedBy(view, bullet.vx, bullet.vy);
      return;
    }
    if (rock) {
      if (DECAL_KIND[strike] !== undefined) {
        r.three.decals.hit(view, nx, ny, DECAL_KIND[strike], { x, y }, rgb);
      }
      r.three.enemies.rockViews.struck(view, nx, ny);
      if (!r.reducedMotion) {
        r.three.enemies.rockViews.kick(view, nx, ny, vx, vy, data.damage);
      }
    } else {
      // a Herald is too big for a mark from above to land where the shot
      // touched: it is aimed from the camera at its struck side, inside its
      // circle (HERALD_MARK_IN of the way to its centre: its hull is no disc)
      const contact = view.kind.startsWith('herald')
        ? {
            x: x + (enemy.x - x) * HERALD_MARK_IN,
            y: y + (enemy.y - y) * HERALD_MARK_IN,
          }
        : null;
      r.three.decals.hit(view, nx, ny, DECAL_KIND.metal, contact, rgb);
      if (!r.reducedMotion) {
        r.three.enemies.jolt(view, bullet.vx, bullet.vy, data.damage);
      }
    }
  });
  // an enemy shot that burns out in the air frays into wisps of its light
  r.registerEventListener('enemy-bullet-expired', (data) => {
    const { position, velocity, color, radius } = data || {};
    if (!position || !velocity || !r.three) return;
    const { THREE, threatRgb } = r.three;
    r.shotWisps.emit(
      position.x,
      position.y,
      velocity.x,
      velocity.y,
      radius || 4,
      color ? rgbOf(THREE, color) : threatRgb
    );
  });
  // a pickup taken breaks into bits that fly into the ship, then the hull
  // answers (pickupFx.js)
  r.registerEventListener('pickup-collected', ({ kind, x, y } = {}) => {
    r.pickupFx.emit(kind, x, y);
  });
  r.registerEventListener('health-heart-collected', (data) => {
    r.pickupFx.emit('heart', data.position.x, data.position.y);
  });
  r.registerEventListener('bullet-created', (data) => {
    const { from, bullet } = data || {};
    if (!from || !bullet) return;
    const speed = Math.hypot(bullet.vx || 0, bullet.vy || 0);
    if (speed <= 0) return;
    r.muzzles.emit(from.x, from.y, bullet.vx / speed, bullet.vy / speed);
    r.three?.player.recoilToward(r.cachedPlayer, bullet.vx, bullet.vy, from);
  });
}

// A Herald's death: a fireball its size with hot streaks all round, and a
// violet flash on what stands near (Reduce Flashing dims it).
function heraldDeath(r, enemy) {
  const t = r.three;
  if (!t) return;
  burst(r, enemy, enemy.radius || 30, 'herald', 0, true);
  const [red, green, blue] = rgbOf(t.THREE, PALETTE.boss);
  const flash = HERALD_FLASH * (r.flashScale ?? 1);
  t.flashes.light(enemy.x, enemy.y, red, green, blue, flash);
}

// A burst in fire and smoke (blasts.js, BLAST_LOOK[look]) with its hot
// streaks and fragments thrown round `angle`; `heavy`: a missile's share.
function burst(r, position, radius, look, angle, heavy = false) {
  const { x, y } = position;
  r.three?.blasts.emit(x, y, radius, BLAST_LOOK[look]);
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  r.hitSparks.emit(x, y, dx, dy, dx, dy, heavy, SPARK_KIND.blast);
}
