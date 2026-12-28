// The atlas of a far PC (docs/render/farpc.md "The picture"): the raw pictures at its size or twice that, then each texel the mean of its own, with the colours carried a few
// texels past every edge and the small gaps closed. Three pictures: the colour with the holes, the surface, the light.
import {
  GLSL3,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  NearestFilter,
  NoBlending,
  ShaderMaterial,
  UnsignedByteType,
  WebGLRenderTarget,
} from 'three';
import type * as threeTypes from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type * as shapeTypes from './shape/types';

const VERT = 'void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
/** The mean of the raw texels that show something (`raw` × `raw` of them). A light goes in as l / ( 1 + l ), and `look.ts` takes it back: one smaller than a texel then counts for its share of what a screen can show, and not for more. */
const meanOf = (raw: number): string => /* glsl */ `
uniform sampler2D uT[ 3 ];
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 o2;
void main() {
  ivec2 p = ivec2( gl_FragCoord.xy ) * ${raw};
  vec4 a = vec4( 0.0 ), b = vec4( 0.0 ), c = vec4( 0.0 );
  float n = 0.0;
  for ( int i = 0; i < ${raw * raw}; i++ ) {
    ivec2 q = p + ivec2( i % ${raw}, i / ${raw} );
    vec4 t = texelFetch( uT[ 0 ], q, 0 );
    if ( t.a > 0.5 ) {
      a += t * t;
      b += texelFetch( uT[ 1 ], q, 0 );
      vec4 l = texelFetch( uT[ 2 ], q, 0 );
      c += vec4( l.rgb / ( 1.0 + max( l.r, max( l.g, l.b ) ) ), l.a );
      n += 1.0;
    }
  }
  float k = 1.0 / max( n, 1.0 );
  o0 = vec4( sqrt( a.rgb * k ), n * ${(1 / (raw * raw)).toFixed(4)} );
  o1 = b * k;
  o2 = c * k;
}`;
/** An empty texel takes the colours of what is near it. Its hole stays one (0.1: coloured, and still a hole), unless what is near closes round it. */
const SPREAD = /* glsl */ `
uniform sampler2D uT[ 3 ];
uniform bool uLast;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 o2;
bool full( ivec2 p ) { return texelFetch( uT[ 0 ], p, 0 ).a > 0.3; }
bool closed( ivec2 p, ivec2 d ) { return ( full( p + d ) || full( p + 2 * d ) ) && ( full( p - d ) || full( p - 2 * d ) ); }
void main() {
  ivec2 p = ivec2( gl_FragCoord.xy );
  o0 = texelFetch( uT[ 0 ], p, 0 );
  o1 = texelFetch( uT[ 1 ], p, 0 );
  o2 = texelFetch( uT[ 2 ], p, 0 );
  if ( o0.a < 0.05 ) {
    vec4 a = vec4( 0.0 ), b = vec4( 0.0 ), c = vec4( 0.0 );
    float n = 0.0;
    for ( int y = -2; y <= 2; y++ ) for ( int x = -2; x <= 2; x++ ) {
      ivec2 q = p + ivec2( x, y );
      vec4 t = texelFetch( uT[ 0 ], q, 0 );
      float w = t.a > 0.05 ? 1.0 / float( x * x + y * y + 1 ) : 0.0;
      a += w * t;
      b += w * texelFetch( uT[ 1 ], q, 0 );
      c += w * texelFetch( uT[ 2 ], q, 0 );
      n += w;
    }
    if ( n > 0.0 ) {
      bool shut = closed( p, ivec2( 1, 0 ) ) || closed( p, ivec2( 0, 1 ) );
      o0 = vec4( a.rgb / n, shut ? 1.0 : 0.1 );
      o1 = b / n;
      o2 = c / n;
    }
  }
  if ( uLast ) o0.a = o0.a < 0.15 ? 0.0 : min( 1.0, o0.a * 1.4 );
}`;

const pass = (fragmentShader: string): ShaderMaterial =>
  new ShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: VERT,
    fragmentShader,
    uniforms: { uT: { value: [] }, uLast: { value: false } },
    depthTest: false,
    depthWrite: false,
    blending: NoBlending,
  });

/** (the uniform stays the one that the short way to draw knows: `fastdraw.ts`) */
function set(m: ShaderMaterial, name: string, value: unknown): void {
  const u = m.uniforms[name];
  if (u) {
    u.value = value;
  }
}

/** (the faint light of a print is less than a step of a byte) */
function halfLight(t: WebGLRenderTarget): WebGLRenderTarget {
  const light = t.textures.at(2);
  if (light) {
    light.type = HalfFloatType;
  }
  return t;
}

/** The times the colours go two texels farther. */
const SPREADS = 4;

export class Atlas {
  private readonly raw: WebGLRenderTarget;
  private readonly out: WebGLRenderTarget;
  /** Drawn to one after the other as the colours spread. */
  private readonly spare: WebGLRenderTarget;
  private readonly mean: ShaderMaterial;
  private readonly spread = pass(SPREAD);

  /** `side`: its width (texels). `fine`: how many times as wide the raw pictures are. */
  constructor(
    readonly side: number,
    private readonly fine: number,
  ) {
    this.mean = pass(meanOf(fine));
    const o = {
      count: 3,
      type: UnsignedByteType,
      generateMipmaps: false,
      minFilter: NearestFilter,
      magFilter: NearestFilter,
    };
    this.raw = halfLight(new WebGLRenderTarget(side * fine, side * fine, { ...o, depthBuffer: true }));
    this.spare = halfLight(new WebGLRenderTarget(side, side, { ...o, depthBuffer: false }));
    this.out = halfLight(
      new WebGLRenderTarget(side, side, {
        ...o,
        depthBuffer: false,
        generateMipmaps: true,
        minFilter: LinearMipmapLinearFilter,
        magFilter: LinearFilter,
        anisotropy: 8,
      }),
    );
  }

  /** What works on the raw pictures: their programs link ahead. */
  get filters(): readonly threeTypes.Material[] {
    return [this.mean, this.spread];
  }

  get textures(): threeTypes.Texture[] {
    return this.out.textures;
  }

  /** Empties the raw pictures. */
  clear(r: threeTypes.WebGLRenderer): void {
    this.raw.scissorTest = false;
    r.setRenderTarget(this.raw);
    r.setClearColor(0x00_00_00, 0);
    r.clear(true, true, false);
  }

  /** The next picture goes to the rectangle of `c`, with `rim` texels round it. */
  open(r: threeTypes.WebGLRenderer, c: shapeTypes.Chart, rim: number): void {
    const k = this.fine,
      v = [(c.x - rim) * k, (c.y - rim) * k, (c.w + 2 * rim) * k, (c.h + 2 * rim) * k] as const;
    this.raw.viewport.set(...v);
    this.raw.scissor.set(...v);
    this.raw.scissorTest = true;
    // (the renderer takes the rectangle as the target is set)
    r.setRenderTarget(this.raw);
    r.autoClear = false;
  }

  /** The atlas from the raw pictures, which go. */
  *finish(r: threeTypes.WebGLRenderer): Generator<undefined, void> {
    const { mean, spread } = this,
      quad = new FullScreenQuad(mean);
    const draw = (m: ShaderMaterial, from: WebGLRenderTarget, to: WebGLRenderTarget): void => {
      set(m, 'uT', from.textures);
      quad.material = m;
      r.setRenderTarget(to);
      quad.render(r);
    };
    try {
      draw(mean, this.raw, this.spare);
      this.raw.dispose();
      let from = this.spare,
        to = this.out;
      // (an odd number of passes: the last one ends in `out`)
      for (let i = 0; i <= SPREADS; i++) {
        set(spread, 'uLast', i === SPREADS);
        draw(spread, from, to);
        [from, to] = [to, from];
        yield;
      }
      this.spare.dispose();
    } finally {
      quad.dispose();
      mean.dispose();
      spread.dispose();
    }
  }

  dispose(): void {
    this.raw.dispose();
    this.spare.dispose();
    this.out.dispose();
    this.mean.dispose();
    this.spread.dispose();
  }
}
