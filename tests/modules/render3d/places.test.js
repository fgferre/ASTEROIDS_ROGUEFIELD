import { afterEach, describe, expect, it } from 'vitest';
import { setField } from '../../../src/core/field.js';
import { biomeForLayer } from '../../../src/data/biomes.js';
import { SECTORS, sectorById } from '../../../src/data/sectors.js';
import { FieldBackdrop } from '../../../src/modules/render3d/fieldBackdrop.js';
import { buildCrystalChoir } from '../../../src/modules/render3d/places/crystalChoir.js';
import { buildTheCrucible } from '../../../src/modules/render3d/places/theCrucible.js';
import { PLACE_SETS } from '../../../src/modules/render3d/places/index.js';
import { createPlaceKit } from '../../../src/modules/render3d/places/kit.js';
import {
  crystal,
  hatch,
  ringBand,
  rock,
} from '../../../src/modules/render3d/places/pieces.js';
import { buildWake } from '../../../src/modules/render3d/travel/wake.js';
import { lightWake } from '../../../src/modules/render3d/travel/wakeRig.js';
import { ShaderLib } from 'three';
import THREE from '../../../src/modules/render3d/three.js';

// A BiomeController look standing in one place.
const lookAt = (place) => ({
  from: place,
  to: place,
  mix: 1,
  structures: 1,
  debris: 0,
  sky0: new THREE.Color(),
  hazeColor: new THREE.Color(),
  hazeDensity: 0,
});

describe('place backdrop sets', () => {
  afterEach(() => setField());

  it("has a set for every sector's backdrop, placed on the journeys' Ring with its marks", () => {
    SECTORS.forEach(({ id, look }) => {
      const set = PLACE_SETS[look?.backdrop];
      const name = `sector '${id}' (backdrop '${look?.backdrop}')`;
      expect(set, `${name} has no set in places/index.js`).toBeTruthy();
      expect(set.angle, `${name}: angle`).toBeTypeOf('number');
      expect(set.offRing, `${name}: offRing`).toHaveLength(2);
      ['near', 'sign'].forEach((mark) =>
        expect(set.marks?.[mark]?.layer, `${name}: marks.${mark}`).toBeTypeOf(
          'number'
        )
      );
    });
  });

  it('shows the place instead of the Ring and its arcs, and nothing in the Descent', () => {
    const backdrop = new FieldBackdrop(THREE, new THREE.Scene());
    const wake = sectorById('debris-wake');
    const { built } = backdrop.places;
    backdrop.places.need('debris-wake');

    backdrop.setLook(lookAt(biomeForLayer(wake.layers[0], wake)));
    expect(built.get('debris-wake').object.visible).toBe(true);
    expect(backdrop.ring.object.visible).toBe(false);
    expect(backdrop.structures.group.visible).toBe(false);

    backdrop.setArrival(0);
    expect(built.get('debris-wake').object.visible).toBe(false);
    expect(backdrop.ring.object.visible).toBe(true);

    backdrop.setArrival(1);
    backdrop.setLook(lookAt(biomeForLayer(wake.layers[0])));
    built.forEach((set) => expect(set.object.visible).toBe(false));
    expect(backdrop.ring.object.visible).toBe(true);
    expect(backdrop.structures.group.visible).toBe(true);
  });

  it("builds the Crystal Choir's finer shards only when the quality preset asks, never on low", () => {
    const backdrop = new FieldBackdrop(THREE, new THREE.Scene());
    const choir = backdrop.places.need('crystal-choir');
    const meshes = () => {
      let n = 0;
      choir.object.traverse((o) => (n += o.isMesh ? 1 : 0));
      return n;
    };
    const plain = meshes();

    backdrop.places.setDetail(false);
    expect(meshes()).toBe(plain);
    backdrop.places.setDetail(true);
    expect(meshes()).toBe(plain + 1);
    choir.fine.forEach((part) => expect(part.visible).toBe(true));
    backdrop.places.setDetail(false);
    expect(meshes()).toBe(plain + 1);
    choir.fine.forEach((part) => expect(part.visible).toBe(false));
  });

  it("fits the Ring's modules out on their decks, moved with them, the set's own stream left in its order", () => {
    const band = (dress) => {
      const kit = createPlaceKit(THREE, new THREE.Color(), { seed: 3 });
      const parts = kit.parts();
      const tone = kit.tone('#2a3038');
      ringBand(kit, parts, null, {
        radius: 1000,
        count: 40,
        width: 100,
        thick: 20,
        gap: [1, 1.4],
        tones: [tone],
        dress:
          dress &&
          ((own, [along, thick, wide]) =>
            hatch(kit, own, [0, thick / 2, 0], [along * 0.3, wide * 0.2], {
              color: tone,
              lid: tone,
            })),
      });
      return { parts, next: kit.random() };
    };
    const plain = band(false);
    const dressed = band(true);
    expect(dressed.next).toBe(plain.next);
    const decks = plain.parts.filter((_, i) => i % 2 === 0);
    // each module's deck, then its keel, then its hatch's three parts
    const at = new THREE.Vector3();
    decks.forEach((deck, k) => {
      const lid = dressed.parts[k * 5 + 3];
      expect(dressed.parts[k * 5].matrix.equals(deck.matrix)).toBe(true);
      at.setFromMatrixPosition(lid.matrix);
      at.applyMatrix4(deck.matrix.clone().invert());
      expect(at.x).toBeCloseTo(0, 3);
      expect(at.y).toBeGreaterThan(0.5);
    });
  });

  it('merges a held mesh in slices, into the same geometry as at once', () => {
    const fill = (kit) => {
      const parts = kit.parts();
      for (let i = 0; i < 400; i += 1) {
        kit.box(
          parts,
          new THREE.Color(1, 0.5, 0.25),
          [i, 0, i % 7],
          1 + i / 400
        );
      }
      return parts;
    };
    const atOnce = createPlaceKit(THREE, new THREE.Color(), {});
    const whole = atOnce.mesh(fill(atOnce));
    const held = createPlaceKit(THREE, new THREE.Color(), {});
    held.defer();
    const mesh = held.mesh(fill(held));
    const plain = held.plain();
    let steps = 0;
    while (!plain.next().done) steps += 1;
    // a step per part placed, then the merge's own: its 14,400 vertices no
    // longer in one step
    expect(steps).toBeGreaterThan(400 + 2);
    Object.entries(whole.geometry.attributes).forEach(([name, attribute]) =>
      expect(mesh.geometry.getAttribute(name).array, name).toEqual(
        attribute.array
      )
    );
  });

  it('colours a crystal from its foot to its point with no gaps', () => {
    const colors = crystal(THREE, 300, 27, 6, 0.08).getAttribute('color').array;
    expect(colors.every(Number.isFinite)).toBe(true);
  });

  it("makes a scenery rock from the game's own rock shape: one geometry per seed, the same every time, a few big facets", () => {
    const kit = createPlaceKit(THREE, new THREE.Color(), {});
    const parts = kit.parts();
    const tone = kit.tone('#302b2f');
    rock(kit, parts, tone, [0, 0, 0], 10, [0, 1, 0], { shape: 3 });
    rock(kit, parts, tone, [50, 0, 0], 20, [1, 0, 0], { shape: 3 });
    rock(kit, parts, tone, [0, 0, 50], 10, null, { shape: 5 });
    rock(kit, parts, tone, [0, 0, 90], 4, null, { shape: 3, detail: 0 });
    const [a, b, c, chip] = parts.map((part) => part.geometry);
    expect(b).toBe(a);
    expect(c).not.toBe(a);
    expect(chip).not.toBe(a);
    const corners = (g) => Array.from(g.getAttribute('position').array);
    expect(corners(c)).not.toEqual(corners(a));
    // another set asking for the same seed gets the same shape
    const other = createPlaceKit(THREE, new THREE.Color(), { seed: 9 });
    expect(
      rock(other, [], tone, [0, 0, 0], 1, null, { shape: 3 }).geometry
    ).toBe(a);
    const triangles = (g) => (g.index ?? g.getAttribute('position')).count / 3;
    expect(triangles(a)).toBeLessThanOrEqual(80);
    expect(triangles(chip)).toBeLessThanOrEqual(20);
    // it fills the unit ball the icosahedron it replaces did
    a.computeBoundingSphere();
    expect(a.boundingSphere.radius).toBeCloseTo(1, 2);
  });

  it("lays only small scree on the Crystal Choir's floor, whatever the set's seed", () => {
    [15, 3, 41, 77].forEach((seed) => {
      const kit = createPlaceKit(THREE, new THREE.Color(), { seed });
      const lists = [];
      const parts = kit.parts;
      kit.parts = () => {
        const list = parts();
        lists.push(list);
        return list;
      };
      buildCrystalChoir(THREE, kit);
      const size = new THREE.Vector3();
      const at = new THREE.Vector3();
      lists[0].forEach(({ matrix }) => {
        at.setFromMatrixPosition(matrix);
        size.setFromMatrixScale(matrix);
        // the floor's top is at -1150; the floor itself is the one part
        // reaching under it
        if (at.y > -1150 && at.y < -1100)
          expect(Math.max(size.x, size.y, size.z)).toBeLessThanOrEqual(48);
      });
    });
  });

  it('dims a set under the field as it is, not under a fixed 800×600', () => {
    const kit = createPlaceKit(THREE, new THREE.Color(), { under: 0.6 });
    buildCrystalChoir(THREE, kit);
    const shader = {
      uniforms: {},
      vertexShader: ShaderLib.standard.vertexShader,
      fragmentShader: ShaderLib.standard.fragmentShader,
    };
    kit.materials.get('matte').onBeforeCompile(shader);
    expect(shader.vertexShader).toContain('uFieldHalf');
    expect([...shader.uniforms.uFieldHalf.value]).toEqual([400, 300]);
    setField({ width: 1600, height: 1200 });
    expect([...shader.uniforms.uFieldHalf.value]).toEqual([800, 600]);
  });

  it("draws the Crystal Choir's crystals polished, lit from inside, their sheen capped", () => {
    const kit = createPlaceKit(THREE, new THREE.Color(), { under: 0.7 });
    buildCrystalChoir(THREE, kit);
    const gem = kit.materials.get('gem');
    expect(gem.roughness).toBeLessThan(kit.materials.get('matte').roughness);
    const shader = {
      uniforms: {},
      vertexShader: ShaderLib.standard.vertexShader,
      fragmentShader: ShaderLib.standard.fragmentShader,
    };
    gem.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain('totalEmissiveRadiance += vColor');
    expect(shader.fragmentShader).toContain(
      'min(reflectedLight.directSpecular'
    );
  });

  it("fades the Quarantine Grid's planet with its set and turns its ground under a fixed sun", () => {
    const backdrop = new FieldBackdrop(THREE, new THREE.Scene());
    const grid = backdrop.places.need('quarantine-grid');
    const ground = backdrop.places.built
      .get('quarantine-grid')
      .materials.find((m) => m.uniforms?.uMap);
    expect(ground).toBeTruthy();

    backdrop.places.setLook({
      from: 'x',
      to: { backdrop: 'quarantine-grid' },
      mix: 0.4,
    });
    expect(ground.opacity).toBeCloseTo(0.4);
    const sun = ground.uniforms.uSun.value.clone();
    grid.update(10, 0);
    const spin = ground.uniforms.uSpin.value;
    grid.update(30, 0);
    expect(ground.uniforms.uSpin.value).toBeGreaterThan(spin);
    expect(ground.uniforms.uSun.value.equals(sun)).toBe(true);
  });

  it("dims the Crucible's star once a full wake falls back, and plates its arcs past it", () => {
    const kit = createPlaceKit(THREE, new THREE.Color(), {});
    const set = buildTheCrucible(THREE, kit);
    const star = kit.materials.get('crucible-star').uniforms;
    const plating = kit.materials.get('crucible-plating');

    set.update(1, 0.5);
    expect(star.uLevel.value).toBe(1);
    set.update(1.05, 1.25);
    expect(plating.color.r).toBeGreaterThan(0.5);
    set.update(1.1, 1);
    set.update(1.15, 0);
    expect(star.uLevel.value).toBeLessThan(0.5);
  });

  it("builds the last image's twin on the opening's Wake: its geometry and maps shared, its own darker paint, no light, the opening's untouched", () => {
    const kit = createPlaceKit(THREE, new THREE.Color(), {});
    const set = buildTheCrucible(THREE, kit);
    const wake = buildWake(THREE);
    lightWake(THREE, wake, -1); // the opening's rig, in the Wake's group
    const painted = wake.group.children.filter((part) => part.isMesh);
    const before = painted.map((part) => part.material.envMapIntensity);

    const slip = set.slip(wake);
    expect(set.slip(wake)).toBe(slip);
    const twin = [];
    slip.frame.traverse((part) => part.isMesh && twin.push(part));
    painted.forEach((part, i) => {
      const copy = twin.find((mesh) => mesh.geometry === part.geometry);
      expect(copy, part.name).toBeDefined();
      expect(copy.material).not.toBe(part.material);
      expect(copy.material.map).toBe(part.material.map);
      expect(copy.material.onBeforeCompile).toBe(part.material.onBeforeCompile);
      expect(copy.material.customProgramCacheKey()).toBe(
        part.material.customProgramCacheKey()
      );
      expect(copy.material.envMapIntensity).toBeLessThan(before[i]);
      expect(part.material.envMapIntensity).toBe(before[i]);
    });
    // none of the opening's lights, lamps or rig came along
    const lights = [wake.lights.windows, wake.lights.lamps, wake.lights.floods]
      .concat(wake.lights.beacons, wake.lights.engines)
      .flatMap((light) => light.children.map((mesh) => mesh.geometry));
    twin.forEach((mesh) => expect(lights).not.toContain(mesh.geometry));
    let lit = 0;
    slip.object.traverse((part) => (lit += part.isLight ? 1 : 0));
    expect(lit).toBe(0);
    expect(painted.every((part) => part.parent === wake.group)).toBe(true);
    expect(slip.pane.geometry.getAttribute('position').count).toBeGreaterThan(
      0
    );
  });

  it("sinks the Crucible's arcs and the cradle into the star's dusk while the last image shows, the field's haze otherwise", () => {
    const haze = new THREE.Color(0.01, 0.02, 0.05);
    const kit = createPlaceKit(THREE, haze, { hazeDepth: 4000 });
    const set = buildTheCrucible(THREE, kit);
    const slip = set.slip(buildWake(THREE));
    const compiled = ['matte', 'crucible-cradle'].map((name) => {
      const shader = {
        uniforms: {},
        vertexShader: ShaderLib.standard.vertexShader,
        fragmentShader: ShaderLib.standard.fragmentShader,
      };
      kit.materials.get(name).onBeforeCompile(shader);
      return shader.uniforms;
    });
    compiled.forEach(({ uHaze, uHazeDepth }) => {
      expect(uHaze.value).toBe(haze);
      expect(uHazeDepth.value).toBe(4000);
    });
    slip.object.visible = true;
    compiled.forEach(({ uHaze, uHazeDepth }) => {
      expect(uHaze.value).not.toBe(haze);
      expect(uHaze.value.r).toBeGreaterThan(uHaze.value.b);
      expect(uHazeDepth.value).toBeGreaterThan(4000);
    });
  });

  it("puts a kit's materials in the haze hazeWhile gives while its moment lasts, the field's live haze otherwise, on the same programs", () => {
    const haze = new THREE.Color(0.01, 0.02, 0.05);
    const kit = createPlaceKit(THREE, haze, { hazeDepth: 1000 });
    const kinds = { matte: ShaderLib.standard, glow: ShaderLib.basic };
    Object.keys(kinds).forEach((kind) => {
      const parts = kit.parts();
      kit.box(parts, kit.tone('#808080'), [0, 0, 0], 10);
      kit.mesh(parts, kind);
    });
    const compile = () =>
      Object.entries(kinds).map(([kind, lib]) => {
        const material = kit.materials.get(kind);
        const shader = {
          uniforms: {},
          vertexShader: lib.vertexShader,
          fragmentShader: lib.fragmentShader,
        };
        material.onBeforeCompile(shader);
        return { ...shader, key: material.customProgramCacheKey() };
      });
    const plain = compile();
    const dusk = new THREE.Color(0.03, 0.014, 0.006);
    let on = false;
    kit.hazeWhile(() => on, { color: dusk, depthScale: 4 });
    const shaders = compile();

    shaders.forEach((shader, i) => {
      expect(shader.vertexShader).toBe(plain[i].vertexShader);
      expect(shader.fragmentShader).toBe(plain[i].fragmentShader);
      expect(shader.key).toBe(plain[i].key);
    });
    const read = () =>
      shaders.map(({ uniforms }) => [
        uniforms.uHaze.value,
        uniforms.uHazeDepth.value,
      ]);
    haze.setRGB(0.2, 0.1, 0);
    read().forEach(([color, depth]) => {
      expect(color).toBe(haze);
      expect(color.r).toBe(0.2);
      expect(depth).toBe(1000);
    });
    on = true;
    read().forEach(([color, depth]) => {
      expect(color).toBe(dusk);
      expect(depth).toBe(4000);
    });
    on = false;
    read().forEach(([color, depth]) => {
      expect(color).toBe(haze);
      expect(depth).toBe(1000);
    });
  });
});
