import { field } from '../../../core/field.js';

/** Drops the part of its velocity that would take it further off the field. */
export function holdOnField(enemy, margin) {
  if (
    (enemy.x < margin && enemy.vx < 0) ||
    (enemy.x > field.width - margin && enemy.vx > 0)
  ) {
    enemy.vx = 0;
  }
  if (
    (enemy.y < margin && enemy.vy < 0) ||
    (enemy.y > field.height - margin && enemy.vy > 0)
  ) {
    enemy.vy = 0;
  }
}
