// The screens with no OS desk on them, for both monitors: standby, no signal, the firmware's text, the OS's boot. One thing in the middle or
// at the left in large type, a line or two under it, nothing else. The text monitor writes them in its own fixed-width face (`mono`).
import { drawMark, BRANDS } from '@/core/render/brands';
import { box, ground, meter, put, W, X0, X1 } from './kit';
import { drawOsMark, FIRMWARE, lookOf, toneInk } from './looks';
import type { ScreenModel } from './screenmodel';
import type { Ctx, FirmwareModel } from './types';

/** The monitor a card is drawn for: the height of its screen (in the 1600 wide layout) and its face. */
interface Panel {
  h: number;
  mono: boolean;
}

const BLACK = '#030408',
  WIDE = X1 - X0;

function standby(c: Ctx, { h, mono }: Panel, waiting: boolean): void {
  ground(c, h, BLACK);
  const mh = h * 0.2,
    ink = waiting ? '#8c9bc6' : '#566393';
  drawMark(c, 'pipeline', { x: W / 2 - (mh * BRANDS.pipeline.aspect) / 2, y: h * 0.42, h: mh, ink });
  if (!waiting) {
    put(c, 'STANDBY', { x: W / 2, y: h * 0.7, size: 54, ink, align: 'center', mono });
  }
}

function noSignal(c: Ctx, { h, mono }: Panel, hint: string): void {
  ground(c, h, FIRMWARE.bg);
  put(c, 'NO SIGNAL', {
    x: W / 2,
    y: h * (hint === '' ? 0.56 : 0.52),
    size: 210,
    ink: '#e2eaff',
    align: 'center',
    max: WIDE,
    mono,
  });
  if (hint !== '') {
    put(c, hint, { x: W / 2, y: h * 0.68, size: 72, ink: FIRMWARE.tones.warn, align: 'center', max: WIDE, mono });
  }
}

/** The parts as POST finds them, large, each with its tick. */
function checks(c: Ctx, m: FirmwareModel, mono: boolean): void {
  for (const [i, text] of m.checks.entries()) {
    const y = 330 + i * 124;
    put(c, text, { x: X0, y, size: 96, ink: FIRMWARE.ink, max: WIDE - 260, mono });
    put(c, 'OK', { x: X1, y, size: 96, ink: FIRMWARE.tones.ok, align: 'right', mono });
  }
}

/** The state in large type, its lines, and the passed parts on one line at the foot. */
function state(c: Ctx, m: FirmwareModel, { h, mono }: Panel): void {
  const ink = toneInk(FIRMWARE, m.tone, FIRMWARE.ink);
  put(c, m.title, { x: X0, y: 370, size: 184, ink, max: WIDE, mono });
  // (a few lines are set large; a job's longer output smaller, so that all of it fits)
  const few = m.lines.length < 4,
    size = few ? 88 : 62;
  for (const [i, text] of m.lines.entries()) {
    put(c, text, { x: X0, y: (few ? 510 : 480) + i * (few ? 108 : 72), size, ink: FIRMWARE.ink, max: WIDE, mono });
  }
  if (m.lines.length < 3) {
    put(c, m.checks.join('   '), { x: X0, y: h - 72, size: 44, ink: FIRMWARE.dim, max: WIDE, mono });
  }
}

function firmware(c: Ctx, m: FirmwareModel, p: Panel): void {
  ground(c, p.h, FIRMWARE.bg);
  put(c, m.maker, { x: X0, y: 118, size: 54, ink: FIRMWARE.accent, max: WIDE, mono: p.mono });
  if (m.title === '') {
    checks(c, m, p.mono);
  } else {
    state(c, m, p);
  }
  if (m.progress !== null) {
    meter(c, { x: X0, y: p.h - 170, w: WIDE, h: 26 }, { k: m.progress, fill: FIRMWARE.accent, track: FIRMWARE.tile });
  }
}

/** The OS loads: its mark large in the middle, its name, the bar. The text monitor has its one ink on black. */
function osBoot(c: Ctx, m: Extract<ScreenModel, { kind: 'os-boot' }>, { h, mono }: Panel): void {
  const l = lookOf(m.tier),
    s = 230,
    ink = mono ? l.mono : l.ink,
    accent = mono ? l.mono : l.accent;
  ground(c, h, mono ? BLACK : l.bg);
  drawOsMark(c, m.tier, { at: { x: W / 2 - s / 2, y: h * 0.17, s }, look: { ink, accent } });
  put(c, m.name, { x: W / 2, y: h * 0.67, size: 124, ink, align: 'center', max: WIDE, mono });
  const bar = { x: W / 2 - 380, y: h * 0.78, w: 760, h: 26 };
  if (mono) {
    box(c, bar, { fill: '#1c2030' });
    box(c, { ...bar, w: bar.w * m.progress }, { fill: ink });
  } else {
    meter(c, bar, { k: m.progress, fill: accent, track: l.tile });
  }
}

/** Draws the card for `m` (every screen but the OS's desk). */
export function paintCard(c: Ctx, m: Exclude<ScreenModel, { kind: 'os' }>, p: Panel): void {
  switch (m.kind) {
    case 'standby': {
      standby(c, p, m.waiting);
      break;
    }
    case 'no-signal': {
      noSignal(c, p, m.hint);
      break;
    }
    case 'firmware': {
      firmware(c, m, p);
      break;
    }
    case 'os-boot': {
      osBoot(c, m, p);
      break;
    }
    case 'dark': {
      ground(c, p.h, '#020306');
      break;
    }
    default: {
      break;
    }
  }
}
