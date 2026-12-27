// The cover of the indoor unit: what the room sees, and what fades away to show the inside. Its ends, its skin in four sheets with their seams, the slats over it,
// its maker's name, and the display and the status light, which stay when the cover goes.
import { DoubleSide, Group } from 'three';
import { LitPanel } from '@/features/board/render/three/rack/gear/panel';
import { Lamps } from '@/features/board/render/three/rack/gear/lamps';
import { badgeTex, block, decal, face, mat, mm } from '@/features/board/render/three/rack/gear/parts';
import { wallX } from '@/features/board/render/three/casekit/slabs';
import { BODY, PAPER } from './plan';
import type * as planTypes from './plan';
import { frontAt, outline, sheet, sized } from './surface';

/** The ends are caps this wide; a seam is this wide. */
const CAP = 13,
  SEAM = 1.6;

const looks = (glass: boolean) => ({
  white: mat(PAPER, { roughness: 0.38, side: DoubleSide }),
  front: glass
    ? mat(0x13_15_18, { roughness: 0.12, metalness: 0.25, side: DoubleSide })
    : mat(PAPER, { roughness: 0.3, side: DoubleSide }),
  dark: mat(0x13_15_18, { roughness: 0.85, side: DoubleSide }),
  trim: mat(0x95_9a_a3, { roughness: 0.25, metalness: 0.8 }),
});
type Looks = ReturnType<typeof looks>;

/** The whole line round the unit, its outlet closed: the outline of an end. */
const round = (form: planTypes.Form): planTypes.Side[] =>
  sized([...BODY.belly, ...BODY.lip, ...BODY.front, ...BODY.top, [0, 299]], form);

/** The slats of the intake, from the front to the wall, on three ribs. */
function intake(form: planTypes.Form, L: Looks): Group {
  const g = new Group(),
    y: [number, number] = [form.h - 5, form.h - 1],
    x: [number, number] = [CAP - form.w / 2, form.w / 2 - CAP],
    zTop = (174 * form.d) / 219;
  for (let z = 6; z < zTop - 4; z += 14.5) {
    g.add(block({ x, y, z: [z, z + 6.5] }, L.white));
  }
  for (const at of [-0.5, 0, 0.5]) {
    g.add(block({ x: [at * form.w * 0.62 - 3, at * form.w * 0.62 + 3], y: [y[0] - 8, y[0]], z: [0, zTop] }, L.white));
  }
  return g;
}

/** The skin: four sheets between the ends, and a dark one a little under them, which shows in the seams. */
function skin(form: planTypes.Form, L: Looks): Group {
  const g = new Group(),
    x = form.w / 2 - CAP - SEAM,
    along = [-x, x] as const,
    under = sized([...BODY.lip, ...BODY.front, ...BODY.top], form).map(([z, y]): planTypes.Side => [z - 5, y - 3]);
  g.add(
    sheet(sized(BODY.belly, form), along, L.white),
    sheet(sized(BODY.lip, form), along, form.glass ? L.dark : L.white),
    sheet(sized(BODY.front, form), along, L.front),
    sheet(sized(BODY.top, form), along, L.white),
    sheet(under, [-x - SEAM, x + SEAM], L.dark),
  );
  const end = outline(round(form), 7);
  for (const x0 of [-form.w / 2, form.w / 2 - CAP]) {
    g.add(wallX(mm(x0), mm(x0 + CAP), end, [], L.white, mm(4)));
  }
  if (form.glass) {
    // (a line of bright metal under the glass)
    const [z, y] = sized(BODY.front, form)[0] ?? [0, 0];
    g.add(block({ x: [-x, x], y: [y - 3, y + 0.6], z: [z - 6, z + 1.4] }, L.trim, 1));
  }
  return g;
}

/** A place on the front at (`x`, `y`): what is added there lies on it, z out of the front. */
function onFront(form: planTypes.Form, x: number, y: number): Group {
  const g = new Group(),
    { z, lean } = frontAt(form, y);
  g.position.set(mm(x), mm(y), mm(z));
  g.rotation.x = lean;
  return g;
}

/** The maker's name on the front, at its left end. */
function name(form: planTypes.Form): Group {
  const g = onFront(form, 36 - form.w / 2 + 62, form.display.y),
    ink = form.glass ? '#c3c8d0' : '#5a606c',
    m = mat(0xff_ff_ff, {
      map: badgeTex(`aircon-${ink}`, 512, 96, 'fujin', ink, null, null, { h: 0.7 }),
      transparent: true,
      roughness: 0.4,
    });
  g.add(decal(face([-62, 62], [-11.6, 11.6]), mm(0.8), m));
  return g;
}

export interface Cover {
  form: planTypes.Form;
  /** It fades. */
  shell: Group;
  /** They stay. */
  face: Group;
  panel: LitPanel;
  lamps: Lamps;
}

export function coverOf(form: planTypes.Form): Cover {
  const L = looks(form.glass),
    shell = new Group(),
    { x, y, w, h } = form.display,
    lit = onFront(form, x, y),
    panel = new LitPanel({ x: 0, y: 0, z: 1.7, w, h, px: 8 }),
    lamps = new Lamps([{ x: -w / 2 - 14, y: 0, z: 1.2, w: 5, h: 5 }]),
    glass = onFront(form, x, y);
  shell.name = 'aircon cover';
  shell.add(skin(form, L), intake(form, L), name(form));
  if (!form.glass) {
    glass.add(
      block(
        { x: [-w / 2 - 22, w / 2 + 5], y: [-h / 2 - 4, h / 2 + 4], z: [-6, 1] },
        mat(0x13_15_18, { roughness: 0.15 }),
        2,
      ),
    );
  }
  shell.add(glass);
  lit.add(panel.mesh, lamps.mesh);
  return { form, shell, face: lit, panel, lamps };
}
