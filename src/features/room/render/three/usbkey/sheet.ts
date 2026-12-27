// The keys' picture sheet (`cells.ts` says what is where), painted once a page: the twelve kinds' paper stickers, the digits of a job's number, the vault's
// keypad, two makers' marks, and the grains that tint plain colours: walnut, brushed metal, worn plastic.
import { Prng } from '@/core/sim/prng';
import { BRAND_FONT, drawLockup, drawMark } from '@/core/render/brands';
import { paintLow, shareTex } from '@/core/render/three/paint';
import { CAPS, PATCHES, SHEET, STICKER_PX, capPatch, digitPatch, stickerPatch } from './cells';
import { KINDS, KIND_IDS } from './kinds';
import { pictogram } from './pictograms';
import type { KindId, Patch, Texture } from './types';

type Ctx = CanvasRenderingContext2D;

const PAPER_INK = '#e8e2d4',
  INK = '#24262b',
  FAINT = 'rgba(40,36,30,0.55)';

/** Paint in a patch: its corner is the origin, and nothing runs over its edge but its own blur's air (3 px). */
function inPatch(c: Ctx, { x, y, w, h }: Patch, draw: (w: number, h: number) => void): void {
  c.save();
  c.beginPath();
  c.rect(x - 3, y - 3, w + 6, h + 6);
  c.clip();
  c.translate(x, y);
  draw(w, h);
  c.restore();
}

/** A word set as large as its place allows. */
function word(c: Ctx, text: string, at: { x: number; y: number; w: number; px: number }): void {
  let { px } = at;
  do {
    c.font = `700 ${px}px ${BRAND_FONT}`;
    px -= 2;
  } while (c.measureText(text).width > at.w && px > 20);
  c.fillText(text, at.x, at.y);
}

/** Rubs and dust: short faint strokes, `n` of them, in one ink. */
function scuffs(c: Ctx, { w, h }: { w: number; h: number }, at: { n: number; ink: string; r: Prng }): void {
  const { n, ink, r } = at;
  c.strokeStyle = ink;
  for (let i = 0; i < n; i++) {
    const [x, y, l, a] = [r.next() * w, r.next() * h, 6 + r.next() * 34, r.next() * Math.PI];
    c.globalAlpha = 0.25 + r.next() * 0.75;
    c.lineWidth = 0.6 + r.next() * 1.1;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + l * Math.cos(a), y + l * Math.sin(a));
    c.stroke();
  }
  c.globalAlpha = 1;
}

/** A kind's sticker: a block of its colour with its pictogram, its word, the line for the job's number (`digits` in `forms.ts`), a post rule. */
function sticker(c: Ctx, kind: KindId, i: number): void {
  const { tint, word: name } = KINDS[kind];
  inPatch(c, stickerPatch(kind), (w, h) => {
    c.fillStyle = PAPER_INK;
    c.fillRect(-3, -3, w + 6, h + 6);
    c.fillStyle = tint;
    c.fillRect(-3, -3, 143, h + 6);
    c.save();
    c.translate(70, h / 2);
    c.strokeStyle = PAPER_INK;
    c.fillStyle = PAPER_INK;
    pictogram(c, kind, 44);
    c.restore();
    c.textBaseline = 'alphabetic';
    c.fillStyle = INK;
    word(c, name, { x: 160, y: 92, w: 264, px: 84 });
    c.fillStyle = tint;
    c.fillRect(160, 112, 262, 6);
    c.fillStyle = FAINT;
    c.font = `600 26px ${BRAND_FONT}`;
    c.fillText('No', 160, 170);
    c.font = `600 19px ${BRAND_FONT}`;
    c.fillText('RETURN TO SENDER', 160, 214);
    scuffs(c, STICKER_PX, { n: 26, ink: 'rgba(60,48,34,0.22)', r: new Prng(40 + i) });
    // (the paper is a little brown at its edge)
    c.strokeStyle = 'rgba(70,52,34,0.35)';
    c.lineWidth = 5;
    c.strokeRect(0, 0, w, h);
  });
}

/** The keypad's prints, on white: the caps' own colour comes from the mesh. */
function caps(c: Ctx): void {
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const [i, id] of CAPS.entries()) {
    inPatch(c, capPatch(i), (w, h) => {
      c.fillStyle = '#6a6e78';
      c.fillRect(-3, -3, w + 6, h + 6);
      c.fillStyle = '#ffffff';
      c.strokeStyle = '#ffffff';
      if (id.length === 1) {
        c.font = `600 50px ${BRAND_FONT}`;
        c.fillText(id, w / 2, h / 2 + 3);
        return;
      }
      c.translate(w / 2, h / 2);
      pictogram(c, id === 'lock' ? 'secure' : 'checksum', 19);
    });
  }
}

/** The digits of a job's number, as a printer puts them on a sticker. */
function digits(c: Ctx): void {
  for (let d = 0; d < 10; d++) {
    inPatch(c, digitPatch(d), (w, h) => {
      c.fillStyle = PAPER_INK;
      c.fillRect(-3, -3, w + 6, h + 6);
      c.fillStyle = INK;
      c.font = `600 54px ${BRAND_FONT}`;
      c.fillText(String(d), w / 2, h / 2 + 4);
    });
  }
  c.textAlign = 'left';
}

/** The makers' marks, dark on white: they darken the metal they are etched in. */
function marks(c: Ctx): void {
  const ground = (w: number, h: number): void => {
    c.fillStyle = '#ffffff';
    c.fillRect(-3, -3, w + 6, h + 6);
  };
  inPatch(c, PATCHES.seal, (w, h) => {
    ground(w, h);
    drawMark(c, 'sigil', { x: 18, y: 14, h: 84, ink: '#3a3d45', acc: null });
  });
  inPatch(c, PATCHES.maker, (w, h) => {
    ground(w, h);
    drawLockup(c, 'kura', { x: w / 2, y: h / 2, h: 40, ink: '#4a4d55', acc: null, align: 'center' });
  });
  // the slide's arrows
  inPatch(c, PATCHES.oval, (w, h) => {
    ground(w, h);
    c.strokeStyle = '#33363d';
    c.lineWidth = 9;
    for (const x of [26, 54, 82]) {
      c.beginPath();
      c.moveTo(x, 30);
      c.lineTo(x + 18, h / 2);
      c.lineTo(x, h - 30);
      c.stroke();
    }
  });
}

/** Walnut, light enough for its colour to come from the mesh: long wavy lines, darker pores. */
function wood(c: Ctx, r: Prng): void {
  inPatch(c, PATCHES.wood, (w, h) => {
    c.fillStyle = '#e2d8cc';
    c.fillRect(-3, -3, w + 6, h + 6);
    for (let y = -20; y < h + 20; y += 2 + r.next() * 7) {
      const [amp, k, at, dark] = [2 + r.next() * 7, 0.004 + r.next() * 0.006, r.next() * 7, 0.08 + r.next() * 0.4];
      c.strokeStyle = `rgba(${r.next() < 0.3 ? '58,34,20' : '120,82,54'},${dark.toFixed(2)})`;
      c.lineWidth = 0.8 + r.next() * 3.4;
      c.beginPath();
      for (let x = -10; x <= w + 10; x += 24) {
        // (the lines swing round the heart of the board)
        const dy = amp * Math.sin(x * k + at) + 26 * Math.exp(-(((x - 420) / 200) ** 2)) * Math.sign(y - h / 2);
        c.lineTo(x, y + dy);
      }
      c.stroke();
    }
    c.fillStyle = 'rgba(40,22,12,0.5)';
    for (let i = 0; i < 420; i++) {
      c.fillRect(r.next() * w, r.next() * h, 5 + r.next() * 16, 1);
    }
  });
}

/** Metal brushed along the key, and plastic that a pocket has rubbed. */
function rubbed(c: Ctx, r: Prng): void {
  inPatch(c, PATCHES.brushed, (w, h) => {
    c.fillStyle = '#ececee';
    c.fillRect(-3, -3, w + 6, h + 6);
    for (let i = 0; i < 1500; i++) {
      const v = r.next() < 0.5 ? 255 : 170;
      c.fillStyle = `rgba(${v},${v},${v},${(0.1 + r.next() * 0.28).toFixed(2)})`;
      c.fillRect(r.next() * w - 60, r.next() * h, 40 + r.next() * 240, 1);
    }
    scuffs(c, { w, h }, { n: 30, ink: 'rgba(90,90,96,0.35)', r });
  });
  inPatch(c, PATCHES.worn, (w, h) => {
    c.fillStyle = '#e6e6e6';
    c.fillRect(-3, -3, w + 6, h + 6);
    for (let i = 0; i < 2600; i++) {
      const v = r.next() < 0.5 ? 255 : 190;
      c.fillStyle = `rgba(${v},${v},${v},0.22)`;
      c.fillRect(r.next() * w, r.next() * h, 1.6, 1.6);
    }
    scuffs(c, { w, h }, { n: 70, ink: 'rgba(255,255,255,0.6)', r });
  });
}

let sheet: Texture | null = null;
/** The sheet (null where no canvas exists: the tests). */
export function keySheet(): Texture | null {
  return (sheet ??= shareTex(
    paintLow(SHEET, (c, w, h) => {
      c.fillStyle = '#ffffff';
      c.fillRect(0, 0, w, h);
      for (const [i, k] of KIND_IDS.entries()) {
        sticker(c, k, i);
      }
      caps(c);
      digits(c);
      marks(c);
      wood(c, new Prng(7));
      rubbed(c, new Prng(8));
    }),
  ));
}
