// The Crucible (docs/ROTEIRO.md "Os lugares" 10): the centre, the collector
// round the star. The star very close under the field, nearer than from the
// Furnace: a surface that boils slowly, a few spots, a limb going to red
// and a short corona with tongues of fire; round it arcs of the Ring being rebuilt at several
// depths — some stretches whole, some bare frames and gaps — turning
// slowly about it. Their running lights follow the Ring's wake (lit while
// it wakes, dim when it does not), and the set answers the campaign's
// ending (render3d/endingScene.js): past a full wake (Stewardship) the bare
// stretches are plated over in light; a wake that falls back from full
// (Severance) puts the lights out, stops the arcs and dims the star, until
// the set has been out of view — or at once, whatever came before, while
// the ending holds the set (`ending(true)`). The last image's slip
// (crucibleSlip.js) is built on one arc on the loading screen (`slip()`,
// endingTwin.js warm).

import { createSeededRandom } from '../asteroidMesh.js';
import { bakeStarMap } from '../bakedMaps.js';
import { SLIP, buildSlip } from './crucibleSlip.js';
import { hatch, hazardBand, lightPoint, under, vent } from './pieces.js';

// proposta 12/11: the arcs (radius, height over the star, tilt, the stretch built and the
// stretch still bare, radians) in two groups turning at `spin` rad/s; the
// lights' level dead (`low`) and at full wake (`high`).
const ARCS = [
  {
    group: 0,
    radius: 1700,
    height: 350,
    tilt: 0.22,
    from: 0.4,
    to: 4.2,
    bare: [2.6, 3.4],
  },
  {
    group: 1,
    radius: 2350,
    height: 1100,
    tilt: -0.16,
    from: 2.2,
    to: 7.4,
    bare: [5.6, 6.5],
  },
  {
    group: 0,
    radius: 2900,
    height: 1750,
    tilt: 0.1,
    from: 4.0,
    to: 6.6,
    bare: [4.0, 4.7],
  },
  {
    group: 1,
    radius: 1350,
    height: -150,
    tilt: -0.3,
    from: 5.0,
    to: 8.6,
    bare: [7.2, 7.9],
  },
];
const SPIN = [0.012, -0.008];
// proposta 21/11 ("Estrela de verdade"): the star's disc (its corona
// reaches `size`, the surface a `disc` share of it), its colours at the
// centre, the limb and in the corona (the shader's own levels), how much
// the cells show, the corona's fall and the whole's level (kept well under
// the field: it was a cream that washed out the gold boss and the orbs).
// The colours are sRGB hexes, read to the linear values they were tuned at.
const STAR = {
  size: 3800,
  disc: 0.4,
  core: ['#ffcc71', 1],
  edge: ['#e97132', 0.9],
  corona: ['#ffa04f', 0.9],
  grain: 0.45,
  fall: 7,
  level: 0.23,
};
const LIGHTS = { low: 0.4, high: 1.4 };
// proposta 30/11 ("com esse olho do diretor de fotografia"): an arc's lamp
// is a small fixture seated on its deck `seat` of the width in from the
// middle, its warm pool (`light`) filling its own module, cut by that
// module's seams; the deck's sides and the keel under it stay dark. A lamp
// drawn on the module next to the last one lit is not built (its draws are
// still taken), so no two pools meet.
const ARC_LAMP = {
  size: 9,
  seat: 0.25,
  light: { reach: 110, lift: 26 },
};
// proposta 12/11: the wake past 1 that plates every bare stretch (the
// Stewardship's own), the new plates' glow (proposta 24/11: brighter, so
// the answer reads in the ending's wide view), the star's level once
// severed and the seconds out of view after which a severed set is whole
// again.
const PLATED_AT = 1.25;
const PLATING = 1.6;
const SEVERED_STAR = 0.45;
const FORGET = 1;
// The arc the last image's slip is built on (crucibleSlip.js).
const SLIP_ARC = 1;
// What the arcs are made of (1/12, Salvage Lanes' level): the Wake's worn
// plating (surfaces.js), a repeat `tile` of a deck's width. Over the bright
// star the arcs read as dark shapes, so their detail is value: runs of
// `run` modules (fewest, most) painted one zone each — dark, mid, a lighter
// worn grey, now and then a `painted` run in faded oxide or ochre — each
// module's own shade a step off its run's (`jitter`); on a share `trim` of
// the runs a worn lighter coaming along both deck edges; the plating's ends
// at a bare stretch marked with a faded hazard band; a hatch or a vent on a
// few modules away from the lamps; the bare stretches' frames bolted to
// their rails with darker plates and braced to them by knees. A lit module
// keeps the paint it had and wears nothing, and its neighbours carry
// nothing raised but a flat hazard band. The slip's stretch of its arc
// (from its lamps' lead to past the cradle, `clear` rad of margin) stays
// bare of parts, painted only.
const DRESS = {
  tile: 1.1,
  run: [6, 15],
  zones: ['#141210', '#35302b', '#6a6356'],
  painted: ['#5e2f24', '#544729'],
  paintedShare: 0.2,
  jitter: [1, 1.06, 0.94],
  trim: 0.3,
  knee: 30,
  coaming: '#5b5347',
  hazard: '#6e4a2a',
  stripe: '#1b1c1e',
  bay: '#14120f',
  lid: '#4a453d',
  pad: '#27241f',
  hatch: 0.07,
  vent: 0.06,
  clear: 0.2,
};

// The last image (endingTwin.js) looks from inside the Crucible, under the
// field among the arcs, lit by the star alone. The haze the set sinks into
// is the field's, seen from above (kit.js): from down here it filled every
// arc past the cradle with its flat blue, and tinted their shade sides blue
// beside the warm freighter (1/12). While the slip shows, the set's
// materials sink instead into the star's own dusk (`color`, linear), over
// `depth` × the place's haze depth, so the far arcs keep their form and the
// shade under the star stays warm.
const TWIN_HAZE = { color: [0.03, 0.014, 0.006], depth: 4 };

// `material` (one of the set's, before its first compile) reading the haze
// of the last image while `shown()`, the field's otherwise: its own copies
// of the two haze uniforms, the program as it was.
function twinHaze(material, haze, shown) {
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    const { uHaze, uHazeDepth } = shader.uniforms;
    shader.uniforms.uHaze = {
      get value() {
        return shown() ? haze : uHaze.value;
      },
    };
    shader.uniforms.uHazeDepth = {
      get value() {
        return uHazeDepth.value * (shown() ? TWIN_HAZE.depth : 1);
      },
    };
  };
}

const STAR_VERTEX = `
varying vec2 vAt;
void main() {
  vAt = position.xz / ${STAR.size.toFixed(1)};
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
// Two reads of the cells drifting apart make them seem to boil; the limb
// darkens toward red; past it a corona with a few tongues standing off it.
const STAR_FRAGMENT = `
precision highp float;
uniform sampler2D uMap;
uniform float uTime;
uniform float uLevel;
uniform float uOpacity;
uniform vec3 uCore;
uniform vec3 uEdge;
uniform vec3 uCorona;
varying vec2 vAt;
void main() {
  float disc = ${STAR.disc.toFixed(2)};
  float r = length(vAt);
  vec3 color;
  if (r < disc) {
    float mu = sqrt(max(0.0, 1.0 - (r / disc) * (r / disc)));
    vec2 p = vAt / disc;
    float a = texture2D(uMap, p + vec2(uTime * 0.004, uTime * 0.0025)).r;
    float b = texture2D(uMap, p * 1.37 + vec2(-uTime * 0.003, uTime * 0.0035)).r;
    float cells = mix(1.0, a * 0.6 + b * 0.4, ${STAR.grain.toFixed(2)});
    color = mix(uEdge, uCore, pow(mu, 0.6)) * (0.35 + 0.65 * sqrt(mu)) * cells;
  } else {
    float t = (r - disc) / disc;
    float angle = atan(vAt.y, vAt.x);
    float tongue = pow(max(0.0, sin(angle * 5.0 + 1.3) * sin(angle * 3.0 - 0.4)), 6.0);
    color = uCorona * (0.42 * exp(-t * ${STAR.fall.toFixed(1)}) + 0.5 * tongue * exp(-t * 14.0));
  }
  gl_FragColor = vec4(color * ${STAR.level.toFixed(2)} * uLevel * uOpacity, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// The star, faded with the set like its other materials (PlaceSets.apply
// sets `opacity`; the mesh hands it to the shader as it draws).
function star(THREE, kit) {
  const color = ([css, k]) => new THREE.Color(css).multiplyScalar(k);
  const material = new THREE.ShaderMaterial({
    vertexShader: STAR_VERTEX,
    fragmentShader: STAR_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uMap: { value: bakeStarMap(THREE, 5) },
      uTime: { value: 0 },
      uLevel: { value: 1 },
      uOpacity: { value: 1 },
      uCore: { value: color(STAR.core) },
      uEdge: { value: color(STAR.edge) },
      uCorona: { value: color(STAR.corona) },
    },
  });
  kit.materials.set('crucible-star', material);
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(STAR.size, 96).rotateX(-Math.PI / 2),
    material
  );
  mesh.onBeforeRender = () => {
    material.uniforms.uOpacity.value = material.opacity;
  };
  return mesh;
}

// The modules of an arc in order, each { a, mid, bare } or, built, its
// deck's shade (`pick`) and its lamp's side (`lamp`, 0: none), drawn from
// kit.random in the order the set always drew them.
function modulesOf(kit, { from, to, bare }, step) {
  const { random } = kit;
  const modules = [];
  let lastLamp = -Infinity;
  for (let a = from; a < to; a += step) {
    const mid = a + step / 2;
    if (mid > bare[0] && mid < bare[1]) {
      modules.push({ a, mid, bare: true });
      continue;
    }
    const pick = Math.floor(random() * 3);
    let lamp = 0;
    if (random() < 0.22) {
      const side = random() < 0.5 ? -1 : 1;
      if (a - lastLamp > step * 1.5) {
        lastLamp = a;
        lamp = side;
      }
    }
    modules.push({ a, mid, pick, lamp });
  }
  return modules;
}

// Each built module's run (DRESS): its zone's paint and whether it wears
// the coaming; a bare stretch ends a run.
function liveryOf(kit, modules, fit) {
  const { tone } = kit;
  const zones = DRESS.zones.map((css) => tone(css));
  const painted = DRESS.painted.map((css) => tone(css));
  let left = 0;
  let run = null;
  return modules.map((module) => {
    if (module.bare) {
      left = 0;
      return null;
    }
    if (left <= 0) {
      const [few, most] = DRESS.run;
      left = few + Math.floor(fit() * (most - few + 1));
      const paint =
        fit() < DRESS.paintedShare
          ? painted[Math.floor(fit() * painted.length)]
          : zones[Math.floor(fit() * zones.length)];
      run = { paint, trim: fit() < DRESS.trim };
    }
    left -= 1;
    return run;
  });
}

// A bare stretch's frame dressed (in the module's frame, x along the arc):
// a darker bolted plate where it crosses each rail, and a knee (`knee`
// long) from it to the rail, on alternate sides.
function frameDress(kit, own, color, { along, thick, width }, k) {
  const pad = kit.tone(DRESS.pad);
  [-1, 1].forEach((side) => {
    kit.box(
      own,
      pad,
      [0, thick * 1.2 + 2, (side * width) / 2],
      [along * 0.28, 4, 18]
    ).whole = true;
  });
  const side = k % 2 ? 1 : -1;
  const reach = DRESS.knee / Math.SQRT2;
  kit.box(
    own,
    color,
    [along * 0.09 + reach / 2, thick, side * (width / 2 - 4 - reach / 2)],
    [DRESS.knee, 9, 8],
    [0, -Math.atan2(side, 1), 0]
  ).whole = true;
}

// A built module's deck dressed (its frame, deck top at y = thick / 2):
// the run's coaming, a hazard band at the end that meets a bare stretch,
// a hatch or a vent on a few modules away from any lamp.
function deckDress(kit, own, run, { along, thick, width }, place, fit) {
  const { tone } = kit;
  const top = thick / 2;
  const { lit, near, toBare } = place;
  if (lit) return;
  if (run.trim && !near) {
    [-1, 1].forEach((side) =>
      kit.box(
        own,
        tone(DRESS.coaming),
        [0, top + 1.5, side * width * 0.455],
        [along * 0.95, 3, width * 0.09]
      )
    );
    own.forEach((part) => (part.whole = true));
  }
  if (toBare) {
    hazardBand(kit, own, [toBare * along * 0.3, top, 0], [width * 0.8, 15], {
      color: tone(DRESS.hazard),
      dark: tone(DRESS.stripe),
      turn: Math.PI / 2,
    });
    return;
  }
  const roll = fit();
  const z = (fit() < 0.5 ? -1 : 1) * width * 0.2;
  if (near) return;
  if (roll < DRESS.hatch) {
    hatch(kit, own, [0, top, z], [along * 0.38, width * 0.3], {
      color: tone(DRESS.bay),
      lid: tone(DRESS.lid),
    });
  } else if (roll < DRESS.hatch + DRESS.vent) {
    vent(kit, own, [0, top, z], [along * 0.42, width * 0.24], {
      color: tone(DRESS.lid),
      dark: tone(DRESS.bay),
    });
  }
}

// One arc of modules round the star's axis: built decks with a keel, and
// in its bare stretch only the frames and two rails, waiting for plates.
function arc(kit, hull, lights, plating, spec) {
  const { tone } = kit;
  const { radius } = spec;
  const decks = [tone('#3a3630'), tone('#423d36'), tone('#35312c')];
  const frame = tone('#4a443b');
  const lamp = tone('#ffd890', 1);
  const width = 110;
  const thick = 26;
  const step = 70 / radius;
  const along = radius * step;
  const size = { along, thick, width };
  kit.surface('plating', { tile: width * DRESS.tile });
  const fit = createSeededRandom(radius);
  const modules = modulesOf(kit, spec, step);
  const livery = liveryOf(kit, modules, fit);
  modules.forEach((module, i) => {
    const { mid } = module;
    const at = (r, y) => [Math.cos(mid) * r, y, Math.sin(mid) * r];
    const turn = [0, -(mid + Math.PI / 2), 0];
    const own = kit.parts();
    if (module.bare) {
      kit.box(
        hull,
        frame,
        at(radius, 0),
        [along * 0.18, thick * 2.4, width * 1.2],
        turn
      );
      [-1, 1].forEach((side) =>
        kit.box(
          hull,
          frame,
          at(radius + (side * width) / 2, thick),
          [along * 1.02, 8, 8],
          turn
        )
      );
      // the deck this frame waits for, laid in light by the Stewardship
      kit.box(plating, lamp, at(radius, 0), [along * 0.95, thick, width], turn);
      frameDress(kit, own, frame, size, i);
      hull.push(...kit.moved(own, at(radius, 0), turn));
      return;
    }
    const run = livery[i];
    const lit = module.lamp !== 0;
    kit.box(
      hull,
      lit
        ? decks[module.pick]
        : run.paint.clone().multiplyScalar(DRESS.jitter[module.pick]),
      at(radius, 0),
      [along * 0.95, thick, width],
      turn
    );
    kit.box(
      hull,
      decks[2],
      at(radius, -thick),
      [along * 0.7, thick, width * 0.45],
      turn
    );
    const before = modules[i - 1];
    const after = modules[i + 1];
    const bySlip =
      spec === ARCS[SLIP_ARC] &&
      mid > SLIP.angle - SLIP.lead - DRESS.clear &&
      mid < SLIP.angle + DRESS.clear;
    if (!bySlip)
      deckDress(
        kit,
        own,
        run,
        size,
        {
          lit,
          near: Boolean(before?.lamp || after?.lamp),
          // which end meets a bare stretch (+1: the module after), 0: none
          toBare: after?.bare ? 1 : before?.bare ? -1 : 0,
        },
        fit
      );
    hull.push(...kit.moved(own, at(radius, 0), turn));
    if (lit) {
      const { size: lampSize, seat, light } = ARC_LAMP;
      lightPoint(
        kit,
        lights,
        lamp,
        at(radius + module.lamp * width * seat, thick * 0.5 + lampSize * 0.4),
        lampSize,
        light
      );
    }
  });
}

export function buildTheCrucible(THREE, kit) {
  const sun = star(THREE, kit);

  const groups = [0, 1].map((g) => {
    const lists = [kit.parts(), kit.parts(), kit.parts()];
    ARCS.filter((spec) => spec.group === g).forEach((spec) => {
      const own = [kit.parts(), kit.parts(), kit.parts()];
      arc(kit, ...own, spec);
      own.forEach((parts, i) =>
        lists[i].push(
          ...kit.moved(
            parts,
            [0, spec.height, 0],
            [spec.tilt, 0, spec.tilt * 0.6]
          )
        )
      );
    });
    const [hull, lights, plating] = lists;
    const group = new THREE.Group();
    group.add(
      kit.mesh(hull),
      kit.mesh(lights, 'glow', 'crucible-lights'),
      kit.mesh(plating, 'glow', 'crucible-plating')
    );
    return group;
  });
  // what is put later on this kit starts plain: the slip lays its own
  // plating (crucibleSlip.js)
  kit.surface('plating', { tile: 0 });
  const object = new THREE.Group();
  object.add(sun, ...groups);
  const lights = kit.materials.get('crucible-lights');
  const plating = kit.materials.get('crucible-plating');
  const starLight = sun.material.uniforms;
  plating.color.setScalar(0);
  // The ending's memory: the wake has been full, and how far it fell since.
  let woke = false;
  let severed = 0;
  let last = 0;
  const turned = [0, 0];
  let held = false;
  let slip = null;
  // every material of the set's own (the slip's too, once built) in the
  // last image's haze while the slip shows (TWIN_HAZE)
  const twinColor = new THREE.Color(...TWIN_HAZE.color);
  const shown = () => Boolean(slip?.object.visible);
  const hazed = new Set();
  const hazeAll = () =>
    kit.materials.forEach((material) => {
      if (!material.userData.placeKind || hazed.has(material)) return;
      hazed.add(material);
      twinHaze(material, twinColor, shown);
    });
  hazeAll();
  return {
    layers: [{ object, anchor: under(3600, 250, 250), follow: 0.9 }],
    /** Whether the ending holds the set: a wake under full severs it. */
    ending(on) {
      held = on;
    },
    /**
     * The last image's slip, built on its arc on the first call, its twin
     * drawn from `wake` (the opening's, buildWake's).
     */
    slip(wake) {
      if (!slip) {
        const spec = ARCS[SLIP_ARC];
        slip = buildSlip(THREE, kit, spec, wake);
        groups[spec.group].add(slip.object);
        hazeAll();
      }
      return slip;
    },
    update(time, wake) {
      const dt = Math.max(0, time - last);
      if (held) woke = true;
      else if (dt > FORGET) {
        woke = false;
        severed = 0;
      }
      last = time;
      if (wake >= 1) woke = true;
      if (woke) severed = Math.max(0, 1 - wake);
      const run = Math.min(dt, 0.1) * (1 - severed);
      groups.forEach((group, g) => {
        turned[g] += SPIN[g] * run;
        group.rotation.y = turned[g];
      });
      const lit = LIGHTS.low + (LIGHTS.high - LIGHTS.low) * wake;
      lights.color.setScalar(lit * (1 - severed));
      starLight.uTime.value = time;
      starLight.uLevel.value = 1 - (1 - SEVERED_STAR) * severed;
      const plated = Math.min(1, Math.max(0, (wake - 1) / (PLATED_AT - 1)));
      plating.color.setScalar(PLATING * plated);
    },
  };
}
