import { describe, expect, it } from 'vitest';
import { splitStrafe } from '../../../src/modules/player/movementInput.js';

// The strafe's input (every ship strafes; the RCS System pushes harder).
const IDLE = { up: false, down: false, left: false, right: false };

describe('the strafe input', () => {
  it('Z and C strafe in both flights, the steering left as it is', () => {
    for (const modern of [false, true]) {
      const input = { ...IDLE, up: true, strafeLeft: true };
      expect(splitStrafe(input, modern)).toEqual({ strafe: -1, steer: input });
      expect(splitStrafe({ ...IDLE, strafeRight: true }, modern).strafe).toBe(
        1
      );
    }
  });

  it('on a pad the left stick never strafes on its own, in either flight; LB and RB both held cancel', () => {
    const pad = { ...IDLE, pad: true, moveX: 1, moveY: 0 };
    for (const modern of [false, true]) {
      expect(splitStrafe(pad, modern)).toEqual({ strafe: 0, steer: pad });
      const both = { ...pad, strafeLeft: true, strafeRight: true };
      expect(splitStrafe(both, modern).strafe).toBe(0);
    }
  });

  it('held (Space, touch STRAFE): left and right strafe instead of turning; modern lets go of the steering', () => {
    const dpad = { ...IDLE, up: true, right: true, strafeHold: true };
    expect(splitStrafe(dpad, false)).toMatchObject({
      strafe: 1,
      steer: { up: true, right: false },
    });
    const stick = { ...IDLE, pad: true, moveX: 1, moveY: -0.4 };
    expect(splitStrafe({ ...stick, strafeHold: true }, true)).toMatchObject({
      strafe: 1,
      steer: { up: false, moveX: 0, moveY: 0 },
    });
  });
});
