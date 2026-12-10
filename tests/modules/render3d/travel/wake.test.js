import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  WAKE_LENGTH,
  buildWake,
  setWakeLight,
} from '../../../../src/modules/render3d/travel/wake.js';
import { lightWake } from '../../../../src/modules/render3d/travel/wakeRig.js';
import {
  bakeWakeCargoSteps,
  bakeWakeHullSteps,
} from '../../../../src/modules/render3d/travel/wakeSurface.js';
import THREE from '../../../../src/modules/render3d/three.js';

describe('the Wake', () => {
  const wake = buildWake(THREE);
  const mesh = (name) => wake.group.children.find((c) => c.name === name);

  it('is about WAKE_LENGTH long, its plating and containers painted', () => {
    const box = new THREE.Box3().setFromObject(wake.group);
    expect(box.max.x - box.min.x).toBeCloseTo(WAKE_LENGTH, -2.5);
    ['hull', 'cargo'].forEach((name) => {
      const { geometry, material } = mesh(name);
      const count = geometry.getAttribute('position').count;
      expect(count, name).toBeGreaterThan(0);
      // Every painted vertex carries its paint and its place on the maps.
      expect(geometry.getAttribute('uv').count, name).toBe(count);
      expect(geometry.getAttribute('color').count, name).toBe(count);
      expect(material.map.image.data.length, name).toBeGreaterThan(0);
    });
  });

  it('keeps each kind of light apart, for the scene to dim or kill', () => {
    const { windows, lamps, floods, beacons, engines } = wake.lights;
    expect(engines).toHaveLength(3);
    [windows, lamps, floods, beacons, ...engines].forEach((light) => {
      expect(wake.group.children).toContain(light);
      expect(
        light.children[0].geometry.getAttribute('position').count
      ).toBeGreaterThan(0);
    });
    setWakeLight(engines[2], 0);
    expect(engines[2].children[0].material.color.r).toBe(0);
    expect(engines[0].children[0].material.color.r).toBe(1);
  });

  it('takes a light rig that rides with it, the sun on the asked flank', () => {
    const { sun, rim, fill } = lightWake(THREE, wake, 1);
    [sun, rim, fill].forEach((light) =>
      expect(wake.group.children).toContain(light)
    );
    expect(sun.castShadow).toBe(true);
    // Drawn once: the ship is static under a sun that rides with it.
    expect(sun.shadow.autoUpdate).toBe(false);
    expect(sun.shadow.needsUpdate).toBe(true);
    // Starboard is +z.
    expect(sun.position.z).toBeGreaterThan(0);
    expect(rim.position.z).toBeLessThan(0);
  });

  it('marks the hangar, the bridge and the engines for the scene', () => {
    const { hangar, bridge, engines } = wake.anchors;
    expect(hangar.position.y).toBeLessThan(0);
    expect(bridge.position.y).toBeGreaterThan(0);
    // The engines look aft, three abreast.
    expect(engines.map((e) => Math.sign(e.position.z))).toEqual([-1, 0, 1]);
    engines.forEach((e) =>
      expect(e.position.x).toBeLessThan(hangar.position.x)
    );
  });

  it('bakes its plating and containers in slices, the same maps for the same seed (the loading screen), byte for byte as before the places shared the bake and the containers were sliced', () => {
    const bake = (steps = bakeWakeHullSteps(THREE, 7, 128)) => {
      let slices = 0;
      let step = steps.next();
      while (!step.done) {
        slices += 1;
        step = steps.next();
      }
      return { slices, maps: step.value };
    };
    const first = bake();
    const again = bake();
    // the Wake's own plating, byte for byte as before the places' sets
    // shared its bake (their look is another argument, 30/11)
    const hash = createHash('sha256');
    ['map', 'normalMap', 'finishMap'].forEach((name) =>
      hash.update(first.maps[name].image.data)
    );
    expect(hash.digest('hex')).toBe(
      'f2dfdf118850536efedc286fc9512468370417a0ee61e1312ae660d18d6092fc'
    );
    const cargo = bake(bakeWakeCargoSteps(THREE, 7, 128));
    const crates = createHash('sha256');
    ['map', 'normalMap', 'finishMap'].forEach((name) =>
      crates.update(cargo.maps[name].image.data)
    );
    expect(crates.digest('hex')).toBe(
      'ede837c0b24620fe1d6ad3017167e1b6a29e152a6be20b4c8a55a86a13d117c2'
    );
    expect(first.slices).toBeGreaterThan(10);
    expect(cargo.slices).toBeGreaterThan(10);
    ['map', 'normalMap', 'finishMap'].forEach((name) => {
      const { data } = first.maps[name].image;
      expect(new Set(data).size, name).toBeGreaterThan(1);
      expect(again.maps[name].image.data, name).toEqual(data);
    });
  });
});
