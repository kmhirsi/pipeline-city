// The still depth pictures of the lights' shadow maps, for the shadow cache (shadows.ts): made, copied into a map, dropped.
// A light has one, and the next one is drawn beside it (`shadowshares.ts`).
import {
  CubeDepthTexture,
  DepthFormat,
  DepthTexture,
  RedFormat,
  UnsignedByteType,
  UnsignedIntType,
  WebGLCubeRenderTarget,
  WebGLRenderTarget,
} from 'three';
import type * as threeTypes from 'three';
import { standOf } from './shadowbounds';
import type * as boundsTypes from './shadowbounds';
import { sheetOf } from './shadowsheet';
import type * as sheetTypes from './shadowsheet';
import { contextOf } from './threeparts';

type Light = boundsTypes.Light;
type Sheet = sheetTypes.Sheet;

export interface Still {
  sheet: Sheet;
  /** Where the light stood for it (`standOf`). */
  stand: number;
  /** The light has moved since: the map stays as it is until the next picture is whole. */
  moved: boolean;
  /** The still casters that came into view and are not in it yet. */
  todo: Set<threeTypes.Mesh>;
  /** Movers that stand still now and are not in it yet: the map shows them, so it takes them before its next use. */
  owed: Set<threeTypes.Mesh>;
  /** When its last picture was made (the older, the smaller). */
  at: number;
  /** Has this frame drawn with this light, and did the last one? */
  used: boolean;
  lit: boolean;
}

const sameSize = (a: threeTypes.RenderTarget, b: threeTypes.RenderTarget): boolean =>
  a.width === b.width && a.height === b.height;

function free(rt: WebGLRenderTarget): void {
  rt.depthTexture?.dispose();
  rt.dispose();
}

/** A point light's map: a cube of six depth faces. */
const isCube = (rt: threeTypes.RenderTarget): boolean =>
  'isWebGLCubeRenderTarget' in rt && rt.isWebGLCubeRenderTarget === true;

/** A target that takes the depth of `map`. (Only the depth is copied: the colour buffer is the smallest that makes the target whole.) */
function pictureFor(map: threeTypes.RenderTarget): WebGLRenderTarget {
  const colour = { format: RedFormat, type: UnsignedByteType } as const,
    cube = isCube(map),
    depth = cube
      ? new CubeDepthTexture(map.width, UnsignedIntType)
      : new DepthTexture(map.width, map.height, UnsignedIntType),
    rt = cube ? new WebGLCubeRenderTarget(map.width, colour) : new WebGLRenderTarget(map.width, map.height, colour);
  depth.format = DepthFormat;
  // (three's types take no cube depth on a cube target; three itself puts one there)
  Reflect.set(rt, 'depthTexture', depth);
  return rt;
}

/** The framebuffers three keeps for a cube target, one a face. */
function facesOf(r: threeTypes.WebGLRenderer, rt: threeTypes.RenderTarget): readonly WebGLFramebuffer[] {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- three's types call it unknown
  const { __webglFramebuffer: faces } = r.properties.get(rt) as { __webglFramebuffer?: readonly WebGLFramebuffer[] };
  if (faces?.length !== 6) {
    throw new Error('a cube shadow map to copy has no framebuffers');
  }
  return faces;
}

const sizeOf = (rt: threeTypes.RenderTarget): string => `${isCube(rt)}:${rt.width}x${rt.height}`;

export class StillPictures {
  private readonly pictures = new Map<Light, Still>();
  /** Targets that no light has now, by size: the next picture of a map is drawn beside the last one. */
  private readonly spares = new Map<string, WebGLRenderTarget>();
  private made = 0;

  constructor(private readonly r: threeTypes.WebGLRenderer) {}

  /** Every light's still picture. */
  get all(): Iterable<[Light, Still]> {
    return this.pictures;
  }

  /** `l`'s still picture, if it has its map's size. */
  of(l: Light): Still | undefined {
    const s = this.pictures.get(l),
      map = l.shadow?.map;
    return s && map && sameSize(s.sheet.rt, map) ? s : undefined;
  }

  /** An empty picture for a map like `map`. */
  blank(map: threeTypes.RenderTarget): Sheet {
    const size = sizeOf(map),
      spare = this.spares.get(size);
    this.spares.delete(size);
    if (spare) {
      return sheetOf(spare);
    }
    const rt = pictureFor(map);
    this.r.initRenderTarget(rt);
    return sheetOf(rt);
  }

  /** `sheet` is `l`'s still picture from now on. */
  set(l: Light, sheet: Sheet): Still {
    const was = this.pictures.get(l);
    if (was && was.sheet !== sheet) {
      this.spare(was.sheet);
    }
    const s: Still = {
      sheet,
      stand: standOf(l),
      moved: false,
      todo: new Set(),
      owed: new Set(),
      at: ++this.made,
      used: true,
      lit: true,
    };
    this.pictures.set(l, s);
    return s;
  }

  /** `sheet` is of no use now: its target waits for the next picture. */
  spare({ rt }: Sheet): void {
    const size = sizeOf(rt),
      was = this.spares.get(size);
    if (was) {
      free(was);
    }
    this.spares.set(size, rt);
  }

  /**
   * Copies the depth of `from` into `to`. three leaves the canvas bound after the copy, and the shadow pass runs inside the scene's render: the
   * scene's own target is bound again, or the scene draws on the canvas and its target stays black for that frame.
   */
  copy(from: threeTypes.RenderTarget, to: threeTypes.RenderTarget): void {
    const { r } = this,
      source = from.depthTexture,
      target = to.depthTexture;
    if (!source || !target) {
      throw new Error('a shadow map to copy has no depth texture');
    }
    r.state.setScissorTest(false);
    r.state.buffers.depth.setMask(true);
    if (isCube(to)) {
      this.copyFaces(from, to);
    } else {
      r.copyTextureToTexture(source, target);
    }
    r.setRenderTarget(r.getRenderTarget(), r.getActiveCubeFace(), r.getActiveMipmapLevel());
  }

  /** The six faces' depth, one after the other: `copyTextureToTexture` knows flat pictures only. */
  private copyFaces(from: threeTypes.RenderTarget, to: threeTypes.RenderTarget): void {
    const { r } = this,
      gl = contextOf(r),
      into = facesOf(r, to),
      { width: w, height: h } = to;
    for (const [i, face] of facesOf(r, from).entries()) {
      r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, face);
      r.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, into[i] ?? null);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    }
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    r.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  }

  drop(l: Light): void {
    const s = this.pictures.get(l);
    if (s) {
      free(s.sheet.rt);
      this.pictures.delete(l);
    }
  }

  clear(): void {
    for (const { sheet } of this.pictures.values()) {
      free(sheet.rt);
    }
    for (const rt of this.spares.values()) {
      free(rt);
    }
    this.pictures.clear();
    this.spares.clear();
  }
}
