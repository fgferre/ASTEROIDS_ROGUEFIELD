// src/modules/render3d/three.js
//
// The game's one door to three.js: the npm package (its version pinned in
// package.json) and the post-processing passes from its examples, joined in
// one plain object. The two renderers take it from here (sceneSetup.js,
// MenuBackgroundSystem.js) and hand it on as the `THREE` parameter every
// render module receives. Plain, not the module namespace: threeUuid.js
// swaps MathUtils on it. Imported BY NAME, only what the game uses, so the
// build leaves out the rest of the library (animation, loaders, helpers,
// audio); tests/process/threeNames.test.js keeps this list equal to the
// names the game reads. In dev a name not on the object throws.

import {
  WebGLRenderer as CoreWebGLRenderer,
  AdditiveBlending,
  BackSide,
  Box3,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Camera,
  CanvasTexture,
  CatmullRomCurve3,
  CircleGeometry,
  ClampToEdgeWrapping,
  Color,
  ConeGeometry,
  CustomBlending,
  CylinderGeometry,
  DataTexture,
  DirectionalLight,
  DoubleSide,
  DynamicDrawUsage,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Frustum,
  Group,
  HalfFloatType,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  LOD,
  LatheGeometry,
  LineBasicMaterial,
  LineSegments,
  LinearFilter,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  LinearToneMapping,
  MathUtils,
  Matrix3,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  MirroredRepeatWrapping,
  NormalBlending,
  Object3D,
  OctahedronGeometry,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PCFShadowMap,
  PMREMGenerator,
  Path,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  Quaternion,
  RGBAFormat,
  RGFormat,
  Raycaster,
  RedFormat,
  RepeatWrapping,
  RingGeometry,
  SRGBColorSpace,
  Scene,
  ShaderChunk,
  ShaderMaterial,
  Shape,
  Sphere,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Timer,
  TorusGeometry,
  UnsignedByteType,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
} from 'three';
import { IS_DEV } from '../../core/env.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';

// Lights in three's units (r155 made r128's optional, r165 removed them):
// each light's r128 strength is set × Math.PI where the game sets it. A
// point light also fades otherwise: r128 as (1 − d / distance)² to nothing
// at its distance, three as 1 / d^decay, windowed to nothing at it. The
// game's point lights take decay POINT_DECAY, whose curve, scaled, follows
// r128's over the whole reach (within 5% near the light, 0.7× at a quarter,
// up to 1.7× at three quarters where little light is left); with decay 2 a
// light matched at mid-reach burned what stood close to it white. So
// pointStrength() is the three intensity of `light` (its distance set
// first) that lights as r128's `strength` did.
export const POINT_DECAY = 0.5;
export function pointStrength(light, strength) {
  return strength * Math.PI * 0.1926 * Math.sqrt(light.distance);
}

// After a lost context comes back, three keeps the dead context's handles on
// all it had uploaded and frees them when the game disposes those things
// (the stopped menu shrinking its buffers as a run starts): the browser warns
// for each ("delete: object does not belong to this context") and frees
// nothing, that memory went with the context. Those deletes are dropped: only
// an object made in an earlier life of the context, anything else as before.
const FREES = {
  createBuffer: 'deleteBuffer',
  createFramebuffer: 'deleteFramebuffer',
  createProgram: 'deleteProgram',
  createRenderbuffer: 'deleteRenderbuffer',
  createShader: 'deleteShader',
  createTexture: 'deleteTexture',
  createVertexArray: 'deleteVertexArray',
};
export function forgetDeadHandles(gl, canvas) {
  let life = 0;
  const born = new WeakMap();
  canvas.addEventListener('webglcontextlost', () => (life += 1));
  Object.entries(FREES).forEach(([make, free]) => {
    const create = gl[make];
    const remove = gl[free];
    if (!create || !remove) return;
    gl[make] = (...args) => {
      const handle = create.apply(gl, args);
      if (handle) born.set(handle, life);
      return handle;
    };
    gl[free] = (handle) => {
      if (born.has(handle) && born.get(handle) !== life) return;
      remove.call(gl, handle);
    };
  });
}

// A point light that adds nothing at a pixel (the idle flash pool and the
// Warden light sit at 0; past its range it fades to 0) skips the lit
// materials' BRDF there: the same sum for less work on every lit pixel, and
// a horde of machines is a lot of lit pixels (PLAN.md 0a.8). Here, as three
// loads, so it holds before either renderer (the menu's, the game's)
// compiles a program.
function skipDarkPointLights() {
  const chunk = ShaderChunk.lights_fragment_begin;
  const start = chunk.indexOf('NUM_POINT_LIGHTS > 0');
  const end = chunk.indexOf('#pragma unroll_loop_end', start);
  ShaderChunk.lights_fragment_begin =
    chunk.slice(0, start) +
    chunk
      .slice(start, end)
      .replace('RE_Direct(', 'if ( directLight.visible ) RE_Direct(') +
    chunk.slice(end);
}
skipDarkPointLights();

class WebGLRenderer extends CoreWebGLRenderer {
  constructor(...args) {
    super(...args);
    forgetDeadHandles(this.getContext(), this.domElement);
  }
}

const THREE = {
  AdditiveBlending,
  BackSide,
  Box3,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Camera,
  CanvasTexture,
  CatmullRomCurve3,
  CircleGeometry,
  ClampToEdgeWrapping,
  Color,
  ConeGeometry,
  CustomBlending,
  CylinderGeometry,
  DataTexture,
  DirectionalLight,
  DoubleSide,
  DynamicDrawUsage,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Frustum,
  Group,
  HalfFloatType,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  LOD,
  LatheGeometry,
  LineBasicMaterial,
  LineSegments,
  LinearFilter,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  LinearToneMapping,
  MathUtils,
  Matrix3,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  MirroredRepeatWrapping,
  NormalBlending,
  Object3D,
  OctahedronGeometry,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PCFShadowMap,
  PMREMGenerator,
  Path,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  Quaternion,
  RGBAFormat,
  RGFormat,
  Raycaster,
  RedFormat,
  RepeatWrapping,
  RingGeometry,
  SRGBColorSpace,
  Scene,
  ShaderChunk,
  ShaderMaterial,
  Shape,
  Sphere,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Timer,
  TorusGeometry,
  UnsignedByteType,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  WebGLRenderer,
  EffectComposer,
  RenderPass,
  ShaderPass,
  UnrealBloomPass,
  SMAAPass,
};

// Dev only: a name the object lacks is a typo or a name missing from the list
// above; it would otherwise be undefined until a rare scene runs. `Math` is
// read on purpose (threeUuid.js looks for the old alias); symbols and
// `then` are what the engine itself probes.
const LEGACY_PROBES = new Set(['Math', 'then', 'toJSON', 'asymmetricMatch']);
const checked = IS_DEV
  ? new Proxy(THREE, {
      get(target, name, receiver) {
        if (
          typeof name === 'string' &&
          !(name in target) &&
          !LEGACY_PROBES.has(name)
        ) {
          throw new Error(
            `THREE.${name} is not on the game's three object: add it to the import list in src/modules/render3d/three.js`
          );
        }
        return Reflect.get(target, name, receiver);
      },
    })
  : THREE;

export default checked;
