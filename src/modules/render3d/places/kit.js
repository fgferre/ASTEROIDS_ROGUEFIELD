// The tools a place's backdrop set (places/index.js) is built with: parts
// placed by any transform and merged into one static mesh per material, in
// the four materials every set shares the look of — `matte` (lit by the
// field's lights, the hard surfaces), `lamp` (unlit and opaque, a surface
// that glows from inside: a dark planet), `gem` (cut crystal: a saturated
// body lit from inside, glints off its facets) and `glow` (added light:
// running lights, cracks, a star) — all sinking into the place's haze with
// their depth under the field, as the broken Ring does (ring/ringMaterial.js),
// so the far shapes sit low in contrast behind the play. Seen through the
// arena (the view ray crossing the field, whatever its size) a set may sink
// further, to `under` of its contrast, so it never competes with the play
// there.
// A part is kept as its geometry and placement and only copied out where
// its mesh is merged, so a set built in slices (placeSets.js) can hold its
// merges back (`defer`) and do them a part at a time (`settle`).
//
// HOW A SET TAKES LIGHT (the recipe, 30/11: "com esse olho do diretor de
// fotografia", one recipe for every set). The sector's star leads, the lamps
// accent; nothing here adds a three.js light, a draw, a pass or a shadow map.
// It is baked when a set settles (deferred sets only: placeSets.make), per
// layer (the meshes under one layer object share its space), into vertex
// attributes of the `matte` mesh, and read by the one `place-matte` program:
//  - the star: each matte face is cut finer (`SCULPT.grain` of the layer's
//    size, finer where a shadow edge crosses it) and each corner asks whether
//    the key (renderSetup keyDirection, fixed) reaches it past the layer's
//    other matte parts: raised parts throw real shadows. A corner hemmed in by
//    parts darkens (contact: grooves, the foot of a tower). A face the key
//    does not reach sinks toward a dark shade of the haze, not toward black;
//    edges that face the key carry a thin, restrained bright line.
//  - the lamps: a set DECLARES a light source on a part with
//    `kit.light(part, { reach, aim, cone, lift, strength, strip, blocks })`
//    (or through pieces.js lightPoint, which also builds the fixture): the
//    part is the emitter (its colour is the light's colour, its mesh's
//    material colour the light's live gain: dim it, switch it off, and the
//    light on the metal follows); `reach` world units; `aim` [x, y, z] in the
//    set's frame at declaration (default straight down), `cone` the cosine of
//    its half angle (default -0.35: the whole half space under it and more);
//    `lift` how far above the emitter it shines from (default reach/4, so a
//    lamp sitting on a deck still lays a pool on it); `strip: true` makes it
//    a line along the part's own x axis (a seam, a crack, a slot of molten
//    metal), `strip: <length>` a line that long centred on it (a whole row
//    of dashes declared once, on its middle dash); `blocks: false` lets it
//    pass through everything; `housing` adds matte parts around it.
//    Kinds and how to say them: a lamp or beacon is lightPoint (fixture
//    included); a row of dashes or running lights along a hull, one strip;
//    a seam or crack, a strip per straight run (crack()'s pieces); a broad
//    glow (a vent, molten metal) a point with a big reach and a low lift; a
//    near star is the key's job, not a lamp's.
//    What blocks it: every matte part of its layer (the parts that hold the
//    emitter and its own housing never do). What the set gets back: nothing
//    to manage; the faces in reach of a light take it, falling off,
//    stopping at faces turned away, cut by the plates' own seams and lined
//    by panel lines, shadowed by what stands in the way.
//  - frames: the meshes under one parent are one frame, baked in its own
//    space for the key as that frame rests when the set settles (a layer
//    turned at rest gets its star right for its turn). A lamp lights, and is
//    blocked by, only the matte of its own frame; its housing joins that
//    frame's matte. Posed off its rest (a journey) a frame drops its baked
//    star as the key, seen from it, moves away; a frame its set moves inside
//    its layer (the Crucible's arcs, the Warden's disc, the Gate's lock)
//    takes the star live from its first move, for good, so it never pulses
//    (lighting.js SCULPT `turned`, `live`). Live, a frame loses only its cast
//    shadows and lit edges: the key's strength and the shade stay its
//    baked neighbours'.
//  - limits: one light per triangle (the bake cuts faces where two meet, the
//    stronger wins); up to `LAMP.channels` glow materials may own lights per
//    set, up to 254 frames; every part is taken as convex for its own
//    shadow; meshes are taken as placed at their parent's origin; a mesh made
//    at once (not deferred: a set's `detail()`, the Crucible's slip) takes
//    no light and no cast shadow.
//
// WHAT A SET IS MADE OF (30/11: "texturas, materiais, detalhes"). Three
// moves, on top of the light, none of them a draw, a pass or a program:
//  - surface: `kit.surface(family, { tile })` dresses the set's matte in a
//    family of baked maps (surfaces.js SURFACES: 'plating', worn paint over
//    steel, the Wake's bake): each part put after it carries the maps on
//    every face, in its own axes, `tile` set units a repeat (call it again
//    before parts of another size); the paint is the part's colour, the
//    bare steel and rust the map's. A set that never calls it is drawn as
//    before. A new family (stone, worn copper) is a bake and a name there;
//    one with a `grain` ('stone') lays its bands as planes through the part.
//  - parts: pieces.js's fittings (panels, hatch, vent, pipeRun, deckBox,
//    cargoFrame, ribCage, antenna, hazardBand; ringBand's `dress`) are
//    matte parts like any other, so the bake shades, edges and shadows them;
//    give them a random stream of the set's own, not kit.random.
//  - paint: a few aged colours in the parts' colours (faded hazard orange,
//    dull container reds, darker bays, lighter worn trims), kept in the
//    set's narrow dark range.

import { field } from '../../../core/field.js';
import { drain } from '../../../core/seededMathRandom.js';
import { createSeededRandom } from '../asteroidMesh.js';
import { colorOf } from '../batches.js';
import { SHINE } from '../hullModel.js';
import { mergeStaticSteps } from '../mergeStatic.js';
import { writeOwnAlpha } from '../ownAlpha.js';
import {
  GLSL_SIZE,
  LAMP,
  SCULPT,
  SCULPT_ATTRIBUTES,
  lightLayers,
  lightTable,
  mergeSculpted,
  placed,
  sculpt,
  turnFrames,
} from './lighting.js';
import { layOf, neutralSurface, reliefOf, surfaceMaps } from './surfaces.js';

// The hard surfaces' finish is worn metal and stone (hullModel.js SHINE: a
// set seen under the haze shows no finer shine); a glow loses `glowHaze`
// of its light where the haze is full.
// A gem (his pick B on cenario-3, 21/11): its own light kept under the
// tone curve's knee, so it stays a saturated colour and never washes white —
// `base` of its vertex colour, plus `face` more where a facet faces the eye
// (light seen through it, sharpened by `facePow`); a `rim` of cyan where the
// surface turns away (`rimPow`); `body` of the field's light on it, `diffuse`
// of that kept, its glints (`finish`, sharper than SHINE.crystal) capped at `cap` (direct,
// reflected): white only in those small glints. It sinks `haze` as far into
// the place's haze, and under the arena it darkens to `under` instead of
// fading into the haze, so the field reads over it.
const GEM = {
  base: 0.22,
  face: 0.5,
  facePow: 3,
  rim: [0.1, 0.62, 1],
  rimK: 0.45,
  rimPow: 2.5,
  body: 0.12,
  diffuse: 0.4,
  finish: { metalness: 0.05, roughness: 0.16, envMapIntensity: 2.4 },
  cap: [1.6, 0.4],
  haze: 0.35,
  under: 0.42,
};
const GLOW_HAZE = 0.55;
// How long a set shown plain takes to ease its baked light on (ms).
const SETTLE_MS = 600;
// The soft edge (inside, outside), in world units, over which the arena's
// dimming fades, and the field's half extents as they are when a frame
// uploads them (core/field.js: a stage may fly a field of another size).
const FIELD_EDGE = [40, 120];
const fieldHalf = [0, 0];
const uFieldHalf = {
  get value() {
    fieldHalf[0] = field.halfWidth;
    fieldHalf[1] = field.halfHeight;
    return fieldHalf;
  },
};

const VERTEX_HEAD = `
uniform float uHazeDepth;
uniform float uUnder;
uniform vec2 uFieldHalf;
varying float vPlaceHaze;
varying float vPlaceUnder;`;
const VERTEX = `
vec4 placeWorld = modelMatrix * vec4(transformed, 1.0);
float placeReach = distance(placeWorld.xyz, cameraPosition);
float placeBelow = clamp(-placeWorld.y / max(cameraPosition.y - placeWorld.y, 1.0),
  0.0, 1.0);
vPlaceHaze = 1.0 - exp(-placeReach * placeBelow / uHazeDepth);
vec2 placeOn = cameraPosition.xz + (placeWorld.xz - cameraPosition.xz)
  * cameraPosition.y / max(cameraPosition.y - placeWorld.y, 1.0);
vec2 placeIn = 1.0 - smoothstep(
  uFieldHalf - ${FIELD_EDGE[0]}.0, uFieldHalf + ${FIELD_EDGE[1]}.0,
  abs(placeOn));
vPlaceUnder = mix(1.0, uUnder, placeIn.x * placeIn.y);`;
const FRAGMENT_HEAD = `
uniform vec3 uHaze;
uniform float uGlowHaze;
varying float vPlaceHaze;
varying float vPlaceUnder;`;
const SURFACE = `
gl_FragColor.rgb = mix(uHaze, mix(gl_FragColor.rgb, uHaze, vPlaceHaze),
  vPlaceUnder);`;
const LIGHT = `
gl_FragColor.rgb *= (1.0 - uGlowHaze * vPlaceHaze) * vPlaceUnder;`;
const GEM_GLOW = `
float gemFacing = clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0);
totalEmissiveRadiance += vColor.rgb * (${GEM.base.toFixed(2)}
    + ${GEM.face.toFixed(2)} * pow(gemFacing, ${GEM.facePow.toFixed(1)}))
  + vec3(${GEM.rim.map((v) => v.toFixed(2)).join(', ')}) * ${GEM.rimK.toFixed(2)}
    * pow(1.0 - gemFacing, ${GEM.rimPow.toFixed(1)});`;
const GEM_CAP = `
reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(${GEM.cap[0].toFixed(2)}));
reflectedLight.indirectSpecular = min(reflectedLight.indirectSpecular, vec3(${GEM.cap[1].toFixed(2)}));
reflectedLight.directDiffuse *= ${GEM.diffuse.toFixed(2)};`;
const f = (v) => v.toFixed(4);
const MATTE_VERTEX_HEAD = `
uniform highp sampler2D uLights;
uniform float uSettle;
${Object.entries(SCULPT_ATTRIBUTES)
  .map(([name, [size]]) => `attribute ${GLSL_SIZE[size]} ${name};`)
  .join('\n')}
flat varying vec4 vLight;
flat varying vec4 vLightAim;
flat varying vec4 vLightTint;
varying vec4 vShade;
varying vec4 vEdgeA;
varying vec4 vEdgeB;
varying vec2 vSurface;
varying float vPlaceIn;`;
// A triangle's light is one row (flat: never a neighbour's, read off an
// interpolated index). Its reach and the panel places go from the set's
// units to the view's with the model's scale.
const MATTE_VERTEX = `
float placeSize = length(modelMatrix[0].xyz);
vLight = vec4(0.0);
vLightAim = vec4(0.0, -1.0, 0.0, -1.0);
vLightTint = vec4(0.0);
if (aLightIndex > 0.5) {
  int placeRow = int(aLightIndex - 0.5);
  vec4 placeAt = texelFetch(uLights, ivec2(0, placeRow), 0);
  vec4 placeAimAt = texelFetch(uLights, ivec2(1, placeRow), 0);
  vLight = vec4((modelViewMatrix * vec4(placeAt.xyz, 1.0)).xyz,
    placeAt.w * placeSize);
  vec3 placeAim = (modelViewMatrix * vec4(placeAimAt.xyz, 0.0)).xyz;
  vLightAim = vec4(placeAimAt.w > 1.5 ? placeAim : normalize(placeAim),
    placeAimAt.w);
  vLightTint = texelFetch(uLights, ivec2(2, placeRow), 0);
}
// How far its frame has turned off its baked star (lighting.js
// turnFrames): what depends on the star's baked direction goes (its cast
// shadow, the lit edges); its strength, the ambient and the shadow-side sink
// stay, so a live part keeps its baked neighbour's tone.
float placeTurned = 0.0;
int placeFrame = int(aShade.w * 255.0 + 0.5);
if (placeFrame > 0) {
  placeTurned = texelFetch(uLights, ivec2(3, placeFrame - 1), 0).x;
}
vShade = vec4(mix(aShade.x, 1.0, placeTurned), aShade.yz, 0.0);
vEdgeA = vec4(aEdge, aPanel.x * placeSize);
vEdgeB = vec4(aEdgeLit.xyz * (1.0 - placeTurned), aPanel.y * placeSize);
vSurface = aSurface;
vPlaceIn = placeIn.x * placeIn.y;
// a set shown plain while its bake ran eases its baked light in (kit.settle)
if (uSettle < 1.0) {
  vShade = mix(vec4(1.0, 1.0, 0.0, 0.0), vShade, uSettle);
  vEdgeB.xyz *= uSettle;
}`;
const MATTE_FRAGMENT_HEAD = `
uniform float uLightGain[${LAMP.channels}];
uniform sampler2D uSurfaceMap;
uniform sampler2D uSurfaceNormal;
uniform vec3 uSurface;
uniform float uSettle;
flat varying vec4 vLight;
flat varying vec4 vLightAim;
flat varying vec4 vLightTint;
varying vec4 vShade;
varying vec4 vEdgeA;
varying vec4 vEdgeB;
varying vec2 vSurface;
varying float vPlaceIn;
// A face's frame on its surface maps, from how they run across the screen
// (three's getTangentFrame, for maps this program reads itself).
mat3 placeSurfaceFrame(vec3 at, vec3 n, vec2 uv) {
  vec3 q0 = dFdx(at);
  vec3 q1 = dFdy(at);
  vec2 st0 = dFdx(uv);
  vec2 st1 = dFdy(uv);
  vec3 q1perp = cross(q1, n);
  vec3 q0perp = cross(n, q0);
  vec3 t = q1perp * st0.x + q0perp * st1.x;
  vec3 b = q1perp * st0.y + q0perp * st1.y;
  float det = max(dot(t, t), dot(b, b));
  float scale = det == 0.0 ? 0.0 : inversesqrt(det);
  return mat3(t * scale, b * scale, n);
}`;
// The set's surface (surfaces.js): the paint `placePaint` (the vertex
// colour) as much as the map's alpha keeps of it, and the bare steel's own
// colour the map adds where it is gone — dimmed on a part painted darker
// than `BARE_PAINT` (linear luminance: the sets' steel grey), so a dark bay
// or the void under torn plating stays dark. Then wear where hands and
// water put it, from what the bake already carries: `WEAR.edge` of the way
// to worn steel (its paint `WEAR.lift` times as light, never under
// `WEAR.steel`) in a band a pixel or two wide along each part's real edges
// (aEdge, as the lit edges: none on a face too small to carry it), and
// grime pooled where parts hem a corner in (the bake's contact), darkening
// it toward `WEAR.grime`. Under the arena (vPlaceIn) all of it calms
// uSurface.z of the way to the map's own mean, so the play reads over it.
// Its relief on the normal, calmed alike. A set with no family (uSurface.x
// 0) skips it all: exactly the matte it was.
const BARE_PAINT = 0.018;
const WEAR = {
  edge: 0.6,
  lift: 1.9,
  steel: 0.045,
  grime: [0.5, 0.38, 0.3],
  pool: 0.7,
};
const MATTE_PAINT = `
#include <color_fragment>
vec3 placePaint = diffuseColor.rgb;
if (uSurface.x > 0.5 && vSurface.x > -1e3) {
  float placeCalm = uSurface.z * vPlaceIn;
  vec4 placeTexel = mix(texture2D(uSurfaceMap, vSurface),
    textureLod(uSurfaceMap, vSurface, 12.0), placeCalm);
  float placeBare = min(1.0,
    dot(placePaint, vec3(0.2126, 0.7152, 0.0722)) / ${f(BARE_PAINT)});
  diffuseColor.rgb = placePaint * placeTexel.a + placeTexel.rgb * placeBare;
  float placeNear = min(vEdgeA.x, min(vEdgeA.y, vEdgeA.z));
  vec3 placeSpans = mix(vEdgeA.xyz, vec3(0.0), step(5e3, vEdgeA.xyz));
  float placeFace = max(placeSpans.x, max(placeSpans.y, placeSpans.z))
    / max(fwidth(placeNear), 1e-4);
  float placeWorn = (1.0 - smoothstep(0.6, 2.2,
      placeNear / max(fwidth(placeNear), 1e-4)))
    * step(placeNear, 5e3) * smoothstep(8.0, 20.0, placeFace);
  diffuseColor.rgb = mix(diffuseColor.rgb,
    max(placePaint * ${f(WEAR.lift)}, vec3(${f(WEAR.steel)})),
    placeWorn * ${f(WEAR.edge)} * (1.0 - placeCalm));
  float placePool = clamp((1.0 - vShade.y) / ${f(1 - SCULPT.contact)}, 0.0, 1.0);
  diffuseColor.rgb *= mix(vec3(1.0),
    vec3(${WEAR.grime.map(f).join(', ')}),
    placePool * ${f(WEAR.pool)} * (1.0 - placeCalm));
  if (uSettle < 1.0) diffuseColor.rgb = mix(placePaint, diffuseColor.rgb, uSettle);
}`;
const MATTE_RELIEF = `
#include <normal_fragment_maps>
if (uSurface.y > 0.0 && vSurface.x > -1e3) {
  vec3 placeBump = texture2D(uSurfaceNormal, vSurface).xyz * 2.0 - 1.0;
  placeBump.xy *= uSurface.y * (1.0 - uSurface.z * vPlaceIn) * uSettle;
  normal = normalize(placeSurfaceFrame(-vViewPosition, normal, vSurface)
    * placeBump);
}`;
// The key (directional light 0: renderSetup adds it first and the shadowed
// light sorts first) reaches a fragment as far as the bake says.
const MATTE_KEY = `getDirectionalLightInfo( directionalLight, directLight );
		directLight.color *= UNROLLED_LOOP_INDEX == 0 ? vShade.x * ${f(SCULPT.keyGain)} : 1.0;`;
const MATTE_LIGHT = `
#if NUM_DIR_LIGHTS > 0
float placeKey = saturate(dot(geometryNormal, directionalLights[0].direction))
  * vShade.x;
vec3 placeKeyColor = directionalLights[0].color;
#else
float placeKey = 0.0;
vec3 placeKeyColor = vec3(0.0);
#endif
vec3 placeHue = uHaze / max(max(uHaze.r, uHaze.g), max(uHaze.b, 1e-3));
reflectedLight.indirectDiffuse *= vShade.y * ${f(SCULPT.ambient)}
  * mix(vec3(1.0), placeHue, ${f(SCULPT.ambientTint)});
reflectedLight.indirectSpecular *= vShade.y * mix(${f(SCULPT.sheenOut)}, 1.0, vShade.x);
reflectedLight.directDiffuse *= mix(1.0, vShade.y, 0.5);
vec3 placeEdgeAt = vEdgeA.xyz / max(fwidth(vEdgeA.xyz), vec3(1e-4));
vec3 placeEdges = (1.0 - smoothstep(0.3, 1.3, placeEdgeAt)) * vEdgeB.xyz;
float placeEdge = max(placeEdges.x, max(placeEdges.y, placeEdges.z));
// no line on a face too small on screen to carry one (a far band of plates
// would turn pale with them)
vec3 placeSpan = mix(vEdgeA.xyz, vec3(0.0), step(5e3, vEdgeA.xyz));
float placeWide = max(placeSpan.x, max(placeSpan.y, placeSpan.z))
  / max(max(fwidth(vEdgeA.x), max(fwidth(vEdgeA.y), fwidth(vEdgeA.z))), 1e-4);
placeEdge *= smoothstep(8.0, 20.0, placeWide);
reflectedLight.directSpecular += placeKeyColor * placeEdge * vShade.x
  * ${f(SCULPT.edge)};
if (vLight.w > 0.0) {
  vec3 placeSource = vLight.xyz;
  if (vLightAim.w > 1.5) {
    vec3 placeHalf = vLightAim.xyz;
    float placeT = clamp(dot(geometryPosition - vLight.xyz, placeHalf)
      / max(dot(placeHalf, placeHalf), 1e-4), -1.0, 1.0);
    placeSource = vLight.xyz + placeHalf * placeT;
  }
  vec3 placeTo = placeSource - geometryPosition;
  float placeD = length(placeTo);
  vec3 placeL = placeTo / max(placeD, 1e-3);
  float placeX = min(placeD / vLight.w, 1.0);
  float placeFall = (1.0 - placeX * placeX);
  placeFall = placeFall * placeFall / (1.0 + ${f(LAMP.core)} * placeX * placeX);
  // 1 where its pool peaks (the light table's fraction)
  float placeAt = fract(vLightTint.w);
  float placeTop = (1.0 - placeAt * placeAt);
  placeTop = placeTop * placeTop / (1.0 + ${f(LAMP.core)} * placeAt * placeAt);
  placeFall = min(placeFall / max(placeTop, 0.01), 1.5);
  float placeCone = vLightAim.w > 1.5 ? 1.0
    : smoothstep(vLightAim.w, vLightAim.w + 0.25, dot(-placeL, vLightAim.xyz));
  float placePanel = 1.0;
  if (vEdgeA.w >= 0.0) {
    vec2 placeUV = vec2(vEdgeA.w, vEdgeB.w) / (vLight.w * ${f(LAMP.panel)});
    vec2 placeLine = abs(fract(placeUV + 0.5) - 0.5) / max(fwidth(placeUV), vec2(1e-4));
    placePanel = mix(${f(LAMP.panelDark)}, 1.0,
      smoothstep(0.4, 1.4, min(placeLine.x, placeLine.y)));
  }
  // the pool's brightest, scaled (never clipped) under LAMP.peak, judged on
  // the paint alone (material.diffuseColor where a set wears no surface):
  // the surface's texels keep their shading in the pool
  vec3 placePeak = vLightTint.rgb * uLightGain[int(vLightTint.w)]
    * material.diffuseColor * ${f(LAMP.diffuse)};
  vec3 placeCap = vLightTint.rgb * uLightGain[int(vLightTint.w)]
    * placePaint * ${f(LAMP.diffuse)};
  float placeScale = min(1.0, ${f(LAMP.peak)}
    / max(max(placeCap.r, placeCap.g), max(placeCap.b, 1e-4)));
  float placeShape = placeFall * placeCone * vShade.z * placePanel;
  vec3 placeLamp = vLightTint.rgb * uLightGain[int(vLightTint.w)]
    * placeScale * placeShape;
  float placeN = saturate(dot(geometryNormal, placeL));
  vec3 placeH = normalize(placeL + geometryViewDir);
  reflectedLight.directDiffuse += placePeak * placeScale * placeShape * placeN;
  reflectedLight.directSpecular += placeLamp * placeN
    * pow(saturate(dot(geometryNormal, placeH)), ${f(LAMP.shininess)})
    * ${f(LAMP.specular)};
}`;
const MATTE_SURFACE = `
gl_FragColor.rgb *= mix(vec3(1.0), placeHue * ${f(SCULPT.shadeLevel)},
  (1.0 - smoothstep(0.0, 0.35, placeKey)) * ${f(SCULPT.shade)});`;
const GEM_SURFACE = `
gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, vPlaceHaze * ${GEM.haze.toFixed(2)})
  * mix(${GEM.under.toFixed(2)}, 1.0, vPlaceUnder);`;

// `source` with its one `target` replaced by `by`: a target that is not
// there (three's chunks changed) is an error, never a shader left unpatched.
function patch(source, target, by) {
  if (!source.includes(target)) {
    throw new Error(`place shader: no "${target}" to patch`);
  }
  return source.replace(target, by);
}

function hazed(THREE, material, uniforms, kind) {
  const matte = kind === 'matte';
  material.userData.placeKind = kind;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = patch(
      patch(
        shader.vertexShader,
        '#include <common>',
        `#include <common>${VERTEX_HEAD}${matte ? MATTE_VERTEX_HEAD : ''}`
      ),
      '#include <fog_vertex>',
      `#include <fog_vertex>${VERTEX}${matte ? MATTE_VERTEX : ''}`
    );
    let fragment = patch(
      writeOwnAlpha(THREE, shader.fragmentShader),
      '#include <common>',
      `#include <common>${FRAGMENT_HEAD}${matte ? MATTE_FRAGMENT_HEAD : ''}`
    );
    if (matte) {
      fragment = patch(
        patch(fragment, '#include <color_fragment>', MATTE_PAINT),
        '#include <normal_fragment_maps>',
        MATTE_RELIEF
      );
      fragment = patch(
        fragment,
        '#include <lights_fragment_begin>',
        patch(
          THREE.ShaderChunk.lights_fragment_begin,
          'getDirectionalLightInfo( directionalLight, directLight );',
          MATTE_KEY
        )
      );
    }
    if (kind === 'gem') {
      fragment = patch(
        fragment,
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>${GEM_GLOW}`
      );
    }
    if (kind === 'gem' || matte) {
      fragment = patch(
        fragment,
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>${matte ? MATTE_LIGHT : GEM_CAP}`
      );
    }
    shader.fragmentShader = patch(
      fragment,
      '#include <fog_fragment>',
      `#include <fog_fragment>${{ glow: LIGHT, gem: GEM_SURFACE, matte: MATTE_SURFACE + SURFACE }[kind] ?? SURFACE}`
    );
  };
  material.customProgramCacheKey = () => `place-${kind}`;
  return material;
}

function makeMaterial(THREE, kind, uniforms) {
  if (kind === 'matte') {
    return hazed(
      THREE,
      new THREE.MeshStandardMaterial({ vertexColors: true, ...SHINE.worn }),
      uniforms,
      kind
    );
  }
  if (kind === 'gem') {
    const { body, finish } = GEM;
    return hazed(
      THREE,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        color: new THREE.Color(body, body, body),
        ...finish,
      }),
      uniforms,
      kind
    );
  }
  if (kind === 'lamp') {
    return hazed(
      THREE,
      new THREE.MeshBasicMaterial({ vertexColors: true }),
      uniforms,
      kind
    );
  }
  return hazed(
    THREE,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
    uniforms,
    kind
  );
}

/**
 * A set's kit: `haze` is the place's haze colour (shared with the broken
 * Ring, updated in place), `hazeDepth` the depth at which 63% of a surface
 * has sunk into it, `under` its contrast seen through the arena (1: as
 * everywhere), `seed` its scatter.
 */
export function createPlaceKit(
  THREE,
  haze,
  { hazeDepth = 1300, under = 1, seed = 1 }
) {
  // The glow materials whose emitters light the matte, in channel order:
  // each one's colour is its lights' live gain.
  const channels = [];
  const gains = new Float32Array(LAMP.channels);
  // The kit's lights, a row each (lightTable), once its set has settled.
  let table = lightTable(THREE, []);
  // Its matte's frames (lightLayers'), each a row of the table.
  let frames = [];
  // Its surface family (kit.surface), the tile parts put now are laid at
  // (`lay`: with the family's grain, surfaces.js layOf), and the maps its
  // matte wears (neutral until the family is baked).
  let family = null;
  let tile = 0;
  let lay = 0;
  let surface = neutralSurface(THREE);
  const surfaceOn = new THREE.Vector3();
  // When its bake last laid its light on (kit.settle): it eases in over
  // SETTLE_MS from then, never before it is done.
  let settledAt = -Infinity;
  // The haze its materials sink into instead of the field's while `when()`
  // holds (kit.hazeWhile), or null.
  let hazeInstead = null;
  const insteadNow = () => Boolean(hazeInstead?.when());
  const uniforms = {
    // read as a frame draws the set: the field's haze, live, or the one
    // kit.hazeWhile gives while its moment lasts
    uHaze: {
      get value() {
        return insteadNow() ? hazeInstead.color : haze;
      },
    },
    uHazeDepth: {
      get value() {
        return insteadNow() ? hazeDepth * hazeInstead.depthScale : hazeDepth;
      },
    },
    uGlowHaze: { value: GLOW_HAZE },
    uUnder: { value: under },
    uFieldHalf,
    uLights: {
      // read as a frame draws the set: its frames' turns brought up to date
      get value() {
        turnFrames(frames, table, performance.now());
        return table;
      },
    },
    uSurfaceMap: {
      get value() {
        return surface.map;
      },
    },
    uSurfaceNormal: {
      get value() {
        return surface.normalMap;
      },
    },
    uSettle: {
      get value() {
        return Math.min(
          1,
          Math.max(0, (performance.now() - settledAt) / SETTLE_MS)
        );
      },
    },
    uSurface: {
      get value() {
        return surfaceOn.set(surface.on, reliefOf(surface), surface.calm);
      },
    },
    uLightGain: {
      get value() {
        for (let i = 0; i < channels.length; i += 1) {
          const { r, g, b } = channels[i].color;
          gains[i] = Math.max(r, g, b);
        }
        return gains;
      },
    },
  };
  const materials = new Map();
  // the merges held back (defer), or null: kit.mesh merges at once
  let held = null;
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const unit = {
    box: new THREE.BoxGeometry(1, 1, 1),
    octahedron: new THREE.OctahedronGeometry(1, 0),
    rock: new THREE.IcosahedronGeometry(1, 0),
    drum: (sides) => new THREE.CylinderGeometry(1, 1, 1, sides),
  };
  const kit = {
    THREE,
    haze,
    random: createSeededRandom(seed),
    materials,
    unit,
    tone: (css, k = 1) => colorOf(THREE, css).multiplyScalar(k),
    /**
     * While `when()` holds (asked as each frame draws), every material of
     * the set sinks into `color` (linear) over `depthScale` × its haze depth
     * instead of the field's haze; the field's again once it does not. The
     * programs stay the same: only what the two haze uniforms read changes.
     */
    hazeWhile(when, { color, depthScale }) {
      hazeInstead = { when, color, depthScale };
    },
    /** A list of parts for one mesh. */
    parts: () => [],
    /**
     * `geometry` scaled by `scale` (a number or [x, y, z]), turned by
     * `turn` ([x, y, z] radians, an Euler in 'YXZ' order unless a fourth
     * entry names another) and moved to
     * `position`, in `color`, onto `parts`. A geometry with its own vertex
     * colours keeps them, times `color`. Returns the part.
     */
    put(parts, geometry, color, position, scale = 1, turn = null) {
      euler.set(
        turn?.[0] ?? 0,
        turn?.[1] ?? 0,
        turn?.[2] ?? 0,
        turn?.[3] ?? 'YXZ'
      );
      matrix.compose(
        at.fromArray(position),
        quaternion.setFromEuler(euler),
        typeof scale === 'number'
          ? size.set(scale, scale, scale)
          : size.fromArray(scale)
      );
      const part = { geometry, matrix: matrix.clone(), color, tile: lay };
      parts.push(part);
      return part;
    },
    /**
     * The set's hard surfaces made of `name` (surfaces.js SURFACES: its
     * maps, baked as the set settles), the parts put from here on laid at
     * `tile` set units a repeat (call it again before parts of another
     * size). A set that never calls it keeps the plain matte.
     */
    surface(name, options = {}) {
      family = name;
      tile = options.tile ?? tile;
      lay = layOf(name, tile);
    },
    /**
     * Moves every part of `parts` (already placed) by `turn` then
     * `position`, as a group would; returns them.
     */
    moved(parts, position, turn = null) {
      euler.set(turn?.[0] ?? 0, turn?.[1] ?? 0, turn?.[2] ?? 0, 'YXZ');
      matrix.compose(
        at.fromArray(position),
        quaternion.setFromEuler(euler),
        size.set(1, 1, 1)
      );
      parts.forEach((part) => part.matrix.premultiply(matrix));
      return parts;
    },
    box(parts, color, position, scale, turn) {
      return kit.put(parts, unit.box, color, position, scale, turn);
    },
    /**
     * Declares `part` (an emitter in a glow mesh, already put) a light
     * source on its layer's matte (the header's recipe): { reach (world
     * units, required), aim ([x, y, z] in the set's frame now, default down), cone
     * (cosine, default -0.35), lift (default reach / 4), strength (1),
     * strip (true: a line along the part's x axis, as long as the part; a
     * number: that long, centred on it — one light for a dashed line),
     * blocks (true), housing
     * (matte parts placed relative to the emitter: [{ geometry, color,
     * position, scale, turn }]) }. Returns the part.
     */
    light(part, options = {}) {
      const {
        reach,
        aim = [0, -1, 0],
        cone = -0.35,
        lift = reach / 4,
        strength = 1,
        strip = false,
        blocks = true,
        housing = [],
      } = options;
      const turn = new THREE.Matrix4().extractRotation(part.matrix).invert();
      part.light = {
        reach,
        aim: new THREE.Vector3().fromArray(aim).normalize().applyMatrix4(turn),
        cone,
        lift,
        strength,
        strip,
        blocks,
        housing: housing.map((piece) => {
          const own = kit.put(
            [],
            piece.geometry,
            piece.color,
            piece.position,
            piece.scale,
            piece.turn
          );
          return {
            geometry: own.geometry,
            color: own.color,
            local: own.matrix,
          };
        }),
      };
      return part;
    },
    /**
     * One static mesh of `parts` in the set's `kind` material; `name` gives
     * it a material of its own (one the set animates).
     */
    mesh(parts, kind = 'matte', name = kind) {
      if (!materials.has(name)) {
        materials.set(name, makeMaterial(THREE, kind, uniforms));
      }
      const mesh = new THREE.Mesh(
        held
          ? new THREE.BufferGeometry()
          : drain(
              merge(
                THREE,
                parts.map(placed),
                materials.get(name).userData.placeKind
              )
            ),
        materials.get(name)
      );
      // as they are now: a list or a part changed later is not this mesh's
      held?.push({
        mesh,
        parts: parts.map((part) => ({ ...part, matrix: part.matrix.clone() })),
      });
      mesh.renderOrder = -10;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      return mesh;
    },
    /**
     * From here kit.mesh holds its merge back (its mesh draws nothing)
     * until `settle`.
     */
    defer() {
      held = [];
    },
    /**
     * The merges held back, as a generator: a `yield` after each part
     * placed and each mesh merged; kit.mesh merges at once again after.
     * `swap(mesh, geometry)`, if given, takes each baked geometry instead of
     * the mesh (placeSets.make, bakeLater), and `settled` eases the light on
     * once it is in.
     */
    *settle(swap = null) {
      const list = held ?? [];
      held = null;
      // what a plain set shows stays plain until the whole bake is on
      settledAt = Infinity;
      const maps = family ? yield* surfaceMaps(THREE, family) : surface;
      // own keys of the matte, so the loader uploads them in its textures
      // phase (placeSets.dispose leaves them: they live for the page,
      // surfaces.js)
      if (family) {
        materials.forEach((material) => {
          if (material.userData.placeKind !== 'matte') return;
          material.placeSurfaceMap = maps.map;
          material.placeSurfaceNormal = maps.normalMap;
        });
      }
      const found = yield* lightLayers(THREE, list, channels);
      const { layers } = found;
      frames = found.frames;
      const lights = [...new Set(layers.values())].flatMap(
        (layer) => layer.lights
      );
      // its own key on a material, so placeSets.dispose frees it with them
      const setTable = (next) => {
        table.dispose();
        table = next;
        materials.forEach((material) => {
          if (material.userData.placeKind === 'matte')
            material.placeLights = table;
        });
      };
      setTable(lightTable(THREE, lights, frames.length));
      yield;
      for (const { mesh, parts } of list) {
        const layer = layers.get(mesh);
        const done = [];
        for (const part of parts) {
          done.push(
            layer
              ? yield* sculpt(THREE, placed(part), part, layer)
              : placed(part)
          );
          yield;
        }
        const baked = layer
          ? yield* mergeSculpted(THREE, done)
          : yield* merge(THREE, done, mesh.material.userData.placeKind);
        if (swap) swap(mesh, baked);
        else {
          mesh.geometry.dispose();
          mesh.geometry = baked;
        }
        yield;
      }
      // again, now the bake has found where each pool peaks
      setTable(lightTable(THREE, lights, frames.length));
      surface = maps;
      if (!swap) kit.settled();
    },
    /** The baked light eased on from now (over SETTLE_MS). */
    settled() {
      settledAt = performance.now();
    },
    /**
     * The merges held back, done plain at once (a generator: a `yield`
     * after each part): no light, no surface, as the sets drew before the
     * bake. The set shows so while `settle` bakes on in the background and
     * swaps the baked geometry in, its light eased on.
     */
    *plain() {
      for (const { mesh, parts } of held ?? []) {
        const done = [];
        for (const part of parts) {
          done.push(placed(part));
          yield;
        }
        mesh.geometry.dispose();
        mesh.geometry = yield* merge(
          THREE,
          done,
          mesh.material.userData.placeKind
        );
        yield;
      }
    },
  };
  return kit;
}

// mergeStatic, then each part's own vertex colours (a gradient) multiplied
// into its stretch of the merged colours.
// A matte merge also carries the recipe's attributes (SCULPT_ATTRIBUTES),
// each part's own or the value that means nothing. A generator, a `yield`
// between mergeStatic's slices and after each part: a set's whole mesh in
// one step took 68 ms of a fight's frame with the processor slowed six
// times (8/12); kit.mesh drains it at once.
function* merge(THREE, parts, kind) {
  const merged = yield* mergeStaticSteps(THREE, parts);
  const color = merged.getAttribute('color');
  const total = merged.getAttribute('position').count;
  const sculpted =
    kind === 'matte'
      ? Object.entries(SCULPT_ATTRIBUTES).map(([name, [size, bits, none]]) => ({
          name,
          size,
          none: bits === 8 ? none.map((v) => Math.round(v * 255)) : none,
          array: new (bits === 8 ? Uint8Array : Float32Array)(total * size),
        }))
      : [];
  let offset = 0;
  for (const { geometry } of parts) {
    const own = geometry.getAttribute('color');
    const count = geometry.getAttribute('position').count;
    if (own) {
      for (let i = 0; i < count; i += 1) {
        const o = offset + i;
        color.setXYZ(
          o,
          color.getX(o) * own.getX(i),
          color.getY(o) * own.getY(i),
          color.getZ(o) * own.getZ(i)
        );
      }
    }
    sculpted.forEach(({ name, size, none, array }) => {
      const baked = geometry.getAttribute(name);
      for (let i = 0; i < count; i += 1) {
        for (let k = 0; k < size; k += 1) {
          array[(offset + i) * size + k] = baked
            ? baked.array[i * size + k]
            : none[k];
        }
      }
    });
    offset += count;
    yield;
  }
  sculpted.forEach(({ name, size, array }) =>
    merged.setAttribute(
      name,
      new THREE.BufferAttribute(array, size, array instanceof Uint8Array)
    )
  );
  return merged;
}

/**
 * A flat disc in the x-z plane out to radius 1, in `rings` bands from `hole`
 * (an annulus) and `sides` steps over the angles `arc` ([from, to] radians,
 * from +x toward +z), its vertex colour `falloff(r, a)` (r 0..1, a radians):
 * a glow, a corona, a band of dust, a crescent.
 */
export function gradientDisc(
  THREE,
  falloff,
  { rings = 8, sides = 48, hole = 0, arc = [0, Math.PI * 2] } = {}
) {
  const positions = [];
  const colors = [];
  const radius = (i) => hole + ((1 - hole) * i) / rings;
  const angle = (j) => arc[0] + ((arc[1] - arc[0]) * j) / sides;
  const push = (i, j) => {
    const r = radius(i);
    const a = angle(j);
    positions.push(Math.cos(a) * r, 0, Math.sin(a) * r);
    const k = Math.max(0, falloff(r, a));
    colors.push(k, k, k);
  };
  for (let i = 0; i < rings; i += 1) {
    for (let j = 0; j < sides; j += 1) {
      push(i, j);
      push(i + 1, j + 1);
      push(i + 1, j);
      push(i, j);
      push(i, j + 1);
      push(i + 1, j + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(positions, 3)
  );
  geometry.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      positions.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3
    )
  );
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.userData.smooth = true;
  return geometry;
}
