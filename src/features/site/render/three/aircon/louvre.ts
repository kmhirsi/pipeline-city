// The outlet: the flaps that open and lead the cold air, the vanes behind them, and the dark duct that comes down from the drum fan.
import { DoubleSide, Group } from 'three';
import { wallX } from '@/features/board/render/three/casekit/slabs';
import { mat, mm } from '@/features/board/render/three/rack/gear/parts';
import { block } from '@/features/board/render/three/rack/kit';
import { DUCT, FLAP, FORMS, PAPER } from './plan';
import type * as planTypes from './plan';
import { outline, sheet, sized } from './surface';

/** How far the flap opens at the least and at the full load (rad, its front edge down). */
const OPEN = { least: 0.12, full: 0.62 } as const;
/** The vanes turn the air to the rack, at the right of the unit. */
const AIM = 0.42;
/** The seconds that the flap takes for a whole turn. */
const TURN_S = 2.2;

/** A flap `long` mm deep from its hinge: a thin wing, a little curved. */
const wing = (long: number): planTypes.Side[] => [
  [-5, 1],
  [long * 0.3, -2.6],
  [long * 0.72, -2.4],
  [long, 0.4],
  [long * 0.72, 2.2],
  [long * 0.3, 2.4],
  [-5, 1],
];

export class Louvre {
  readonly root = new Group();
  private readonly flaps: Group[] = [];
  private open = 0;

  constructor(form: planTypes.Form) {
    this.root.name = 'aircon outlet';
    const half = form.w / 2 - 15,
      m = mat(form.glass ? 0x4e_53_60 : PAPER, { roughness: 0.36 }),
      k = form.d / FORMS.aircon1.d,
      n = form.flaps,
      long = (FLAP.long * k) / n,
      shape = outline(wing(long - 1.5));
    for (let i = 0; i < n; i++) {
      const g = new Group(),
        along = i * long;
      g.add(wallX(mm(-half), mm(half), shape, [], m, mm(1.2)));
      // (each hinge stands on the line of the shut outlet)
      g.position.set(0, mm(FLAP.at[1] - Math.sin(FLAP.shut) * along), mm(FLAP.at[0] * k + Math.cos(FLAP.shut) * along));
      this.flaps.push(g);
      this.root.add(g);
    }
    this.root.add(duct(form));
    this.turn();
  }

  /** `load`: of the unit's limit (null: it blows nothing, the outlet shuts). Returns whether it moves. */
  step(dt: number, load: number | null): boolean {
    const want = load === null ? 0 : 0.3 + 0.7 * load,
      by = Math.sign(want - this.open) * Math.min(Math.abs(want - this.open), dt / TURN_S);
    if (by === 0) {
      return false;
    }
    this.open += by;
    this.turn();
    return true;
  }

  private turn(): void {
    const k = Math.max(0, (this.open - 0.3) / 0.7),
      wide = OPEN.least + (OPEN.full - OPEN.least) * k,
      start = Math.min(1, this.open / 0.3);
    for (const [i, g] of this.flaps.entries()) {
      // (the front flap of two opens less, so that a sheet of air goes over it and one under it)
      const to = i === 0 ? wide : wide * 0.45 - 0.1;
      g.rotation.x = FLAP.shut + (to - FLAP.shut) * start;
    }
  }
}

function duct(form: planTypes.Form): Group {
  const g = new Group(),
    x = form.w / 2 - 15,
    dark = mat(0x1d_1e_22, { roughness: 0.7, side: DoubleSide }),
    pale = mat(0x4e_53_60, { roughness: 0.6 });
  g.add(sheet(sized(DUCT.rear, form), [-x, x], dark), sheet(sized(DUCT.fore, form), [-x, x], dark));
  for (let i = 0; i < 17; i++) {
    const vane = new Group();
    // (over the line of the shut flap, so that none comes through it)
    vane.add(block({ x: [-0.8, 0.8], y: [-12, 13], z: [-18, 18] }, pale));
    vane.rotation.set(0.42, AIM, 0, 'XYZ');
    vane.position.set(mm(-x + 30 + (i * (2 * x - 60)) / 16), mm(37), mm((98 * form.d) / 219));
    g.add(vane);
  }
  return g;
}
