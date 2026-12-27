// The copper of a PCB top as `maskTop` (pcbmask3d.ts) paints it: the board's own runs, vias and pour, or the ones `partsCopper` (pcbroute3d.ts) routes between its parts.
import type * as geometryTypes from '@/core/render/three/geometry';
import { reliefRuns, tonesOf } from './pcbrelief3d';
import type * as reliefTypes from './pcbrelief3d';

type XY = readonly (readonly [number, number])[];

/**
 * A routed board's copper on one face (layout units), under the mask: its runs, its vias (a tented ring round the drill), its through-hole
 * contacts (bare rings in the board's finish, pin 1 square), its fiducials (a bare dot in a clear ring of laminate) and pin-1 silkscreen dots.
 * With `pour`, a ground pour fills the face `edge` in from the board's edge and `clear` off every other net's copper (`keep`: the other nets'
 * bare pads); a ground contact ties into it by four spokes across its clear ring (a thermal relief).
 */
export interface MaskCopper {
  traces: readonly { pts: XY; w: number; gnd?: boolean }[];
  vias: readonly { x: number; y: number; gnd?: boolean }[];
  /** (a contact's own ring and drill, where its part's differ from `ring` and `hole`) */
  holes?: readonly {
    x: number;
    y: number;
    square?: boolean | undefined;
    gnd?: boolean;
    ring?: number;
    hole?: number;
  }[];
  /** Unplated holes (a jack's plastic pegs, a heatsink's push pins): bare drills, the pour cleared round them. */
  npth?: readonly { x: number; y: number; r: number }[];
  keep?: readonly geometryTypes.RectLike[];
  fiducials?: readonly { x: number; y: number; r: number }[];
  dots?: readonly { x: number; y: number; r: number }[];
  /** A via's ring and drill, a contact's ring and drill (radii). */
  via: number;
  drill: number;
  ring: number;
  hole: number;
  pour?: { clear: number; edge: number; round: number };
}

/** The canvas a face is painted on, with its mapping from layout units to pixels. */
export interface MaskPen {
  c: CanvasRenderingContext2D;
  W: number;
  H: number;
  sx: number;
  sy: number;
  r: geometryTypes.RectLike;
  /** The board's own rect, which `r` may be a part of. */
  whole: geometryTypes.RectLike;
  X: (x: number) => number;
  Y: (y: number) => number;
  /** A rect in the picture, whichever face it is on. */
  box: (q: geometryTypes.RectLike) => [number, number, number, number];
  run: (pts: XY, w: number, style: string) => void;
  disc: (at: { x: number; y: number }, rr: number, style: string) => void;
}

/** The pen for a canvas of `W` by `H` pixels over the layout rect `r`; `under`: the face turned over about x. */
export function maskPen(
  c: CanvasRenderingContext2D,
  r: geometryTypes.RectLike,
  size: { W: number; H: number; under: boolean; whole?: geometryTypes.RectLike | undefined },
): MaskPen {
  const { W, H, under, whole = r } = size,
    sx = W / r.w,
    sy = H / r.h;
  const X = (x: number) => (x - r.x) * sx,
    Y = (y: number) => (under ? r.y + r.h - y : y - r.y) * sy;
  const box = (q: geometryTypes.RectLike): [number, number, number, number] => [
    X(q.x),
    Math.min(Y(q.y), Y(q.y + q.h)),
    q.w * sx,
    q.h * sy,
  ];
  const run = (pts: XY, w: number, style: string) => {
    c.strokeStyle = style;
    c.lineWidth = w * sx;
    c.beginPath();
    for (const [i, [x, y]] of pts.entries()) {
      if (i === 0) {
        c.moveTo(X(x), Y(y));
      } else {
        c.lineTo(X(x), Y(y));
      }
    }
    c.stroke();
  };
  const disc: MaskPen['disc'] = (at, rr, style) => {
    c.fillStyle = style;
    c.beginPath();
    c.arc(X(at.x), Y(at.y), rr * sx, 0, Math.PI * 2);
    c.fill();
  };
  return { c, W, H, sx, sy, r, whole, X, Y, box, run, disc };
}

/** The mask cleared off the pour round every other net's copper. */
function clearNets(p: MaskPen, cu: MaskCopper, { k, mask }: { k: number; mask: string }): void {
  for (const t of cu.traces) {
    if (t.gnd !== true) {
      p.run(t.pts, t.w + 2 * k, mask);
    }
  }
  for (const v of cu.vias) {
    if (v.gnd !== true) {
      p.disc(v, cu.via + k, mask);
    }
  }
  for (const h of cu.holes ?? []) {
    p.disc(h, (h.ring ?? cu.ring) + k, mask);
  }
  for (const h of cu.npth ?? []) {
    p.disc(h, h.r + k, mask);
  }
  p.c.fillStyle = mask;
  for (const q of cu.keep ?? []) {
    p.c.fillRect(...p.box({ x: q.x - k, y: q.y - k, w: q.w + 2 * k, h: q.h + 2 * k }));
  }
  for (const f of cu.fiducials ?? []) {
    p.disc(f, f.r * 2 + k, mask);
  }
}

/** A ground contact's thermal relief: four spokes across its clear ring. */
function thermalReliefs(p: MaskPen, cu: MaskCopper, { k, trace }: { k: number; trace: string }): void {
  p.c.lineCap = 'butt';
  for (const h of (cu.holes ?? []).filter((q) => q.gnd === true)) {
    for (let i = 0; i < 4; i++) {
      const t = Math.PI / 4 + (i * Math.PI) / 2,
        l = (h.ring ?? cu.ring) + k + 1;
      p.run(
        [
          [h.x, h.y],
          [h.x + Math.cos(t) * l, h.y + Math.sin(t) * l],
        ],
        5,
        trace,
      );
    }
  }
  p.c.lineCap = 'round';
}

function paintPour(p: MaskPen, cu: MaskCopper, a: { mask: string; pour: string }): void {
  if (!cu.pour) {
    return;
  }
  const { clear: k, edge: e, round: rr } = cu.pour,
    { whole: r } = p,
    [bx, by, bw, bh] = p.box({ x: r.x + e, y: r.y + e, w: r.w - 2 * e, h: r.h - 2 * e });
  p.c.fillStyle = a.pour;
  p.c.beginPath();
  p.c.roundRect(bx, by, bw, bh, rr * p.sx);
  p.c.fill();
  clearNets(p, cu, { k, mask: a.mask });
  thermalReliefs(p, cu, { k, trace: a.pour });
}

/** A routed board's copper: the pour, the runs with their relief (pcbrelief3d.ts), the vias (a tented ring that catches the light on one side, a dimple over its drill). */
export function paintRouted(p: MaskPen, cu: MaskCopper, a: { mask: string; trace: string }): void {
  const tones = tonesOf(a.mask, a.trace);
  paintPour(p, cu, { mask: a.mask, pour: tones.pour });
  const strand: reliefTypes.Strand = (pts, w, { dx, dy, style }) => {
    p.run(
      pts.map(([x, y]) => [x + dx, y + dy] as const),
      w,
      style,
    );
  };
  reliefRuns(strand, cu.traces, tones);
  for (const v of cu.vias) {
    p.disc(v, cu.via, tones.run);
    p.disc({ x: v.x - 0.5, y: v.y - 0.5 }, cu.via * 0.78, tones.lit);
    p.disc(v, cu.via * 0.72, tones.run);
    p.disc(v, cu.drill, tones.dip);
  }
}

/** The contacts' rings round their drills in the board's finish, the bare holes, the fiducials in their rings of laminate. */
export function paintContacts(p: MaskPen, cu: MaskCopper | undefined, finish: string): void {
  if (!cu) {
    return;
  }
  for (const h of cu.holes ?? []) {
    const rr = h.ring ?? cu.ring;
    if (h.square === true) {
      p.c.fillStyle = finish;
      p.c.fillRect(...p.box({ x: h.x - rr, y: h.y - rr, w: 2 * rr, h: 2 * rr }));
    } else {
      p.disc(h, rr, finish);
    }
    p.disc(h, h.hole ?? cu.hole, '#1c1d20');
  }
  for (const h of cu.npth ?? []) {
    p.disc(h, h.r, '#16171a');
  }
  for (const f of cu.fiducials ?? []) {
    p.disc(f, f.r * 2, '#6e6447');
    p.disc(f, f.r, finish);
  }
}
