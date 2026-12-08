// src/modules/enemies/boss/habits.js
//
// What a boss has learned of the ship's habits during the fight (Felipe,
// 8/12/2026, the bosses page: "Aprende no meio da luta"), one watcher for
// every boss: how long the ship has kept far from it. Read from positions
// only (a ship can be placed, not flown), so it is the same at any frame
// rate and in a replay. BossEnemy feeds it each frame and hands it to the
// boss on its target as `habits`; a boss answers a habit through an attack
// it already has (Null's rings, Foundry Mother's arms).

// Past this distance from the boss's centre the ship keeps far: with a boss
// at mid-field of today's 800×600 field only the four corners lie beyond it
// (the farthest point is 500 px), past where a pilot stands off a boss
// (~300 px). Numbers: proposta 8/12 — the owner's play decides.
export const FAR_DISTANCE = 380;
// How long the ship keeps far before the boss answers (s). Proposta 8/12.
export const FAR_HABIT = 5;

/**
 * One frame of watching: `position` is the ship now (null while it cannot be
 * found: nothing is learned and nothing forgotten). Returns the boss's
 * habits: `farFor` (s) and `far`, true once it has lasted long enough to
 * answer.
 */
export function watchHabits(boss, position, deltaTime) {
  const habits = (boss.habits ||= { farFor: 0, far: false });
  if (!position) return habits;
  const distance = Math.hypot(position.x - boss.x, position.y - boss.y);
  habits.farFor = distance > FAR_DISTANCE ? habits.farFor + deltaTime : 0;
  habits.far = habits.farFor >= FAR_HABIT;
  return habits;
}

/** Forgets every habit (the boss back in its pool). */
export function forgetHabits(boss) {
  boss.habits = { farFor: 0, far: false };
}
