import { WEAPONS } from '../../src/data/weapons.js';
import CombatSystem from '../../src/modules/CombatSystem.js';
import { TURRET_BARREL_LENGTH } from '../../src/data/constants/physics.js';
import { createEventBusMock } from './mocks.js';

// The CombatSystem rig the weapon tests share: a mock ship, a list of
// enemies and the combat system over them.
export const DAMAGE = 10;
const NOSE = 16;
// The mock turret turns on PIVOT, at heading 0; with `toward` (multi-lock),
// the barrel tip of the turret layer aimed there.
export const PIVOT = { x: 100 + NOSE - TURRET_BARREL_LENGTH, y: 300 };
export function muzzleToward(toward) {
  const angle = toward ? Math.atan2(toward.y - PIVOT.y, toward.x - PIVOT.x) : 0;
  return {
    x: PIVOT.x + Math.cos(angle) * TURRET_BARREL_LENGTH,
    y: PIVOT.y + Math.sin(angle) * TURRET_BARREL_LENGTH,
  };
}

export function makeEnemy(id, x, y, extra = {}) {
  return {
    id,
    x,
    y,
    vx: 0,
    vy: 0,
    radius: 10,
    health: 100,
    type: 'drone',
    ...extra,
  };
}

export function makeEnemies(list, orbsPerKill = 0) {
  return {
    list,
    forEachActiveEnemy(callback) {
      list.forEach(callback);
    },
    applyDamage(enemy, damage) {
      enemy.health = Math.max(0, enemy.health - damage);
      const killed = enemy.health <= 0;
      if (killed) {
        enemy.destroyed = true;
        if (this.rewardManager) {
          this.rewardManager.stats.totalOrbsDropped += orbsPerKill;
        }
      }
      return { killed, remainingHealth: enemy.health };
    },
  };
}

export function makeCombat(enemyList = [], options = {}) {
  const eventBus = createEventBusMock();
  const player = {
    isDead: false,
    getPosition: () => ({ x: 100, y: 300 }),
    getVelocity: () => ({ x: 0, y: 0 }),
    getShieldRadius: () => 16,
    getTurretAngle: () => 0,
    getMuzzlePoint: muzzleToward,
    getStats: () => ({ multishot: 1, damage: DAMAGE }),
  };
  const enemies = options.enemies || makeEnemies(enemyList);
  const physics = { forEachBulletCollision: () => {} };
  const combat = new CombatSystem({ eventBus, player, enemies, physics });
  return { combat, eventBus, enemies };
}

export const lance = (overrides = {}) => ({
  kind: 'lance',
  projectile: WEAPONS.lance.projectile,
  x: 0,
  y: 0,
  vx: 1,
  vy: 0,
  damage: DAMAGE,
  hit: false,
  ...overrides,
});
