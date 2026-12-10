// Surface maps for the 3D materials (docs/NORTE.md §2 "pedra e metal
// fosco"): normal, roughness and ambient-occlusion textures baked once per
// seed from a tileable height field — pitted stone for the Ring rocks,
// machined panels for the ship hull, grooved segments for the Wardens. They
// add surface, not brightness: roughness stays high and AO only darkens.
// DataTextures (no canvas), so the bake also runs in Node tests.

import { SimplexNoise, createSeededRandom } from './asteroidMesh.js';
import { tileNoise } from './dustFloor.js';

const cache = new Map();

const smoothstep = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const wrap = (i, n) => ((i % n) + n) % n;
const normalize = (v) => {
  const n = Math.hypot(...v);
  return v.map((k) => k / n);
};

// Box blur with wrap-around, two separable passes (local mean height).
function blur(src, size, radius) {
  const tmp = new Float32Array(size * size);
  const out = new Float32Array(size * size);
  const span = radius * 2 + 1;
  for (let y = 0; y < size; y += 1) {
    let sum = 0;
    for (let k = -radius; k <= radius; k += 1)
      sum += src[wrap(k, size) + y * size];
    for (let x = 0; x < size; x += 1) {
      tmp[x + y * size] = sum / span;
      sum +=
        src[wrap(x + radius + 1, size) + y * size] -
        src[wrap(x - radius, size) + y * size];
    }
  }
  for (let x = 0; x < size; x += 1) {
    let sum = 0;
    for (let k = -radius; k <= radius; k += 1)
      sum += tmp[x + wrap(k, size) * size];
    for (let y = 0; y < size; y += 1) {
      out[x + y * size] = sum / span;
      sum +=
        tmp[x + wrap(y + radius + 1, size) * size] -
        tmp[x + wrap(y - radius, size) * size];
    }
  }
  return out;
}

function dataTexture(THREE, data, size, height = size) {
  const texture = new THREE.DataTexture(data, size, height, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

// Height (texel rows = +v) → the maps. `strength` scales the Sobel slope;
// AO falls with cavity (local mean above the texel) times `occlusion`. AO and
// roughness are one texture (R = AO, G = roughness: the channels three's
// aoMap and roughnessMap read), handed out under both names.
function bakeMaps(
  THREE,
  size,
  height,
  { strength, occlusion, aoRadius },
  roughnessAt
) {
  const normal = new Uint8Array(size * size * 4);
  const surface = new Uint8Array(size * size * 4);
  const mean = blur(height, size, aoRadius);
  const h = (x, y) => height[wrap(x, size) + wrap(y, size) * size];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx =
        (h(x + 1, y - 1) +
          2 * h(x + 1, y) +
          h(x + 1, y + 1) -
          h(x - 1, y - 1) -
          2 * h(x - 1, y) -
          h(x - 1, y + 1)) /
        8;
      const dy =
        (h(x - 1, y + 1) +
          2 * h(x, y + 1) +
          h(x + 1, y + 1) -
          h(x - 1, y - 1) -
          2 * h(x, y - 1) -
          h(x + 1, y - 1)) /
        8;
      const nx = -dx * strength;
      const ny = -dy * strength;
      const inv = 1 / Math.hypot(nx, ny, 1);
      const i = x + y * size;
      const p = i * 4;
      normal[p] = Math.round(255 * (nx * inv * 0.5 + 0.5));
      normal[p + 1] = Math.round(255 * (ny * inv * 0.5 + 0.5));
      normal[p + 2] = Math.round(255 * (inv * 0.5 + 0.5));
      const cavity = Math.max(0, mean[i] - height[i]);
      const occluded = Math.max(0.2, 1 - cavity * occlusion);
      surface[p] = Math.round(255 * occluded);
      surface[p + 1] = Math.round(255 * Math.min(1, roughnessAt(i, cavity)));
      normal[p + 3] = surface[p + 3] = 255;
    }
  }
  const surfaceMap = dataTexture(THREE, surface, size);
  return {
    normalMap: dataTexture(THREE, normal, size),
    roughnessMap: surfaceMap,
    aoMap: surfaceMap,
  };
}

// Seeded grain in −0.5..0.5: white noise blurred twice by `radius` texels
// (small radius: grain; large: soft blotches).
function grainField(random, size, radius) {
  const white = Float32Array.from({ length: size * size }, () => random());
  const soft = blur(blur(white, size, radius), size, radius);
  const peak = soft.reduce((m, g) => Math.max(m, Math.abs(g - 0.5)), 1e-6);
  return soft.map((g) => (g - 0.5) / (2 * peak));
}

function cached(kind, seed, size, bake) {
  const key = `${kind}:${seed}:${size}`;
  if (!cache.has(key)) cache.set(key, bake());
  return cache.get(key);
}

// Periodic cellular field: `cells`² seeded points; returns F2 − F1 (≈0 on
// the walls between cells) at (u, v) in [0, 1).
function cellular(random, cells) {
  const points = Array.from({ length: cells * cells }, () => [
    random(),
    random(),
  ]);
  return (u, v) => {
    const fx = u * cells;
    const fy = v * cells;
    const cx = Math.floor(fx);
    const cy = Math.floor(fy);
    let d1 = 8;
    let d2 = 8;
    for (let j = -1; j <= 1; j += 1) {
      for (let i = -1; i <= 1; i += 1) {
        const point = points[wrap(cx + i, cells) + wrap(cy + j, cells) * cells];
        const d = Math.hypot(cx + i + point[0] - fx, cy + j + point[1] - fy);
        if (d < d1) {
          d2 = d1;
          d1 = d;
        } else if (d < d2) d2 = d;
      }
    }
    return d2 - d1;
  };
}

/**
 * Pitted stone: fbm relief, broken micro-fractures, craters and pits.
 * Sampled triplanar by the rock shader (the rock geometry has no UVs).
 */
export function bakeRockMaps(THREE, seed, size = 256) {
  return cached('rock', seed, size, () => {
    const random = createSeededRandom(seed);
    const relief = new SimplexNoise(createSeededRandom(seed + 1));
    const fractures = cellular(random, 5);
    const fine = cellular(random, 11);
    const height = new Float32Array(size * size);
    const grainAt = grainField(random, size, 1);
    // The fbm relief is smooth: bake it at half size, read it bilinear.
    const half = size / 2;
    const coarse = new Float32Array(half * half);
    for (let i = 0; i < coarse.length; i += 1)
      coarse[i] = tileNoise(
        relief,
        (i % half) / half,
        Math.floor(i / half) / half,
        4
      );
    const at = (x, y) => coarse[wrap(x, half) + wrap(y, half) * half];
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const u = x / size;
        const v = y / size;
        const i = x + y * size;
        const cx = x >> 1;
        const cy = y >> 1;
        const tx = (x & 1) * 0.5;
        const ty = (y & 1) * 0.5;
        const r =
          (at(cx, cy) * (1 - tx) + at(cx + 1, cy) * tx) * (1 - ty) +
          (at(cx, cy + 1) * (1 - tx) + at(cx + 1, cy + 1) * tx) * ty;
        // fractures run broken: only across the relief's higher half
        const gate = smoothstep(-0.1, 0.2, r);
        const crack =
          (1 - smoothstep(0.0, 0.07, fractures(u, v))) * (0.4 + 0.6 * gate) +
          (1 - smoothstep(0.0, 0.05, fine(u, v))) * gate * 0.5;
        height[i] = r * 0.9 + grainAt[i] * 0.25 - crack * 0.55;
      }
    }
    // Craters (bowl + raised rim) and small pits, splatted with wrap.
    const craters = 9 + Math.floor(random() * 5);
    for (let c = 0; c < craters + 70; c += 1) {
      const big = c < craters;
      const r =
        (big ? 0.035 + random() * 0.06 : 0.006 + random() * 0.014) * size;
      const depth = big ? 0.7 + random() * 0.5 : 0.35 + random() * 0.3;
      const cx = random() * size;
      const cy = random() * size;
      const reach = Math.ceil(r * 1.2);
      for (let y = Math.floor(cy) - reach; y <= cy + reach; y += 1) {
        for (let x = Math.floor(cx) - reach; x <= cx + reach; x += 1) {
          const t = Math.hypot(x - cx, y - cy) / r;
          if (t >= 1.2) continue;
          const bowl = t < 1 ? -(1 - t * t) * depth : 0;
          const rim =
            smoothstep(0.75, 1, t) * smoothstep(1.2, 1, t) * depth * 0.3;
          height[wrap(x, size) + wrap(y, size) * size] += bowl + rim;
        }
      }
    }
    return bakeMaps(
      THREE,
      size,
      height,
      { strength: size / 40, occlusion: 1.6, aoRadius: Math.round(size / 48) },
      (i, cavity) => 0.95 + grainAt[i] * 0.08 - Math.min(0.25, cavity * 0.6)
    );
  });
}

/**
 * Machined hull: four columns of panels split at seeded rows, bevelled
 * seams, rivet rows on some panels, slight wear. Mapped on the hull's UVs.
 */
export function bakeHullMaps(THREE, seed, size = 256) {
  return cached('hull', seed, size, () => {
    const random = createSeededRandom(seed);
    const wear = grainField(random, size, Math.round(size / 40));
    const columns = 4;
    // Row cuts per column (v in [0, 1), the first at 0) and a tone per panel.
    const cuts = Array.from({ length: columns }, () => {
      const rows = [0];
      for (let v = 0.2 + random() * 0.25; v < 0.88; v += 0.18 + random() * 0.3)
        rows.push(v);
      return rows.map((v) => ({ v, tone: random(), rivets: random() > 0.35 }));
    });
    const colWidth = size / columns;
    const seam = 1.2;
    const bevel = size / 110;
    const rivetR = size / 190;
    const rivetInset = size / 48;
    const rivetStep = size / 22;
    const height = new Float32Array(size * size);
    const toneAt = new Float32Array(size * size);
    const wearAt = new Float32Array(size * size);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const column = Math.floor(x / colWidth);
        const rows = cuts[column];
        const v = y / size;
        let row = rows.length - 1;
        while (rows[row].v > v) row -= 1;
        const top = rows[row].v * size;
        const bottom = (rows[row + 1]?.v ?? 1) * size;
        const left = column * colWidth;
        const right = left + colWidth;
        const du = Math.min(x + 0.5 - left, right - x - 0.5);
        const dv = Math.min(y + 0.5 - top, bottom - y - 0.5);
        const panel = smoothstep(seam, seam + bevel, Math.min(du, dv));
        const tone = rows[row].tone;
        let rivet = 0;
        if (rows[row].rivets && bottom - top > rivetInset * 3) {
          // Rivet rows just inside the panel's left and right edges.
          const ex = Math.min(
            Math.abs(x + 0.5 - left - rivetInset),
            Math.abs(right - rivetInset - x - 0.5)
          );
          const along = ((y + 0.5 - top) % rivetStep) - rivetStep / 2;
          const inside = dv > rivetInset * 0.6;
          const d = Math.hypot(ex, along) / rivetR;
          if (inside && d < 1) rivet = Math.sqrt(1 - d * d) * 0.35;
        }
        const w = wear[x + y * size];
        const i = x + y * size;
        toneAt[i] = tone;
        wearAt[i] = w;
        height[i] = panel * (1 + (tone - 0.5) * 0.12 + w * 0.03) + rivet;
      }
    }
    return bakeMaps(
      THREE,
      size,
      height,
      { strength: size / 90, occlusion: 3, aoRadius: Math.round(size / 100) },
      (i, cavity) =>
        Math.min(1, 0.9 + toneAt[i] * 0.06 + wearAt[i] * 0.06 + cavity * 1.5)
    );
  });
}

/**
 * Warden plate: four bands around v (one per facet of the diamond
 * cross-section), three segments along u, each with a seeded runic glyph cut
 * as grooves. Mapped on the segment's UVs.
 */
export function bakePlateMaps(THREE, seed, size = 256) {
  return cached('plate', seed, size, () => {
    const random = createSeededRandom(seed);
    const grain = grainField(random, size, 1);
    const segments = 3;
    const bands = 4;
    const cellW = size / segments;
    const cellH = size / bands;
    // Glyph strokes on a 3×3 node grid in the cell's middle.
    const node = (k) => [0.3 + (k % 3) * 0.2, 0.28 + Math.floor(k / 3) * 0.22];
    const glyphs = Array.from({ length: segments * bands }, () => {
      const strokes = [];
      let at = Math.floor(random() * 9);
      const count = 3 + Math.floor(random() * 3);
      for (let s = 0; s < count; s += 1) {
        const ax = at % 3;
        const ay = Math.floor(at / 3);
        const bx = Math.max(0, Math.min(2, ax + Math.floor(random() * 3) - 1));
        const by = Math.max(0, Math.min(2, ay + Math.floor(random() * 3) - 1));
        const to = bx + by * 3;
        if (to !== at) strokes.push([node(at), node(to)]);
        at = to;
      }
      return strokes;
    });
    const groove = size / 200;
    const edge = size / 85;
    const height = new Float32Array(size * size);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const cell = Math.floor(x / cellW) + Math.floor(y / cellH) * segments;
        const lx = (x + 0.5) % cellW;
        const ly = (y + 0.5) % cellH;
        const border = Math.min(lx, cellW - lx, ly, cellH - ly);
        let h = smoothstep(1, 1 + edge, border);
        let d = Infinity;
        for (const [[ax, ay], [bx, by]] of glyphs[cell]) {
          const px = lx - ax * cellW;
          const py = ly - ay * cellH;
          const sx = (bx - ax) * cellW;
          const sy = (by - ay) * cellH;
          const t = Math.max(
            0,
            Math.min(1, (px * sx + py * sy) / (sx * sx + sy * sy))
          );
          d = Math.min(d, Math.hypot(px - sx * t, py - sy * t));
        }
        h -= 0.6 * (1 - smoothstep(groove * 0.6, groove * 1.8, d));
        h += grain[x + y * size] * 0.025;
        height[x + y * size] = h;
      }
    }
    return bakeMaps(
      THREE,
      size,
      height,
      { strength: size / 80, occlusion: 3, aoRadius: Math.round(size / 90) },
      (i, cavity) => Math.min(1, 0.84 + cavity * 1.2)
    );
  });
}

/**
 * A planet's night side (places/quarantineGrid.js), equirectangular: u the
 * longitude, v the latitude, `size` × size/2. R: the ground's albedo (dark
 * basins, paler highlands); G: dead cities, specks along the coasts; B: the
 * glow of one great crack, a wandering great circle round most of the globe.
 * The relief is sampled on the sphere (no seam), baked at a quarter size and
 * read bilinear: it is smooth, and the bake runs as the game loads.
 */
export function bakePlanetMap(THREE, seed, size = 256) {
  return cached('planet', seed, size, () => {
    const W = size;
    const H = size / 2;
    const salt = Math.floor(createSeededRandom(seed)() * 2147483647);
    const relief = new SimplexNoise(createSeededRandom(seed + 1));
    const cw = W / 4;
    const ch = H / 4;
    const coarse = new Float32Array(cw * ch);
    const dir = (u, v) => {
      const lat = (v - 0.5) * Math.PI;
      const lon = u * Math.PI * 2 - Math.PI;
      return [
        Math.cos(lat) * Math.cos(lon),
        Math.sin(lat),
        Math.cos(lat) * Math.sin(lon),
      ];
    };
    for (let j = 0; j < ch; j += 1) {
      for (let i = 0; i < cw; i += 1) {
        const [x, y, z] = dir((i + 0.5) / cw, (j + 0.5) / ch);
        coarse[i + j * cw] = relief.fbm(x * 1.6 + 3, y * 1.6, z * 1.6, 3);
      }
    }
    // the crack's great circle (its pole a, its plane b, c) and its gap
    const [a0, a1, a2] = normalize([0.9, 0.25, 0.35]);
    const [b0, b1, b2] = normalize([0, -a2, a1]);
    const c0 = a1 * b2 - a2 * b1;
    const c1 = a2 * b0 - a0 * b2;
    const c2 = a0 * b1 - a1 * b0;
    const reach = 5.6;
    // per column: the longitude's cos/sin and where it reads the coarse
    // relief (bilinear, wrapping round the globe)
    const cosLon = new Float32Array(W);
    const sinLon = new Float32Array(W);
    const left = new Int32Array(W);
    const right = new Int32Array(W);
    const share = new Float32Array(W);
    for (let x = 0; x < W; x += 1) {
      const lon = ((x + 0.5) / W) * Math.PI * 2 - Math.PI;
      cosLon[x] = Math.cos(lon);
      sinLon[x] = Math.sin(lon);
      const fx = (x + 0.5) / 4 - 0.5;
      const ix = Math.floor(fx);
      left[x] = wrap(ix, cw);
      right[x] = wrap(ix + 1, cw);
      share[x] = fx - ix;
    }
    const row = new Float32Array(cw);
    const data = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y += 1) {
      const lat = ((y + 0.5) / H - 0.5) * Math.PI;
      const cosLat = Math.cos(lat);
      const py = Math.sin(lat);
      const polar = Math.abs(py) > 0.8;
      const fy = Math.max(0, Math.min(ch - 1, (y + 0.5) / 4 - 0.5));
      const iy = Math.min(ch - 2, Math.floor(fy));
      const ty = fy - iy;
      for (let i = 0; i < cw; i += 1) {
        row[i] =
          coarse[i + iy * cw] * (1 - ty) + coarse[i + (iy + 1) * cw] * ty;
      }
      for (let x = 0; x < W; x += 1) {
        const px = cosLat * cosLon[x];
        const pz = cosLat * sinLon[x];
        const l = row[left[x]] * (1 - share[x]) + row[right[x]] * share[x];
        // white grain from an integer hash of the texel (a seeded random
        // per texel cost more than the rest of the bake)
        let h =
          Math.imul(x + 1, 374761393) + Math.imul(y + 1, 668265263) + salt;
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        const grain = ((h ^ (h >>> 16)) >>> 0) / 4294967296;
        const albedo =
          0.35 + 0.65 * smoothstep(-0.15, 0.3, l) * (0.82 + 0.18 * grain);
        // cities: the brightest specks of grain, only on the coasts
        let city = 0;
        if (!polar && grain > 0.84 && Math.abs(l - 0.05) < 0.25) {
          city =
            Math.exp(-(((l - 0.05) / 0.1) ** 2)) *
            smoothstep(0.84, 0.97, grain);
        }
        // the crack: only texels near its circle carry any glow
        const pole = px * a0 + py * a1 + pz * a2;
        let glow = 0;
        if (pole < 0.3 && pole > -0.3) {
          let t = Math.atan2(
            px * c0 + py * c1 + pz * c2,
            px * b0 + py * b1 + pz * b2
          );
          if (t < 0) t += Math.PI * 2;
          const off = pole - 0.06 * Math.sin(t * 9) - 0.03 * Math.sin(t * 23);
          const along =
            smoothstep(0, 0.08, t) * smoothstep(reach, reach - 0.08, t);
          const o2 = off * off;
          glow =
            along * (Math.exp(-o2 / 0.0009) + 0.25 * Math.exp(-o2 / 0.012));
        }
        const o = (x + y * W) * 4;
        data[o] = 255 * albedo + 0.5;
        data[o + 1] = 255 * Math.min(1, city) + 0.5;
        data[o + 2] = 255 * Math.min(1, glow) + 0.5;
        data[o + 3] = 255;
      }
    }
    return dataTexture(THREE, data, W, H);
  });
}

/**
 * A star's surface (places/theCrucible.js), tileable: granulation — bright
 * cells, darker lanes between them — and a few dark spot groups. The shader
 * reads it twice, at two scales drifting apart, so the cells seem to boil.
 */
export function bakeStarMap(THREE, seed, size = 128) {
  return cached('star', seed, size, () => {
    const lanes = cellular(createSeededRandom(seed), 18);
    const shade = new Float32Array(size * size);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const k = smoothstep(0, 1, lanes(x / size, y / size) * 2.2);
        shade[x + y * size] = 0.72 + 0.28 * k;
      }
    }
    // spot groups (u, v, radius), each darkening only its own neighbourhood
    const spots = [
      [0.3, 0.62, 0.03],
      [0.34, 0.6, 0.018],
      [0.27, 0.65, 0.014],
      [0.71, 0.28, 0.022],
      [0.74, 0.31, 0.012],
    ];
    for (const [sx, sy, r] of spots) {
      const reach = Math.ceil(r * 2.2 * size);
      for (let y = -reach; y <= reach; y += 1) {
        for (let x = -reach; x <= reach; x += 1) {
          const d = Math.hypot(x, y) / (r * size);
          if (d >= 2.2) continue;
          const i =
            wrap(Math.round(sx * size) + x, size) +
            wrap(Math.round(sy * size) + y, size) * size;
          shade[i] *=
            1 -
            0.85 * Math.exp(-d * d * 1.2) -
            0.25 * Math.exp(-((d / 2) ** 2));
        }
      }
    }
    const data = new Uint8Array(size * size * 4);
    for (let i = 0; i < shade.length; i += 1) {
      const g = Math.round(255 * Math.max(0, shade[i]));
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = g;
      data[i * 4 + 3] = 255;
    }
    return dataTexture(THREE, data, size);
  });
}
