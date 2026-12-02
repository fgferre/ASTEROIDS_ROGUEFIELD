// The broken Ring's lit material, one for every chunk and level of detail.
// The vertex colour carries (tone, idle light, wake light) per piece, not a
// colour; a tone past half the rim bevels' (RING_LOOK.edge) is a bevel,
// which dims toward `edgeClose` as the camera comes close. The haze and the
// lights go on after the tone map, like the nebula they sit in; the wake
// runs along the arc from the break. A `plated` one (the BrokenRing's) also
// wears the plating close up (ringShape.js RING_PLATE): the maps a set's
// matte reads (places/kit.js), paint where the map keeps it and bare steel
// where it is gone, its relief on the normal; past RING_PLATE.near[1], and
// on one not plated anywhere, it skips all of it.

import { neutralSurface } from '../places/surfaces.js';
import { colorOf } from '../batches.js';
import { SHINE } from '../hullModel.js';
import { writeOwnAlpha } from '../ownAlpha.js';
import { RING, RING_LOOK, RING_PLATE } from './ringShape.js';

// The victory epilogue's "wake" (FieldBackdrop.setWake): the seams, conduits,
// windows and running lights light up to this along the arc, bright enough
// to bloom.
const RING_WAKE_COLOR = '#9a8cff';
const RING_WAKE_GAIN = 2.4;

const RING_VERTEX_HEAD = `
uniform vec2 uArc;
uniform vec3 uShade;
uniform vec4 uEdgeFade;
uniform float uHazeDepth;
uniform float uWake;
varying float vRingShade;
varying float vRingHaze;
varying float vRingWoken;
varying float vRingTone;`;
const RING_VERTEX = `
vec4 ringWorld = modelMatrix * vec4(transformed, 1.0);
float ringAlong = (uArc.x - atan(transformed.z, transformed.x)) / uArc.y;
vRingWoken = uWake * smoothstep(0.0, 0.06, uWake * 1.06 - ringAlong);
vRingShade = mix(uShade.z, 1.0, smoothstep(uShade.x, uShade.y, transformed.y));
float ringReach = distance(ringWorld.xyz, cameraPosition);
vRingTone = color.r > uEdgeFade.z
  ? mix(uEdgeFade.w, color.r, smoothstep(uEdgeFade.x, uEdgeFade.y, ringReach))
  : color.r;
float ringBelow = clamp(-ringWorld.y / max(cameraPosition.y - ringWorld.y, 1.0),
  0.0, 1.0);
vRingHaze = 1.0 - exp(-ringReach * ringBelow / uHazeDepth);`;
const RING_FRAGMENT_HEAD = `
uniform vec3 uHaze;
uniform vec3 uIdle;
uniform vec3 uWakeColor;
uniform float uSpill;
varying float vRingShade;
varying float vRingHaze;
varying float vRingWoken;
varying float vRingTone;`;
const RING_FRAGMENT = `
gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, vRingHaze)
  + (uIdle * vColor.g + uWakeColor * (vColor.b * vRingWoken))
  * (1.0 - 0.6 * vRingHaze);`;

// The plating: each face laid in the Ring's own frame (along the arc s, out
// r, up y; Ring units), on the plane of the two it spans — a top on (s, r),
// a face out or in on (s, y), a face along the arc on (r, y); on the paint
// before the piece's tone and shade, so every block keeps its tone. Two
// sizes of it by the camera's distance in Ring units (its distance over the
// Ring's scale, so a Ring laid bigger reads the same): fine panels close,
// hull plates as far as the Ring is seen, each from its own distance. A
// bevel keeps most of its paint (its rust would be the brightest thing),
// and a piece with a light (lamp, window, seam, pipe) none of it. The maps
// are read with the frame's derivatives taken before any branch, and the
// relief's frame comes from how the map runs across the screen (as the
// sets' matte does).
const PLATE_VERTEX_HEAD = `
uniform vec4 uPlate;
varying vec3 vRingAt;
varying vec3 vRingFacing;
varying vec2 vRingPlated;`;
const PLATE_VERTEX = `
float ringPhi = atan(transformed.z, transformed.x);
vec2 ringOut = vec2(cos(ringPhi), sin(ringPhi));
vRingAt = vec3((uArc.x - ringPhi) * ${RING.radius.toFixed(1)},
  length(transformed.xz) - ${RING.radius.toFixed(1)}, transformed.y);
vRingFacing = abs(vec3(dot(objectNormal.xz, vec2(ringOut.y, -ringOut.x)),
  dot(objectNormal.xz, ringOut), objectNormal.y));
float ringUnits = ringReach / length(modelMatrix[0].xyz);
vRingPlated = color.g + color.b > 0.0
  ? vec2(0.0)
  : vec2(1.0 - smoothstep(uPlate.x, uPlate.y, ringUnits),
      1.0 - smoothstep(uPlate.z, uPlate.w, ringUnits));`;
const PLATE_FRAGMENT_HEAD = `
uniform vec4 uPlate;
uniform vec4 uEdgeFade;
uniform vec4 uPlateLook;
uniform float uPlateRelief;
uniform sampler2D uPlateMap;
uniform sampler2D uPlateNormal;
varying vec3 vRingAt;
varying vec3 vRingFacing;
varying vec2 vRingPlated;`;
const PLATE_PAINT = `
vec3 ringFacing = vRingFacing;
vec2 ringPlateAt = ringFacing.z >= max(ringFacing.x, ringFacing.y)
  ? vRingAt.xy
  : ringFacing.y >= ringFacing.x ? vRingAt.xz : vRingAt.yz;
vec2 ringFineUv = ringPlateAt / uPlateLook.x;
vec2 ringFineDx = dFdx(ringFineUv);
vec2 ringFineDy = dFdy(ringFineUv);
float ringCoarse = uPlateLook.x / uPlateLook.y;
vec2 ringCoarseUv = ringFineUv * ringCoarse + 0.37;
vec2 ringCoarseDx = ringFineDx * ringCoarse;
vec2 ringCoarseDy = ringFineDy * ringCoarse;
float ringBevel = vColor.r > uEdgeFade.z ? uPlateLook.w : 1.0;
if (vRingPlated.y > 0.0) {
  vec4 ringTexel = textureGrad(uPlateMap, ringCoarseUv, ringCoarseDx,
    ringCoarseDy);
  if (vRingPlated.x > 0.0) {
    ringTexel = mix(ringTexel, textureGrad(uPlateMap, ringFineUv, ringFineDx,
      ringFineDy), vRingPlated.x);
  }
  vec3 ringPaint = diffuseColor.rgb;
  float ringBare = ringBevel * min(1.0,
    dot(ringPaint, vec3(0.2126, 0.7152, 0.0722)) / 0.018);
  float ringKept = mix(1.0, ringTexel.a, ringBevel);
  diffuseColor.rgb = mix(ringPaint,
    (ringPaint * ringKept + ringTexel.rgb * ringBare)
      * mix(1.0, uPlateLook.z, vRingPlated.x),
    vRingPlated.y);
}`;
const PLATE_RELIEF = `
#include <normal_fragment_maps>
vec3 ringAtDx = dFdx(-vViewPosition);
vec3 ringAtDy = dFdy(-vViewPosition);
if (vRingPlated.y > 0.0) {
  vec3 ringBump = textureGrad(uPlateNormal, ringCoarseUv, ringCoarseDx,
    ringCoarseDy).xyz * 2.0 - 1.0;
  if (vRingPlated.x > 0.0) {
    ringBump = mix(ringBump, textureGrad(uPlateNormal, ringFineUv, ringFineDx,
      ringFineDy).xyz * 2.0 - 1.0, vRingPlated.x);
  }
  ringBump.xy *= uPlateRelief * vRingPlated.y;
  vec3 ringQ1 = cross(ringAtDy, normal);
  vec3 ringQ0 = cross(normal, ringAtDx);
  vec3 ringT = ringQ1 * ringFineDx.x + ringQ0 * ringFineDy.x;
  vec3 ringB = ringQ1 * ringFineDx.y + ringQ0 * ringFineDy.y;
  float ringDet = max(dot(ringT, ringT), dot(ringB, ringB));
  float ringScale = ringDet == 0.0 ? 0.0 : inversesqrt(ringDet);
  normal = normalize(mat3(ringT * ringScale, ringB * ringScale, normal)
    * ringBump);
}`;

export function ringMaterial(THREE, plated = false) {
  const { map, normalMap } = neutralSurface(THREE);
  const uniforms = {
    uArc: { value: new THREE.Vector2(RING.stump, RING.stump - RING.far) },
    uShade: { value: new THREE.Vector3(-RING.hull, RING.rim, RING_LOOK.low) },
    uEdgeFade: {
      value: new THREE.Vector4(
        ...RING_LOOK.edgeFade,
        RING_LOOK.edge / 2,
        RING_LOOK.edgeClose
      ),
    },
    uHazeDepth: { value: RING_LOOK.hazeDepth },
    uHaze: { value: new THREE.Color() },
    uIdle: {
      value: colorOf(THREE, RING_LOOK.idleColor).multiplyScalar(RING_LOOK.idle),
    },
    uWakeColor: {
      value: colorOf(THREE, RING_WAKE_COLOR).multiplyScalar(RING_WAKE_GAIN),
    },
    uSpill: { value: RING_LOOK.spill },
    uWake: { value: 0 },
    // Not plated: gates no distance opens (smoothstep(−2, −1, d ≥ 0) = 1).
    uPlate: {
      value: new THREE.Vector4(
        ...(plated ? [...RING_PLATE.near, ...RING_PLATE.far] : [-2, -1, -2, -1])
      ),
    },
    uPlateLook: {
      value: new THREE.Vector4(
        RING_PLATE.tile,
        RING_PLATE.plates,
        RING_PLATE.tone,
        RING_PLATE.bevel
      ),
    },
    uPlateRelief: { value: RING_PLATE.relief },
    uPlateMap: { value: map },
    uPlateNormal: { value: normalMap },
  };
  const material = new THREE.MeshStandardMaterial({
    color: colorOf(THREE, RING_LOOK.albedo),
    ...SHINE.worn,
    vertexColors: true,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>${RING_VERTEX_HEAD}${PLATE_VERTEX_HEAD}`
      )
      .replace(
        '#include <fog_vertex>',
        `#include <fog_vertex>${RING_VERTEX}${PLATE_VERTEX}`
      );
    shader.fragmentShader = writeOwnAlpha(THREE, shader.fragmentShader)
      .replace(
        '#include <common>',
        `#include <common>${RING_FRAGMENT_HEAD}${PLATE_FRAGMENT_HEAD}`
      )
      .replace(
        '#include <color_fragment>',
        `${PLATE_PAINT}
diffuseColor.rgb *= vRingTone * vRingShade;`
      )
      .replace('#include <normal_fragment_maps>', PLATE_RELIEF)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * uWakeColor * (uSpill * vRingWoken);`
      )
      .replace(
        '#include <fog_fragment>',
        `#include <fog_fragment>${RING_FRAGMENT}`
      );
  };
  // One program for every Ring material, plated or not: a set's Ring
  // (places/wardensReach.js) draws with the one built at load.
  material.customProgramCacheKey = () => 'broken-ring';
  return { material, uniforms };
}
