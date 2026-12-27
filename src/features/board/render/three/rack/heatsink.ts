/* oxlint-disable import/max-dependencies -- built from the PC coolers' fins, pipes, screws and decals */
// A processor's passive heatsink (docs/render/rack.md "Inside a server"), in board space: a copper foot, the base with its fins, the PC coolers' heat pipes bent
// out of its ends (`cooler/kit.ts`), four captive screws with their numbers. It lifts off by itself: the screws across the corners, a twist off the paste, up.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { SEG, drum } from '@/core/render/three/geometry';
import type * as geometryTypes from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { decal, screws, tex } from '../casekit3d';
import { pipe } from '../cooler/kit';
import { alu, copper } from '../cooler/look';
import { decalMat } from '../pcbmask3d';
import { TOP_Z, at, boardBox, fins } from './boardkit';
import { mould } from './copies';
import { settled } from './kit';
import type * as kitTypes from './kit';
import { HEATSINK, moveAt } from './moves';
import { Captive, partOf } from './moving';
import type * as movingTypes from './moving';
import { mm } from './plan';
import { SINK_UNDO } from './poses';
import { CPUS, PACKAGE, SINK } from './serverplan';
import { sinkForm } from './tiers';
import type * as tiersTypes from './tiers';

/** The base over the board (mm): the foot stands on the processor's lid. */
const FOOT = 2.6,
  BASE = PACKAGE.top + FOOT,
  PLATE = 3;
/** The twist that breaks the paste (rad). */
const TWIST = 0.05;
/** The screws by their number: they are drawn tight across the corners. */
const SCREW_AT = [
  [-1, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
] as const;
const screwXY = (i: number): [number, number] => {
  const [sx, sy] = SCREW_AT[i] ?? [0, 0];
  return [CPUS[0] + sx * (SINK.w / 2 - 9), SINK.y + sy * (SINK.d / 2 + 7)];
};
const SCREW_Z = [TOP_Z + mm(BASE + 1.4), TOP_Z + mm(BASE + 6)] as const;

/** The grey smear of thermal paste, as a processor's lid and a heatsink's foot wear it once they have met. */
export const pasteMat = (): threeTypes.MeshStandardMaterial => {
  const map = tex('server-paste', 256, 320, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#8d9096';
    c.beginPath();
    for (let i = 0; i <= 90; i++) {
      const a = (i / 90) * Math.PI * 2,
        r = 0.4 + 0.022 * Math.sin(a * 5 + 1) + 0.014 * Math.sin(a * 11) + 0.05 * Math.abs(Math.sin(2 * a)) ** 3;
      c.lineTo(w * (0.5 + r * Math.cos(a)), h * (0.5 + r * Math.sin(a)));
    }
    c.fill();
    // (the ridges the plates leave as they part)
    c.strokeStyle = 'rgba(232,234,238,0.22)';
    for (let i = 0; i < 26; i++) {
      const y = h * (0.16 + i * 0.027);
      c.lineWidth = 1 + (i % 3);
      c.beginPath();
      c.moveTo(w * (0.18 + 0.05 * Math.sin(i * 2.1)), y);
      c.bezierCurveTo(
        w * 0.4,
        y + 9 * Math.sin(i),
        w * 0.6,
        y - 9 * Math.cos(i * 1.7),
        w * (0.82 + 0.04 * Math.sin(i)),
        y,
      );
      c.stroke();
    }
  });
  return decalMat(map, { rough: 0.75, metal: 0.05, cut: true });
};

/** The numbers by the screws, side by side in one picture. */
const marksMat = (): threeTypes.Material =>
  decalMat(
    tex('server-sink-marks', 64 * SCREW_AT.length, 64, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = '#15171b';
      c.font = '700 54px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (const i of SCREW_AT.keys()) {
        c.fillText(String(i + 1), 64 * (i + 0.5), h * 0.54);
      }
    }),
    { cut: true },
  );

/** The number of the screw `i` on a face `by`. */
function mark(by: geometryTypes.RectLike, i: number, { z, m }: { z: number; m: threeTypes.Material }): threeTypes.Mesh {
  const d = decal(by, z, m),
    uv = d.geometry.getAttribute('uv');
  for (let k = 0; k < uv.count; k++) {
    uv.setX(k, (uv.getX(k) + i) / SCREW_AT.length);
  }
  return d;
}

/** The pipes: each comes out of an end of the base and goes back into the fins above it. */
function pipes(g: Group, cx: number, form: tiersTypes.SinkForm): void {
  const m = copper(),
    low = TOP_Z + mm(BASE + 4.5),
    high = TOP_Z + mm(SINK.h - 13);
  for (const [dx, s] of form.pipes) {
    const x = mm(cx + dx),
      y = (d: number): number => -mm(SINK.y + s * (SINK.d / 2 + d));
    const pts = [
      [x, y(-30), low],
      [x, y(0), low],
      [x, y(4.4), low + mm(5)],
      [x, y(5.4), (low + high) / 2],
      [x, y(4.4), high - mm(5)],
      [x, y(0), high],
      [x, y(-30), high],
    ] as const;
    g.add(pipe(pts, mm(3), m));
  }
}

/** Its four captive screws. */
function screwsOf(): Captive {
  const spots = SCREW_AT.map((_, i) => {
      const [x, y] = screwXY(i);
      return { x: mm(x), y: -mm(y), z: SCREW_Z[1] };
    }),
    metal = mat(0xb9_ba_bf, { metalness: 0.85, roughness: 0.3 });
  return new Captive(spots, screws(spots, 'z+', mm(3.9), metal));
}

/** The top of the best one: a copper chamber under all the fins, and a dark sheet folded over them, so that no air leaves over the top; its two slots show the fins. */
function chamber(g: Group, cx: number): void {
  const sheet = alu(0x4e_53_60, 0.36),
    z = [mm(SINK.h), mm(SINK.h + 0.8)] as const,
    ends = [-1, 1] as const;
  g.add(
    boardBox(at(cx, SINK.y, { w: SINK.w + 0.6, d: SINK.d + 1 }), [mm(BASE + 0.4), mm(BASE + PLATE + 0.6)], {
      m: copper(),
    }),
    boardBox(at(cx, SINK.y, { w: SINK.w, d: 22 }), z, { m: sheet }),
  );
  for (const s of ends) {
    g.add(
      boardBox(at(cx, SINK.y + s * (SINK.d / 2 - 6), { w: SINK.w, d: 12 }), z, { m: sheet }),
      boardBox(at(cx + s * (SINK.w / 2 - 5), SINK.y, { w: 10, d: SINK.d }), z, { m: sheet }),
      boardBox(at(cx + s * (SINK.w / 2 + 0.3), SINK.y, { w: 0.6, d: SINK.d }), [mm(SINK.h - 12), z[1]], { m: sheet }),
    );
  }
}

/** All of a heatsink but its screws, over the first processor: the paste under it apart, as only a heatsink that is off shows it. */
const bodyParts = mould((L, visual) => {
  const [cx] = CPUS,
    body = new Group(),
    metal = alu(0xa3_a8_b1, 0.38),
    form = sinkForm(visual),
    foot = form.pipes.length > 0 ? copper() : metal;
  body.add(
    boardBox(at(cx, SINK.y, { w: 50, d: 64 }), [mm(PACKAGE.top), mm(BASE)], { m: foot }),
    boardBox(at(cx, SINK.y, { w: SINK.w - 4, d: SINK.d + 27 }), [mm(BASE), mm(BASE + 1.4)], { m: L.satin }),
  );
  fins(
    body,
    { ...form, x: cx, y: SINK.y, w: SINK.w, d: SINK.d, h: SINK.h - BASE, foot: BASE + 0.4, base: PLATE },
    metal,
  );
  pipes(body, cx, form);
  if (form.chamber) {
    chamber(body, cx);
  }
  // (each screw on a spring in the foot plate, its number beside it)
  const numbers = marksMat(),
    [z0, z1] = SCREW_Z;
  for (const i of SCREW_AT.keys()) {
    const [x, y] = screwXY(i),
      by = at(x + (x > cx ? -9 : 9), y, { w: 6, d: 6 });
    body.add(
      drum({ x: mm(x), y: mm(y), z0, z1, r: mm(2.9), sides: SEG.part }, L.bright),
      mark(by, i, { z: z0 + 1, m: numbers }),
    );
  }
  const paste = decal(at(cx, SINK.y - 5, { w: 40, d: 46 }), TOP_Z + mm(PACKAGE.top) - 1, pasteMat());
  paste.rotation.x = Math.PI;
  return { body: settled(body), paste };
});

/** The heatsink of the processor `k`; `visual`: which tier (`tiers.ts`). */
export function heatsink(k: number, L: kitTypes.Looks, visual?: string): movingTypes.Clear {
  const shared = bodyParts(L, visual),
    [body, paste] = [shared.body.clone(), shared.paste.clone()],
    root = new Group(),
    hold = new Group(),
    pivot = new Group(),
    captive = screwsOf();
  // (it turns about its own middle)
  pivot.position.set(mm(CPUS[k] ?? 0), -mm(SINK.y), 0);
  hold.position.set(-mm(CPUS[0]), mm(SINK.y), 0);
  hold.add(body, paste, captive.root);
  pivot.add(hold);
  root.add(pivot);
  root.name = `server heatsink ${k}`;
  return partOf(root, HEATSINK, {
    // (what moves is the pivot: the stand-ins go with it)
    anchors: [pivot],
    place: (u) => {
      const p = moveAt(HEATSINK, u);
      for (const [i, n] of SINK_UNDO.entries()) {
        captive.set(n - 1, [p.s0, p.s1, p.s2, p.s3][i] ?? 0);
      }
      pivot.rotation.z = TWIST * p.twist;
      pivot.position.z = mm(p.rise);
      paste.visible = p.rise > 0;
    },
  });
}
