import { describe, expect, it } from 'vitest';
import { PickupMirror } from '../../../src/modules/render3d/pickupMirror.js';
import THREE from '../../../src/modules/render3d/three.js';

const token = (age, lifetime = 18, kind = 'pulse') => ({
  kind,
  x: 10,
  y: 20,
  radius: 12,
  age,
  lifetime,
  color: '#44ccff',
});

const shown = (mirror) =>
  Object.values(mirror.kinds).reduce((n, view) => n + view.body.mesh.count, 0);

describe('PickupMirror', () => {
  it('shows one token per pickup, instanced per kind, and hides the rest', () => {
    const mirror = new PickupMirror(THREE, new THREE.Scene());
    mirror.update([token(1), token(2, 18, 'magnet')]);
    expect(shown(mirror)).toBe(2);
    expect(mirror.kinds.magnet.body.mesh.visible).toBe(true);
    mirror.update([token(1)]);
    expect(shown(mirror)).toBe(1);
    expect(mirror.kinds.magnet.body.mesh.visible).toBe(false);
  });

  // the old pool of 8 hid a ninth pickup on screen
  it('draws every pickup on screen, far past its starting size', () => {
    const mirror = new PickupMirror(THREE, new THREE.Scene());
    const tokens = Array.from({ length: 40 }, (_, i) => token(i * 0.1));
    mirror.update(tokens);
    expect(mirror.kinds.pulse.body.mesh.count).toBe(40);
    expect(mirror.kinds.pulse.light.mesh.count).toBe(40);
  });

  it('blinks the light only in the last seconds', () => {
    const mirror = new PickupMirror(THREE, new THREE.Scene());
    const light = () => mirror.kinds.pulse.light.mesh.instanceColor.array[2];
    mirror.update([token(5.12)]);
    const lit = light();
    mirror.update([token(15.25)]);
    expect(light()).toBeLessThan(lit * 0.2);
    mirror.update([token(15.13)]);
    expect(light()).toBeGreaterThan(lit * 0.5);
  });
});
