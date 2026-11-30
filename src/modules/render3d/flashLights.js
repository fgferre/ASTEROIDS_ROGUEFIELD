// Explosions light their surroundings: a fixed pool of point lights, all
// created up front (Three recompiles every lit material when the light count
// changes), idle at intensity 0. Each new shockwave lights one, which decays
// fast; the oldest is reused when the pool is full. One pool for the world
// the menu's opening and a run share (sceneSetup.js setupWorldSteps): the
// opening's bursts light it too (lightAt).

import { sceneX, sceneZ } from './batches.js';
import { POINT_DECAY, pointStrength } from './three.js';

// proposta 17/10: pool size, height over the plane, reach and decay.
const POOL_SIZE = 6;
const LIGHT_HEIGHT = 30;
const LIGHT_DISTANCE = 340;
const PEAK = 3.2;
// Waves this big (logical radius) light at full PEAK; smaller ones less.
const FULL_RADIUS = 120;
const DECAY_TIME = 0.16;
// proposta 21/11 (38): a shot's hit lights what it struck in the shot's own
// colour, low and short-reaching (HIT_HEIGHT, HIT_REACH), HIT_PEAK for one
// Lance shot (HIT_DAMAGE) up to twice that; one new hit light a frame, on
// the dimmest of the pool so a bright explosion keeps its light.
const HIT_HEIGHT = 10;
const HIT_REACH = 120;
const HIT_PEAK = 1.4;
const HIT_DAMAGE = 25;

export class FlashLights {
  constructor(THREE, scene) {
    this.seen = new WeakSet();
    this.lights = [];
    this.next = 0;
    this.hitReady = true;
    for (let i = 0; i < POOL_SIZE; i += 1) {
      const light = new THREE.PointLight(
        0xffffff,
        0,
        LIGHT_DISTANCE,
        POINT_DECAY
      );
      scene.add(light);
      this.lights.push(light);
    }
  }

  /**
   * Lights a flash for each wave not seen before; `rgb` its color. Returns
   * true the first time a wave is seen.
   */
  observe(wave, rgb) {
    if (this.seen.has(wave)) return false;
    this.seen.add(wave);
    this.light(
      wave.x,
      wave.y,
      rgb[0],
      rgb[1],
      rgb[2],
      PEAK * Math.min(1, Math.max(0.25, (wave.maxRadius || 0) / FULL_RADIUS))
    );
    return true;
  }

  /** Lights the next pooled light at (x, y) logical. */
  light(x, y, r, g, b, intensity) {
    const light = this.take();
    light.color.setRGB(r, g, b);
    light.position.set(sceneX(x), LIGHT_HEIGHT, sceneZ(y));
    light.distance = LIGHT_DISTANCE;
    light.intensity = pointStrength(light, intensity);
  }

  /**
   * Lights the next pooled light at world `position` in `color`, reaching
   * `distance` units at `intensity` (the menu's opening, whose bursts are
   * not on the field).
   */
  lightAt(position, color, distance, intensity) {
    const light = this.take();
    light.color.copy(color);
    light.position.copy(position);
    light.distance = distance;
    light.intensity = pointStrength(light, intensity);
  }

  take() {
    const light = this.lights[this.next];
    this.next = (this.next + 1) % this.lights.length;
    return light;
  }

  /** All out at once: a stage leaves the world (Renderer3D.enterStage). */
  clear() {
    for (let i = 0; i < this.lights.length; i += 1) {
      this.lights[i].intensity = 0;
    }
  }

  /** A shot of `rgb` and `damage` hit something at (x, y) logical. */
  hit(x, y, rgb, damage) {
    if (!this.hitReady) return;
    this.hitReady = false;
    // the dimmest by its r128 strength (the pool's lights reach differently)
    const strength = (one) => one.intensity / pointStrength(one, 1);
    let light = this.lights[0];
    for (const other of this.lights) {
      if (strength(other) < strength(light)) light = other;
    }
    light.color.setRGB(rgb[0], rgb[1], rgb[2]);
    light.position.set(sceneX(x), HIT_HEIGHT, sceneZ(y));
    light.distance = HIT_REACH;
    light.intensity = pointStrength(
      light,
      HIT_PEAK * Math.min(2, (damage || 0) / HIT_DAMAGE)
    );
  }

  update(dt) {
    this.hitReady = true;
    const k = Math.exp(-dt / DECAY_TIME);
    for (let i = 0; i < this.lights.length; i += 1) {
      const light = this.lights[i];
      const out = light.intensity <= pointStrength(light, 0.02);
      light.intensity = out ? 0 : light.intensity * k;
    }
  }
}

// proposta 21/11 (38): a rock whose veins glow (gold, volatile, parasite,
// crystal) lights the field round it in its veins' colour, as its light
// pulses: VEIN_COUNT lights, created up front like the flashes, on the
// veined rocks that glow most, at VEIN_PEAK × their glow, reaching
// VEIN_REACH × their radius from VEIN_RISE × it above their centre.
const VEIN_COUNT = 3;
const VEIN_PEAK = 6;
const VEIN_REACH = 4;
const VEIN_RISE = 1.2;

export class VeinLights {
  constructor(THREE, scene) {
    this.enabled = true;
    this.lights = [];
    for (let i = 0; i < VEIN_COUNT; i += 1) {
      const light = new THREE.PointLight(0xffffff, 0, 1, POINT_DECAY);
      scene.add(light);
      this.lights.push(light);
    }
    this.picked = [];
    // made once, so a frame allocates no callback
    this.consider = (view) => this.pick(view);
  }

  /**
   * Puts the lights on the veined rocks of `views` (id → view) that glow
   * most at their peak (their look's veinGlow × radius, so a pulse does not
   * move a light from rock to rock).
   */
  update(views) {
    this.picked.length = 0;
    if (this.enabled) views.forEach(this.consider);
    for (let i = 0; i < this.lights.length; i += 1) {
      const light = this.lights[i];
      const view = this.picked[i];
      if (!view) {
        light.intensity = 0;
        continue;
      }
      const { position } = view.object;
      light.color.copy(view.rock.vein);
      light.position.set(position.x, view.radius * VEIN_RISE, position.z);
      light.distance = view.radius * VEIN_REACH;
      light.intensity = pointStrength(light, VEIN_PEAK * view.rock.glow[0]);
    }
  }

  // update, one view: kept in `picked` (brightest first, equal ranks in
  // arrival order) when it outranks the dimmest, inserted in place.
  pick(view) {
    if (!view.look?.vein || view.look.veinLight === false) return;
    if (view.hidden || !view.object.visible) return;
    const picked = this.picked;
    const rank = veinRank(view);
    if (picked.length === VEIN_COUNT) {
      if (rank <= veinRank(picked[VEIN_COUNT - 1])) return;
      picked.pop();
    }
    let i = picked.length;
    picked.push(view);
    for (; i > 0 && veinRank(picked[i - 1]) < rank; i -= 1) {
      picked[i] = picked[i - 1];
    }
    picked[i] = view;
  }
}

function veinRank(view) {
  return view.look.veinGlow * view.radius;
}
