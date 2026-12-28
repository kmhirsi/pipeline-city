// The clouds' noise (`cloudmap.ts`): one 3D map that repeats on every side, drawn once on the GPU, a slice a draw. Red: a soft noise swollen
// by cells, a heap's body. Green, blue and alpha: cells 8, 16 and 32 to a side, its billows from coarse to fine.
import { LinearFilter, NoBlending, RepeatWrapping, ShaderMaterial, WebGL3DRenderTarget } from 'three';
import type * as threeTypes from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { must } from '@/core/render/must';

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const FRAG = /* glsl */ `
uniform float slice;
varying vec2 vUv;

// three values in [0, 1) for a lattice point (whole numbers only: the same on every GPU)
vec3 hash3(ivec3 p) {
  uvec3 q = uvec3(p) * uvec3(1597334673u, 3812015801u, 2798796415u);
  q = (q.x ^ q.y ^ q.z) * uvec3(1597334673u, 3812015801u, 2798796415u);
  return vec3(q) * (1.0 / 4294967295.0);
}
// cells, f to a side: 1 at a cell's point, 0 far from every point
float cells(vec3 p, int f) {
  vec3 x = p * float(f), fr = fract(x);
  ivec3 i = ivec3(floor(x));
  float d = 1.0;
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++) {
    ivec3 o = ivec3(a, b, c);
    vec3 at = hash3((i + o + f) % f) + vec3(o) - fr;
    d = min(d, dot(at, at));
  }
  return 1.0 - min(sqrt(d), 1.0);
}
// a soft noise, f lattice points to a side
float soft(vec3 p, int f) {
  vec3 x = p * float(f), u = fract(x);
  ivec3 i = ivec3(floor(x)), j = (i + 1) % f;
  u = u * u * (3.0 - 2.0 * u);
  float a = mix(hash3(ivec3(i.x, i.y, i.z)).x, hash3(ivec3(j.x, i.y, i.z)).x, u.x), b = mix(hash3(ivec3(i.x, j.y, i.z)).x, hash3(ivec3(j.x, j.y, i.z)).x, u.x);
  float c = mix(hash3(ivec3(i.x, i.y, j.z)).x, hash3(ivec3(j.x, i.y, j.z)).x, u.x), d = mix(hash3(ivec3(i.x, j.y, j.z)).x, hash3(ivec3(j.x, j.y, j.z)).x, u.x);
  return mix(mix(a, b, u.y), mix(c, d, u.y), u.z);
}
void main() {
  vec3 p = vec3(vUv, slice);
  float w4 = cells(p, 4), w8 = cells(p, 8), w16 = cells(p, 16), w32 = cells(p, 32);
  float s = (0.5 * soft(p, 4) + 0.25 * soft(p, 8) + 0.125 * soft(p, 16) + 0.0625 * soft(p, 32)) / 0.9375;
  // the soft noise pushed out where the cells are full: lumps with round edges
  float wf = w4 * 0.625 + w8 * 0.25 + w16 * 0.125;
  gl_FragColor = vec4(clamp((s + 1.0 - wf) / (2.0 - wf), 0.0, 1.0), w8, w16, w32);
}`;

/** What draws the noise: its program links before the first draw (`CloudMap.materials`). */
export const noiseMaterial = (): ShaderMaterial =>
  new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { slice: { value: 0 } },
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

/** The clouds' noise, `size` texels a side, drawn by `r` with `mat` (`noiseMaterial`). The caller frees both. */
export function cloudNoise(r: threeTypes.WebGLRenderer, size: number, mat: ShaderMaterial): WebGL3DRenderTarget {
  const target = new WebGL3DRenderTarget(size, size, size, { depthBuffer: false }),
    t = target.texture;
  t.wrapS = RepeatWrapping;
  t.wrapT = RepeatWrapping;
  t.wrapR = RepeatWrapping;
  t.minFilter = LinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = false;
  const slice = must(mat.uniforms['slice'], 'the noise has a slice');
  const quad = new FullScreenQuad(mat),
    was = r.getRenderTarget();
  for (let z = 0; z < size; z++) {
    slice.value = (z + 0.5) / size;
    r.setRenderTarget(target, z);
    quad.render(r);
  }
  r.setRenderTarget(was);
  quad.dispose();
  return target;
}
