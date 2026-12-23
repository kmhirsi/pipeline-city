// The paper lanterns' washi as two painted maps (`washiMaps`): the sheet in the room's light, and what it lets through of its bulb's light.
import { paint } from '@/core/render/three/geometry';
import { stream } from './seed';
import type { Texture } from './types';

/** A lantern's paper, as its maps are painted. */
export interface Paper {
  /** The maps' size in texels: round the lantern, and up its side. */
  w: number;
  h: number;
  /** A texel's height over its width on the lantern: a fibre is drawn as long whichever way it lies. */
  squash: number;
  /** The rings of the frame under the paper, evenly up its side, and how thick a ring is (texels). */
  ribs: number;
  rib: number;
  /** The paste seams up the lantern: its sheets overlap there. */
  seams: number;
  /** The seed of its fibres: a lantern's two maps hold the same sheet. */
  seed: number;
}

type Pen = CanvasRenderingContext2D;

/** One map of a sheet as it is painted: its canvas, the paper, the sheet's random stream, and which map (`through`: the bulb's light). */
interface Sheet {
  c: Pen;
  p: Paper;
  r: () => number;
  through: boolean;
}

/** The paper's ground, the dark of a thick place seen against the bulb, and the pale of a fibre in the room's light (`r,g,b`). */
const GROUND = '#ddd6c6',
  DARK = '86,64,38',
  PALE = '255,253,246';

/** Draws three times, a map's width apart: what crosses a side edge comes back in at the other (the paper goes round the lantern). */
function round(c: Pen, w: number, draw: () => void): void {
  for (const dx of [-w, 0, w]) {
    c.save();
    c.translate(dx, 0);
    draw();
    c.restore();
  }
}

/** The sheet's thick and thin places, as soft clouds: a thick place is pale in the room's light and dark against the bulb. */
function clouds({ c, p, r, through }: Sheet): void {
  for (let k = 0; k < 80; k++) {
    const x = r() * p.w,
      y = r() * p.h,
      rad = 12 + r() * 44,
      thick = r() < 0.5,
      tone = thick === through ? DARK : PALE,
      a = (through ? 0.05 : 0.03) + r() * 0.05;
    round(c, p.w, () => {
      c.translate(x, y);
      c.scale(p.squash, 1);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, rad);
      g.addColorStop(0, `rgba(${tone},${a})`);
      g.addColorStop(1, `rgba(${tone},0)`);
      c.fillStyle = g;
      c.fillRect(-rad, -rad, 2 * rad, 2 * rad);
    });
  }
}

/** The paper's fibres: short strands every way, a long one here and there, and a few flecks of bark. A strand is twice the paper. */
function fibres({ c, p, r, through }: Sheet): void {
  const n = Math.round((p.w * p.h) / 260),
    tone = through ? DARK : PALE;
  for (let k = 0; k < n; k++) {
    const long = r() < 0.07,
      len = long ? 44 + r() * 90 : 5 + r() * 24,
      x = r() * p.w,
      y = r() * p.h,
      a = r() * Math.PI,
      bend = (r() - 0.5) * 0.5 * len;
    const ax = Math.cos(a) * p.squash,
      ay = Math.sin(a);
    c.strokeStyle = `rgba(${tone},${0.05 + r() * (through ? 0.13 : 0.1)})`;
    c.lineWidth = 0.5 + r() * 0.8;
    round(c, p.w, () => {
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(
        x + (ax * len) / 2 - ay * bend * p.squash,
        y + (ay * len) / 2 + ax * bend,
        x + ax * len,
        y + ay * len,
      );
      c.stroke();
    });
    if (r() < 0.03) {
      c.fillStyle = `rgba(70,50,30,${through ? 0.5 : 0.28})`;
      c.fillRect(x, y, 1, 1 + r());
    }
  }
}

/** The paste seams: two sheets overlap up the lantern, so less light comes through. */
function seamLines({ c, p, r, through }: Sheet): void {
  c.fillStyle = `rgba(${DARK},${through ? 0.2 : 0.05})`;
  for (let k = 0; k < p.seams; k++) {
    c.fillRect(((k + 0.2 + r() * 0.6) / p.seams) * p.w, 0, Math.max(1.5, 6 * p.squash), p.h);
  }
}

/**
 * The frame's rings under the paper, each a thin line that wavers a little (a hand wound it): against the bulb a ring is a dark line with a
 * soft edge, where the paper is pasted to it; in the room's light it only shows through, with a pale edge over it where the paper rides up.
 */
function ribLines({ c, p, r, through }: Sheet): void {
  for (let k = 0; k <= p.ribs; k++) {
    const y0 = (k * p.h) / p.ribs + (r() - 0.5) * 1.2,
      phase = r() * Math.PI * 2,
      amp = 0.3 + r() * 0.7;
    const line = (width: number, style: string, dy: number): void => {
      c.lineWidth = width;
      c.strokeStyle = style;
      c.beginPath();
      for (let x = -8; x <= p.w + 8; x += 8) {
        c.lineTo(x, y0 + dy + amp * Math.sin((x / p.w) * Math.PI * 4 + phase));
      }
      c.stroke();
    };
    if (through) {
      line(p.rib * 4.5, `rgba(${DARK},0.13)`, 0);
      line(p.rib, 'rgba(48,34,20,0.66)', 0);
    } else {
      line(p.rib * 3.5, 'rgba(150,130,100,0.1)', 0);
      line(p.rib * 0.8, 'rgba(84,68,48,0.3)', 0);
      line(1, `rgba(${PALE},0.14)`, -p.rib);
    }
  }
}

/**
 * A lantern's washi as two maps of one sheet: `look`, the paper in the room's light (long fibres in it, its frame's rings showing through), and
 * `through`, what each place lets through of the bulb's light (a ring, a seam and a thick place are dark). No canvas (a test): none.
 */
export function washiMaps(p: Paper): { look: Texture | null; through: Texture | null } {
  const sheet = (through: boolean): Texture | null =>
    paint({ w: p.w, h: p.h, repeat: [1, 1] }, (c) => {
      const s = { c, p, r: stream(p.seed), through };
      c.fillStyle = GROUND;
      c.fillRect(0, 0, p.w, p.h);
      clouds(s);
      fibres(s);
      seamLines(s);
      ribLines(s);
    });
  return { look: sheet(false), through: sheet(true) };
}
