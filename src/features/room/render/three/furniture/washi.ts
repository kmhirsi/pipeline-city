// The paper lanterns' shade (`washiShade`: its washi, `paper.ts`, and its glow), the paper on its side (`paperLathe`), the side of the
// bedside lantern (`lanternProfile`, `thinIndices`) and a lantern's bulb.
import { Color, DoubleSide, LatheGeometry, Mesh, SphereGeometry, Vector2 } from 'three';
import { SEG } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { seeThrough } from '@/core/render/three/pick';
import { LANTERN, OPAL } from '../palette';
import { washiMaps } from './paper';
import type { Group, MeshStandardMaterial, Paper, V3 } from './types';

/** A point for a missing one (none is: each index below is in range). */
const ORIGIN = new Vector2();

/** How a lantern's paper glows with its bulb: a pool round the bulb's place, not one flat glow. */
export interface Glow {
  /** The bulb's place up the paper's side (0 its foot, 1 its top), and how far from it the glow is down to a third (the same measure). */
  at: number;
  reach: number;
  /** The glow far from the bulb, of the glow at it: the light the paper's inside sends round. */
  fill: number;
  /** The glow's mean over the paper, of a bulb's full glow. The room's balance was set with it, so a pool keeps it: brighter at the bulb. */
  mean: number;
}

/** The glow toward the paper's edge as the eye sees it, of the glow where the paper faces the eye (the bulb is behind that place), and its mean. */
const LIMB = 0.5,
  LIMB_MEAN = 0.86;

/** The pool's level at `v` up the paper, of its level at the bulb: the light of a small bulb on a wall beside it, and the paper's fill. */
const pool = (g: Glow, v: number): number => g.fill + (1 - g.fill) * (1 + ((v - g.at) / g.reach) ** 2) ** -1.5;

/** How much brighter than `g.mean` the paper is at the bulb: the pool's mean over the paper and the edge's fall give the rest. */
function glowGain(g: Glow): number {
  let sum = 0;
  for (let k = 0; k < 64; k++) {
    sum += pool(g, (k + 0.5) / 64);
  }
  return g.mean / ((sum / 64) * LIMB_MEAN);
}

/** A number as a GLSL float. */
const glsl = (v: number): string => v.toFixed(4);

/**
 * The daylight that comes through every lantern's paper (the room's frame sets it from the hour and the blinds): paper is not a wall, so by
 * day it is pale where the room's light alone leaves it brown. It is the shade's look only: it lights nothing.
 */
export const PAPER_DAY = { value: 0 };

/**
 * Patches a shade to glow as paper does: brightest at the bulb's height and falling off along its side (`pool`), dimmer and warmer where
 * less light arrives, and dimmer toward its edge, where the eye looks along the paper and not through it at the bulb. The daylight through
 * the paper (`PAPER_DAY`) comes on top, even over it.
 */
function glowPatch(m: MeshStandardMaterial, g: Glow): void {
  m.onBeforeCompile = (sh) => {
    sh.uniforms['washiDay'] = PAPER_DAY;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', 'uniform float washiDay;\n#include <common>')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        #ifdef USE_EMISSIVEMAP
          float washiD = (vEmissiveMapUv.y - ${glsl(g.at)}) / ${glsl(g.reach)};
          float washiPool = ${glsl(g.fill)} + ${glsl(1 - g.fill)} * pow(1.0 + washiD * washiD, -1.5);
          float washiFace = abs(dot(normal, normalize(vViewPosition)));
          totalEmissiveRadiance *= pow(vec3(washiPool), vec3(1.0, 1.08, 1.25)) * mix(${glsl(LIMB)}, 1.0, washiFace);
          totalEmissiveRadiance += washiDay * vec3(0.9, 0.95, 1.0) * mix(vec3(0.8), emissiveColor.rgb, 0.55);
        #endif`,
      );
  };
  m.customProgramCacheKey = () => `washi|${g.at}|${g.reach}|${g.fill}`;
}

/**
 * A lantern's shade of washi `paper` (`washiMaps`): its look in the room's light, and its glow `glow` through the paper (its bulb sets how
 * bright). Seen from inside too.
 */
export function washiShade(paper: Paper, glow: Glow): MeshStandardMaterial {
  const { look, through } = washiMaps(paper);
  const m = mat(0xff_ff_ff, {
    map: look,
    roughness: 0.9,
    side: DoubleSide,
    emissive: new Color(LANTERN).multiplyScalar(glowGain(glow)),
    emissiveMap: through,
    emissiveIntensity: 0,
  });
  glowPatch(m, glow);
  return m;
}

/**
 * A lantern's paper on its side `prof` (bottom to top). The maps' v is the length along the side, so the frame's rings stay evenly apart on
 * the paper where the side bends.
 */
export function paperLathe(prof: Vector2[]): LatheGeometry {
  const g = new LatheGeometry(prof, SEG.lathe),
    uv = g.getAttribute('uv'),
    run = [0];
  for (let k = 1; k < prof.length; k++) {
    run.push((run[k - 1] ?? 0) + (prof[k] ?? ORIGIN).distanceTo(prof[k - 1] ?? ORIGIN));
  }
  const total = Math.max(1e-6, run.at(-1) ?? 0);
  for (let k = 0; k < uv.count; k++) {
    uv.setY(k, (run[k % prof.length] ?? 0) / total);
  }
  return g;
}

/** A lantern's bulb at `at`: an opal sphere whose glow (returned) the evening sets. It lets the light through: it casts no shadow. */
export function lanternBulb(g: Group, at: V3): MeshStandardMaterial {
  const glow = mat(OPAL, { roughness: 0.4, emissive: new Color(LANTERN), emissiveIntensity: 0 });
  const bulb = new Mesh(new SphereGeometry(420, SEG.roundCap, SEG.ringsBulb), glow);
  bulb.position.set(...at);
  g.add(seeThrough(bulb));
  return glow;
}

/** The spans the bedside lantern's paper sags in, bottom to top (`lanternProfile`). */
const RIBS = 16;

/**
 * The lantern's side, bottom opening to top: a round a little squat (a superellipse, wider than tall, not an egg), resampled evenly along its
 * length; in each of `RIBS` spans the paper sags a little toward the middle.
 */
export function lanternProfile(R: number, H: number, ends: { rBottom: number; rTop: number }): Vector2[] {
  const e = 2.6,
    f = (t: number) =>
      new Vector2(
        R * Math.abs(Math.cos(t)) ** (2 / e),
        (H / 2) * (1 + Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** (2 / e)),
      );
  const t0 = -Math.acos((ends.rBottom / R) ** (e / 2)),
    t1 = Math.acos((ends.rTop / R) ** (e / 2)),
    fine: Vector2[] = [],
    len: number[] = [];
  let run = 0;
  for (let i = 0; i <= 600; i++) {
    const p = f(t0 + ((t1 - t0) * i) / 600),
      last = fine.at(-1);
    if (last) {
      run += p.distanceTo(last);
    }
    fine.push(p);
    len.push(run);
  }
  const out: Vector2[] = [],
    n = RIBS * 8,
    mid = new Vector2(0, H / 2),
    total = len[600] ?? 0,
    lenAt = (i: number) => len[i] ?? 0,
    ptAt = (i: number) => fine[i] ?? ORIGIN;
  for (let k = 0, j = 0; k <= n; k++) {
    const s = (total * k) / n;
    while (j < 599 && lenAt(j + 1) < s) {
      j++;
    }
    const p = ptAt(j)
      .clone()
      .lerp(ptAt(j + 1), (s - lenAt(j)) / Math.max(1e-6, lenAt(j + 1) - lenAt(j)));
    out.push(
      p
        .sub(mid)
        .multiplyScalar(1 - 0.016 * Math.sin((Math.PI * (k % 8)) / 8))
        .add(mid),
    );
  }
  return out;
}

/**
 * The indices of the `keep` profile points that bend the line most: each step drops the point whose triangle with its two neighbours is
 * smallest (a near-straight run), so the two ends (the rims) always stay.
 */
export function thinIndices(pts: Vector2[], keep: number): number[] {
  const idx = pts.map((_, i) => i);
  const at = (k: number): Vector2 => pts[idx[k] ?? 0] ?? ORIGIN;
  while (idx.length > keep) {
    let best = 1,
      bestArea = Infinity;
    for (let k = 1; k < idx.length - 1; k++) {
      const a = at(k - 1),
        b = at(k),
        c = at(k + 1);
      const area = Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y));
      if (area < bestArea) {
        bestArea = area;
        best = k;
      }
    }
    idx.splice(best, 1);
  }
  return idx;
}
