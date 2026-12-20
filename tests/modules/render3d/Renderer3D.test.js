import { describe, expect, it, vi } from 'vitest';
import { createCameraScene } from '../../../src/core/camera.js';
import { projectToScreen } from '../../../src/core/cameraShot.js';
import { EventBus } from '../../../src/core/EventBus.js';
import { QUALITY_PRESETS } from '../../../src/core/qualityPresets.js';
import RandomService from '../../../src/core/RandomService.js';
import { applyCanvasResolution } from '../../../src/core/viewport.js';
import EffectsSystem from '../../../src/modules/EffectsSystem.js';
import Renderer3D from '../../../src/modules/render3d/Renderer3D.js';
import { setBloomMips } from '../../../src/modules/render3d/renderSetup.js';
import { FOV } from '../../../src/modules/render3d/sceneSetup.js';
import { CAMERA_FAR } from '../../../src/modules/render3d/spaceField.js';
import THREE from '../../../src/modules/render3d/three.js';

describe('Renderer3D camera clamp', () => {
  it('keeps the dollied-out follow point inside the field', () => {
    const renderer = new Renderer3D();
    renderer.camera.snapTo(20, 20);
    // distances at the play lens (20°): the shot shows past the flat view
    const near = { ...renderer.clampToField(1400, 4 / 3) };
    const far = renderer.clampToField(1800, 4 / 3);
    expect(near.x).toBeGreaterThan(20);
    expect(near.y).toBeGreaterThan(20);
    // further out shows more, so the follow point sits further from the edge
    expect(far.x).toBeGreaterThan(near.x);
    expect(far.y).toBeGreaterThan(near.y);
  });
});

describe('Renderer3D dash and brake camera', () => {
  const zoomAfter = (event, reducedMotion = false) => {
    const eventBus = new EventBus();
    const renderer = new Renderer3D({ eventBus });
    renderer.reducedMotion = reducedMotion;
    eventBus.emit(event, { position: { x: 400, y: 300 } });
    renderer.camera.update(400, 300, 0.08);
    return renderer.camera.zoom;
  };

  it('the dash pulls the shot out, the brake leans in, neither with reduced motion', () => {
    const base = zoomAfter('nothing');
    expect(zoomAfter('player-dashed')).toBeLessThan(base);
    expect(zoomAfter('player-braked')).toBeGreaterThan(base);
    expect(zoomAfter('player-dashed', true)).toBe(base);
    expect(zoomAfter('player-braked', true)).toBe(base);
  });
});

describe('Renderer3D camera director', () => {
  const ship = { ...createCameraScene(), hasShip: true, x: 300, y: 300 };
  const stateAfter = (renderer) => {
    renderer.camera.update(300, 300, 1 / 60, ship);
    return renderer.camera.moment;
  };

  it('opens wide on the Warden’s arrival, with bars only without reduced motion, never on the classic or static camera', () => {
    const warden = { x: 500, y: 250, radius: 60 };
    const renderer = new Renderer3D();
    renderer.camera.setMode('static');
    expect(renderer.playArrival(warden)).toBe(false);
    renderer.camera.setMode('classic');
    expect(renderer.playArrival(warden)).toBe(false);
    renderer.camera.setMode('dynamic');
    renderer.applyAccessibilityPreferences({ reducedMotion: true });
    // No bars, but the wide view still cuts in.
    expect(renderer.playArrival(warden)).toBe(false);
    expect(stateAfter(renderer)).toBe('wide');
    renderer.applyAccessibilityPreferences({ reducedMotion: false });
    expect(renderer.playArrival(warden)).toBe(true);
    renderer.onReset(); // a new run, the menu
    expect(stateAfter(renderer)).toBe('near');
  });

  it('opens wide when a wave starts and when a boss announces an attack', () => {
    for (const event of ['wave-started', 'boss-telegraph']) {
      const eventBus = new EventBus();
      const renderer = new Renderer3D({ eventBus });
      expect(stateAfter(renderer)).toBe('near');
      eventBus.emit(event, { wave: 1 });
      expect(stateAfter(renderer), event).toBe('wide');
    }
  });
});

describe('Renderer3D shockwave ring', () => {
  it('draws a shockwave as a 3D ring at its centre, growing toward its radius', () => {
    const eventBus = new EventBus();
    const effects = new EffectsSystem({
      eventBus,
      random: new RandomService('shockwave-ring'),
      audio: {},
      settings: { getCategoryValues: () => null },
    });
    effects.particleEffects.createShockwaveEffect({
      position: { x: 300, y: 200 },
      radius: 110,
      duration: 0.3,
      baseWidth: 6,
      color: 'rgba(0, 191, 255, 0.6)',
    });
    effects.update(0.1);

    class Color {
      r = 1;
      g = 1;
      b = 1;
      setStyle() {}
      set() {}
    }
    const uniform = () => ({ value: 0 });
    const ring = {
      visible: false,
      position: { set: vi.fn() },
      scale: { set: vi.fn() },
      material: {
        uniforms: {
          uRadius: uniform(),
          uWidth: uniform(),
          uExtent: uniform(),
          uColor: { value: { setRGB: vi.fn() } },
        },
      },
    };
    const renderer = Object.create(Renderer3D.prototype);
    renderer.three = {
      THREE: { Color },
      shockwaves: [ring],
      flashes: { observe: () => false },
      flashAlpha: 0,
    };
    renderer.mirrorEffects({ shockwaves: effects.shockwaves });

    expect(ring.visible).toBe(true);
    expect(ring.position.set).toHaveBeenCalledWith(-100, 1.5, -100);
    const radius = ring.material.uniforms.uRadius.value;
    expect(radius).toBeGreaterThan(0);
    expect(radius).toBeLessThan(110);
  });
});

describe('Renderer3D hull flash', () => {
  it('reddens only the edges for a hull loss; a pickup flash stays whole', () => {
    const eventBus = new EventBus();
    const effects = new EffectsSystem({
      eventBus,
      random: new RandomService('hull-flash'),
      audio: {},
      settings: { getCategoryValues: () => null },
    });
    const flash = { style: {} };
    const renderer = Object.create(Renderer3D.prototype);
    renderer.three = {
      shockwaves: [],
      flashes: { observe: () => false },
      flash,
      flashAlpha: 0,
      flashEdges: false,
    };

    eventBus.emit('player-took-damage', { damage: 12, max: 100 });
    renderer.mirrorEffects({ screenFlash: effects.screenFlash });
    expect(flash.style.background).toMatch(/^radial-gradient/);
    expect(Number(flash.style.opacity)).toBeGreaterThan(
      effects.screenFlash.intensity
    );

    effects.addScreenFlash('#ffffff', 0.3, 0.2);
    renderer.mirrorEffects({ screenFlash: effects.screenFlash });
    expect(flash.style.background).toBe('#ffffff');
    expect(Number(flash.style.opacity)).toBeCloseTo(0.2, 5);
  });
});

describe('Renderer3D flash under a held run', () => {
  it("keeps a head start's level-up flash off the opening, then shows it as the run goes on", () => {
    const eventBus = new EventBus();
    const effects = new EffectsSystem({
      eventBus,
      random: new RandomService('held-flash'),
      audio: {},
      settings: { getCategoryValues: () => null },
    });
    const flash = { style: {} };
    const renderer = Object.create(Renderer3D.prototype);
    renderer.three = {
      shockwaves: [],
      flashes: { observe: () => false },
      flash,
      flashAlpha: 0,
      flashEdges: false,
    };
    const mirror = () =>
      renderer.mirrorEffects({
        screenFlash: effects.screenFlash,
        flashHeld: effects.flashHeld,
      });

    // the launch: the story holds the run, the head start levels up under it
    eventBus.emit('cinematic-started', { kind: 'story', holdsRun: true });
    eventBus.emit('player-leveled-up', { newLevel: 2 });
    mirror();
    expect(Number(flash.style.opacity || 0)).toBe(0);
    eventBus.emit('cinematic-ended', { kind: 'story' });
    eventBus.emit('cinematic-started', { kind: 'travel', holdsRun: true });
    mirror();
    expect(Number(flash.style.opacity || 0)).toBe(0);
    eventBus.emit('cinematic-ended', { kind: 'travel' });
    // the run goes on: the flash shows and fades as in play
    mirror();
    expect(Number(flash.style.opacity)).toBeCloseTo(0.2, 5);

    // a cinematic that does not hold the run shows its flashes
    eventBus.emit('cinematic-started', { kind: 'arrival', holdsRun: false });
    mirror();
    expect(Number(flash.style.opacity)).toBeCloseTo(0.2, 5);
  });
});

describe('Renderer3D shadows', () => {
  it('builds a resized shadow map inside a seeded frame, into the frame target', () => {
    // three r128: shadowMap.render reads the per-frame light state, which
    // only exists while renderer.render() runs.
    let inFrame = false;
    let seeded = false;
    const shadowMap = {
      enabled: false,
      render: vi.fn(() => {
        if (!inFrame) throw new TypeError("reading 'state' of null");
      }),
    };
    const readBuffer = {};
    let target = null;
    const fake = {
      shadowMap,
      setRenderTarget: vi.fn((t) => (target = t)),
      render: vi.fn(() => {
        expect(seeded).toBe(true);
        // the composer's target: a screen draw compiles every material again
        expect(target).toBe(readBuffer);
        inFrame = true;
        shadowMap.render();
        inFrame = false;
      }),
    };
    const renderer = new Renderer3D();
    renderer.seeded = (fn) => {
      seeded = true;
      const out = fn();
      seeded = false;
      return out;
    };
    const mapSize = { x: 2048, set: vi.fn((x) => (mapSize.x = x)) };
    const key = { castShadow: false, shadow: { mapSize, map: null } };
    renderer.three = {
      renderer: fake,
      key,
      scene: {},
      camera: {},
      composer: { readBuffer },
    };

    expect(() => renderer.applyShadows(1024)).not.toThrow();
    expect(fake.render).toHaveBeenCalledTimes(1);
    expect(mapSize.x).toBe(1024);
    expect(key.castShadow).toBe(true);
    expect(target).toBe(null);

    // Post-Processing off still draws through the composer's target
    renderer.graphics.postProcessing = false;
    expect(() => renderer.applyShadows(512)).not.toThrow();
    expect(fake.render).toHaveBeenCalledTimes(2);
  });
});

describe('Renderer3D frame size', () => {
  // A 1280×720 window at device scale `dpr` with the preset `quality` and
  // Post-Processing `post`, sized as the first frame sizes it.
  const sized = (quality, dpr, post) => {
    const canvas = { width: 0, height: 0 };
    applyCanvasResolution(canvas, 1280, 720, dpr);
    const renderer = new Renderer3D();
    renderer.applyGraphicsPreferences({ quality, postProcessing: post });
    const t = {
      canvas,
      renderer: { setSize: vi.fn(), render: vi.fn() },
      composer: { setSize: vi.fn(), render: vi.fn() },
      renderPass: {},
      overlayPass: {},
      camera: { updateProjectionMatrix() {} },
    };
    renderer.three = t;
    renderer.syncSize();
    applyCanvasResolution({}, 800, 600, 1);
    return { renderer, t };
  };

  it("draws the scene at the preset's cap with Post-Processing on and off; the canvas stays native", () => {
    const cases = [
      ['low', 2, [1280, 720]],
      ['medium', 2, [1600, 900]],
      ['high', 2, [1920, 1080]],
      ['ultra', 2, [2560, 1440]],
      ['low', 1, [1280, 720]],
      ['ultra', 1, [1280, 720]],
    ];
    cases.forEach(([quality, dpr, size]) => {
      [true, false].forEach((post) => {
        const { renderer, t } = sized(quality, dpr, post);
        expect(t.renderer.setSize).toHaveBeenCalledWith(
          1280 * dpr,
          720 * dpr,
          false
        );
        expect(t.composer.setSize).toHaveBeenCalledWith(...size);
        // the frame goes through the composer either way, never straight
        // to the canvas at native size
        const scene = {};
        renderer.present(scene, 1 / 60);
        expect(t.renderPass.scene).toBe(scene);
        expect(t.renderPass.camera).toBe(t.camera);
        // the game draws no overlay through the chain (the menu's hull is
        // the menu stage's)
        expect(t.overlayPass.enabled).toBe(false);
        expect(t.composer.render).toHaveBeenCalledTimes(1);
        expect(t.renderer.render).not.toHaveBeenCalled();
      });
    });
  });

  it('sizes points for the height the composer draws, Post-Processing on or off', () => {
    [true, false].forEach((post) => {
      const { renderer } = sized('low', 2, post);
      expect(renderer.pointScale(FOV)).toBeCloseTo(
        720 / (2 * Math.tan((FOV * Math.PI) / 360))
      );
    });
  });
});

describe('Renderer3D stages on one canvas', () => {
  // The one screen and the shared world (setupScreen's and setupWorldSteps'
  // shape) before the run's part is built.
  const onScreen = () => {
    const canvas = { width: 0, height: 0, dataset: {} };
    applyCanvasResolution(canvas, 1280, 720, 1);
    const renderer = new Renderer3D();
    renderer.base = {
      canvas,
      scene: new THREE.Scene(),
      shared: new Set(),
      onStage: null,
      hid: [],
      rockViews: { rocks: { meshes: {}, clear: vi.fn() } },
      flashes: { clear: vi.fn() },
      biomes: { applied: 'x' },
      renderer: {
        setSize: vi.fn(),
        info: { reset: vi.fn(), render: {}, memory: {} },
      },
      composer: { setSize: vi.fn(), render: vi.fn() },
      renderPass: {},
      overlayPass: {},
      impactPass: { uniforms: {} },
      bloomPass: { nMips: 0 },
      smaaPass: {},
    };
    let seededDraws = 0;
    renderer.seeded = (fn) => {
      seededDraws += 1;
      return fn();
    };
    applyCanvasResolution({}, 800, 600, 1);
    return { renderer, t: renderer.base, seeded: () => seededDraws };
  };

  // A stage of the world: its scene and camera, the hull over it.
  const stageOf = (t) => ({
    scene: t.scene,
    camera: { lens: true },
    overlay: { scene: { hull: true }, camera: { menu: true } },
    props: [],
    enter: vi.fn(),
    leave: vi.fn(),
    update: vi.fn(),
  });

  it("draws the menu's stage through the one chain before the game exists, its hull over it", () => {
    const { renderer, t, seeded } = onScreen();
    const { biomes } = t;
    const stage = stageOf(t);
    renderer.renderStage(stage, 1 / 60);
    // updated with the chain's size, once it entered the world
    expect(stage.enter).toHaveBeenCalledWith(t);
    expect(stage.update).toHaveBeenCalledWith(
      1 / 60,
      expect.objectContaining({ canvasWidth: 1280, canvasHeight: 720 })
    );
    expect(biomes.applied).toBeNull();
    expect(t.renderPass).toEqual({ scene: stage.scene, camera: stage.camera });
    expect(t.overlayPass).toEqual({
      enabled: true,
      scene: stage.overlay.scene,
      camera: stage.overlay.camera,
    });
    expect(t.composer.render).toHaveBeenCalledTimes(1);
    // only its first frame is seeded
    expect(seeded()).toBe(1);
    biomes.applied = 'y';
    renderer.renderStage(stage, 1 / 60);
    expect(seeded()).toBe(1);
    expect(biomes.applied).toBe('y');
    expect(stage.enter).toHaveBeenCalledTimes(1);
  });

  it("hides a run's things while a stage is on, and gives them back as they were", () => {
    const { renderer, t } = onScreen();
    const { scene } = t;
    // the world's own: a light and the Ring
    const key = new THREE.DirectionalLight(0xffffff, 2);
    const ring = new THREE.Group();
    scene.add(key, ring);
    t.shared = new Set([key, ring]);
    // the run's: its border, a hidden pool, the ship and its stand-in, a
    // light of its own
    const veil = new THREE.Group();
    const pooled = new THREE.Group();
    pooled.visible = false;
    const ship = new THREE.Group();
    const standIn = new THREE.PointLight(0, 0);
    standIn.visible = false;
    const vein = new THREE.PointLight(0xffffff, 3);
    scene.add(veil, pooled, ship, standIn, vein);
    t.player = { group: ship, standIn };
    const stage = stageOf(t);
    const effects = new THREE.Group();
    effects.visible = false;
    scene.add(effects);
    stage.props = [effects];

    renderer.renderStage(stage, 0);
    expect([veil, pooled, ship].map((o) => o.visible)).toEqual([
      false,
      false,
      false,
    ]);
    expect([key, ring, effects].every((o) => o.visible)).toBe(true);
    // the light count stays the run's: lights are darkened, not hidden
    expect(vein.visible).toBe(true);
    expect(vein.intensity).toBe(0);
    expect(key.intensity).toBe(2);
    expect(standIn.visible).toBe(true);
    expect(t.rockViews.rocks.clear).toHaveBeenCalledTimes(1);
    expect(t.flashes.clear).toHaveBeenCalledTimes(1);

    t.biomes.applied = 'menu';
    renderer.enterStage(null);
    expect(stage.leave).toHaveBeenCalledWith(t);
    expect([veil, pooled, ship, effects].map((o) => o.visible)).toEqual([
      true,
      false,
      true,
      false,
    ]);
    expect(vein.intensity).toBe(3);
    expect(standIn.visible).toBe(false);
    expect(t.biomes.applied).toBeNull();
    expect(t.rockViews.rocks.clear).toHaveBeenCalledTimes(2);
    // the game's again: nothing more to hand over
    renderer.enterStage(null);
    expect(stage.leave).toHaveBeenCalledTimes(1);
  });

  it("hands the world back from the menu's stage as a cinematic starts, before the scene poses what it borrows", () => {
    const { renderer, t } = onScreen();
    const ring = { follow: 0.5 };
    const stage = stageOf(t);
    stage.enter = () => (ring.follow = 0);
    stage.leave = () => (ring.follow = 0.5);
    renderer.renderStage(stage, 0);
    // the story borrows the Ring the moment it starts (storyScene.js borrow)
    expect(renderer.startCinematic(() => null, 1, true, 'story')).toBe(true);
    ring.follow = 0;
    // the game's first frame: the stage left already, nothing undone
    renderer.enterStage(null);
    expect(t.onStage).toBeNull();
    expect(ring.follow).toBe(0);
  });

  it("puts out a run's damage flash and boss border when a stage comes on", () => {
    const { renderer, t } = onScreen();
    // a run left in the middle of both: nothing drives them on a stage
    t.flash = { style: { opacity: '0.6' } };
    t.flashAlpha = 0.6;
    t.bossFlash = { style: { opacity: '1' } };
    t.bossFlashKey = '#f00|40|10|6';
    renderer.renderStage(stageOf(t), 0);
    expect(t.flash.style.opacity).toBe('0');
    expect(t.flashAlpha).toBe(0);
    expect(t.bossFlash.style.opacity).toBe('0');
    expect(t.bossFlashKey).toBe('');
  });

  it('makes one screen, and the game is built on it', () => {
    const renderer = new Renderer3D();
    const screen = { built: 1 };
    renderer.base = screen;
    expect(renderer.screen()).toBe(screen);
    expect(renderer.screen()).toBe(screen);
  });

  it('turns the overlay off when the game takes the canvas back', () => {
    const { renderer, t } = onScreen();
    renderer.renderStage(stageOf(t), 0);
    renderer.three = Object.assign(t, { camera: {} });
    const scene = {};
    renderer.present(scene, 0);
    expect(t.renderPass).toEqual({ scene, camera: t.camera });
    expect(t.overlayPass.enabled).toBe(false);
  });
});

describe('Renderer3D lock line', () => {
  it("draws the lock line from the turret's axis, at its barrel's height, to the target", () => {
    const renderer = Object.create(Renderer3D.prototype);
    const segment = vi.fn();
    renderer.three = {
      ribbons: { circle: vi.fn(), segment },
      accentRgb: 0,
      player: { lockLineOrigin: () => ({ x: -278, y: 12, z: -202 }) },
    };
    renderer.cachedCombat = {
      targeting: {
        aimMode: 'auto',
        targetingUpgradeLevel: 1,
        currentLockAssignments: [],
        currentTarget: { x: 300, y: 100, radius: 16 },
        targetIndicatorPulse: 0,
        targetPulseDuration: 1,
      },
      usingDynamicPrediction: () => false,
    };
    renderer.mirrorLocks();
    expect(segment.mock.calls[0].slice(0, 4)).toEqual([122, 98, 300, 100]);
    expect(segment.mock.calls[0][8]).toBe(12);
  });
});

describe('Renderer3D bloom mips', () => {
  it('blurs 5 mips on ultra, 3 on high; the composite skips the rest', () => {
    expect(QUALITY_PRESETS.ultra.bloomMips).toBe(5);
    expect(QUALITY_PRESETS.high.bloomMips).toBe(3);
    const targets = [0, 1, 2, 3, 4].map((i) => ({ texture: { i } }));
    const uniforms = Object.fromEntries(
      targets.map((target, i) => [
        `blurTexture${i + 1}`,
        { value: target.texture },
      ])
    );
    const pass = {
      nMips: 5,
      blackMip: { black: true },
      renderTargetsVertical: targets,
      compositeMaterial: { uniforms },
      setSize: vi.fn(),
    };

    setBloomMips(pass, QUALITY_PRESETS.high.bloomMips, 800, 600);
    expect(pass.nMips).toBe(3);
    expect(uniforms.blurTexture3.value).toBe(targets[2].texture);
    expect(uniforms.blurTexture4.value).toBe(pass.blackMip);
    expect(uniforms.blurTexture5.value).toBe(pass.blackMip);
    expect(pass.setSize).toHaveBeenCalledWith(800, 600);

    setBloomMips(pass, QUALITY_PRESETS.ultra.bloomMips, 800, 600);
    expect(pass.nMips).toBe(5);
    expect(uniforms.blurTexture5.value).toBe(targets[4].texture);
    expect(pass.setSize).toHaveBeenCalledTimes(2);
  });
});

describe('Renderer3D bloom intensity', () => {
  const strengthWith = (values, scene = {}) => {
    const renderer = Object.create(Renderer3D.prototype);
    renderer.graphics = {};
    renderer.quality = { settings: { bloomScale: 0.85 } };
    renderer.camera = { setMode: vi.fn() };
    renderer.qualityUrl = 'high';
    renderer.three = {
      bloomScale: 1,
      bloomSet: false,
      biomes: { targets: {}, applied: 'x' },
      bloomPass: { enabled: true },
      smaaPass: {},
      ...scene,
    };
    renderer.applyGraphicsPreferences(values);
    expect(renderer.three.biomes.applied).toBeNull();
    return renderer.three.biomes.targets.bloomBase;
  };

  it('scales the preset strength live: Low 0.6x, Normal 1x, High 1.4x', () => {
    const normal = strengthWith({ bloomIntensity: 'normal' });
    expect(normal).toBeCloseTo(0.9 * 0.85);
    expect(strengthWith({ bloomIntensity: 'low' })).toBeCloseTo(normal * 0.6);
    expect(strengthWith({ bloomIntensity: 'high' })).toBeCloseTo(normal * 1.4);
    expect(strengthWith({})).toBeCloseTo(normal);
  });

  it('lets ?bloom=<n> replace the setting', () => {
    const three = { bloomSet: true, bloomScale: 2 };
    expect(strengthWith({ bloomIntensity: 'low' }, three)).toBeCloseTo(
      0.9 * 2 * 0.85
    );
  });
});

describe('Renderer3D boss flash', () => {
  const effect = (timer) => ({
    timer,
    duration: 1.05,
    maxAlpha: 0.5,
    borderWidth: 24,
    pulseFrequency: 2.4,
    overlayAlpha: 0.12,
    fadePower: 1.6,
  });
  const washAlpha = (flashScale, effects) => {
    const renderer = Object.create(Renderer3D.prototype);
    renderer.flashScale = flashScale;
    renderer.three = {
      bossFlash: { style: {} },
      bossFlashKey: '',
      canvas: { clientWidth: 800, clientHeight: 600 },
    };
    renderer.mirrorBossTransitions(effects);
    return Number(
      renderer.three.bossFlash.style.background
        .match(/[\d.]+\)$/)[0]
        .slice(0, -1)
    );
  };

  it('dims the wash to 30 % with Reduce Flashing, without the pulse', () => {
    // at timer 0.6 the pulse is in its trough
    const full = washAlpha(1, [effect(0.6)]);
    const reduced = washAlpha(0.3, [effect(0.6)]);
    const fade = 1 - Math.pow(0.6 / 1.05, 1.6);
    expect(reduced).toBeCloseTo(0.12 * fade * 0.3, 5);
    expect(reduced).toBeLessThan(full);
  });

  it('skips a boss flash starting within 0.34 s of another with Reduce Flashing', () => {
    const alone = washAlpha(0.3, [effect(0.5)]);
    expect(washAlpha(0.3, [effect(0.5), effect(0.3)])).toBe(alone);
    expect(washAlpha(1, [effect(0.5), effect(0.3)])).toBeGreaterThan(
      washAlpha(1, [effect(0.5)])
    );
  });
});

describe('Renderer3D ship on screen', () => {
  // `frames` frames of the director's shot posed on a real perspective
  // camera, as drawFrame poses it, with the ship drawn at (x, y), banking
  // (a strafe rolls the shot); then the ship's point for the HUD.
  const drawn = (aspect, wide, x, y, frames = 40) => {
    const renderer = new Renderer3D();
    const camera = new THREE.PerspectiveCamera(FOV, aspect, 10, CAMERA_FAR);
    const t = {
      THREE,
      camera,
      backdrop: { setWake() {} },
      key: { castShadow: false },
      player: { group: { visible: true } },
    };
    renderer.three = t;
    const player = {
      position: { x, y },
      velocity: { vx: 0, vy: -90 },
      angle: 0,
    };
    if (wide) renderer.camera.trigger('waveStart');
    for (let i = 0; i < frames; i += 1) {
      renderer.cameraRig.updateCamera(
        t,
        player,
        [],
        null,
        null,
        null,
        1 / 60,
        i === 0,
        false
      );
    }
    renderer.trackShip(player);
    return renderer;
  };

  it("puts the HUD's ship point where the posed camera draws the ship, near and wide, at any aspect", () => {
    const points = [
      [400, 300],
      [140, 470],
      [650, 380],
    ];
    for (const aspect of [4 / 3, 16 / 9, 21 / 9, 9 / 16]) {
      // the screen in pixels, 1080 tall
      const width = 1080 * aspect;
      for (const wide of [false, true]) {
        for (const [x, y] of points) {
          const renderer = drawn(aspect, wide, x, y);
          const shot = `aspect ${aspect.toFixed(2)} at ${x},${y}`;
          expect(renderer.camera.moment, shot).toBe(wide ? 'wide' : 'near');
          const { shot: pose, lens } = renderer.cameraRig;
          expect(lens.aspect, shot).toBe(aspect);
          // the rig's own projection (core/cameraShot.js) of the same pose
          const own = projectToScreen(pose, lens, x, y);
          const hud = renderer.shipOnScreen;
          expect((hud.x / 800) * width, shot).toBeCloseTo(
            ((own.x + 1) / 2) * width,
            2
          );
          expect((hud.y / 600) * 1080, shot).toBeCloseTo(
            ((1 - own.y) / 2) * 1080,
            2
          );
        }
      }
    }
  });

  it('has no ship point while no ship is drawn', () => {
    const renderer = drawn(16 / 9, false, 400, 300, 1);
    renderer.three.player.group.visible = false;
    renderer.trackShip({ position: { x: 400, y: 300 } });
    expect(renderer.shipOnScreen).toBeNull();
  });
});

describe('Renderer3D story', () => {
  it('starts the story seeded (a freed shadow is drawn as it starts)', () => {
    const calls = [];
    const renderer = Object.create(Renderer3D.prototype);
    Object.assign(renderer, {
      ready: () => true,
      startCinematic: () => true,
      cameraRig: { cinematicFreeze: { kind: 'story', t: 0.3 } },
      seeded: (fn) => {
        calls.push('seeded');
        return fn();
      },
      story: { start: (at) => calls.push(['start', at]) },
    });
    expect(renderer.playStory()).toBe(true);
    expect(calls).toEqual(['seeded', ['start', 0.3]]);
  });
});
