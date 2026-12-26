// The screens with no OS desk on them: standby, no signal, the firmware's text, the OS's boot. One thing in the middle or at the left in large
// type, a line or two under it, nothing else.
import { drawMark, BRANDS } from '@/core/render/brands';
import { ground, H, meter, put, W, X0, X1 } from './kit';
import { drawOsMark, FIRMWARE, lookOf, toneInk } from './looks';
import type { ScreenModel } from './screenmodel';
import type { Ctx, FirmwareModel } from './types';

const BLACK = '#030408',
  WIDE = X1 - X0;

function standby(c: Ctx, waiting: boolean): void {
  ground(c, H, BLACK);
  const mh = H * 0.2,
    ink = waiting ? '#8c9bc6' : '#566393';
  drawMark(c, 'pipeline', { x: W / 2 - (mh * BRANDS.pipeline.aspect) / 2, y: H * 0.42, h: mh, ink });
  if (!waiting) {
    put(c, 'STANDBY', { x: W / 2, y: H * 0.7, size: 54, ink, align: 'center' });
  }
}

function noSignal(c: Ctx, hint: string): void {
  ground(c, H, FIRMWARE.bg);
  const y = H * (hint === '' ? 0.56 : 0.52);
  put(c, 'NO SIGNAL', { x: W / 2, y, size: 210, ink: '#e2eaff', align: 'center', max: WIDE });
  if (hint !== '') {
    put(c, hint, { x: W / 2, y: H * 0.68, size: 72, ink: FIRMWARE.tones.warn, align: 'center', max: WIDE });
  }
}

/** The parts as POST finds them, large, each with its tick. */
function checks(c: Ctx, m: FirmwareModel): void {
  for (const [i, text] of m.checks.entries()) {
    const y = 330 + i * 124;
    put(c, text, { x: X0, y, size: 96, ink: FIRMWARE.ink, max: WIDE - 260 });
    put(c, 'OK', { x: X1, y, size: 96, ink: FIRMWARE.tones.ok, align: 'right' });
  }
}

/** The state in large type, its lines, and the passed parts on one line at the foot. */
function state(c: Ctx, m: FirmwareModel): void {
  const ink = toneInk(FIRMWARE, m.tone, FIRMWARE.ink);
  put(c, m.title, { x: X0, y: 370, size: 184, ink, max: WIDE });
  // (a few lines are set large; a job's longer output smaller, so that all of it fits)
  const few = m.lines.length < 4,
    size = few ? 88 : 62;
  for (const [i, text] of m.lines.entries()) {
    put(c, text, { x: X0, y: (few ? 510 : 480) + i * (few ? 108 : 72), size, ink: FIRMWARE.ink, max: WIDE });
  }
  if (m.lines.length < 3) {
    put(c, m.checks.join('   '), { x: X0, y: H - 72, size: 44, ink: FIRMWARE.dim, max: WIDE });
  }
}

function firmware(c: Ctx, m: FirmwareModel): void {
  ground(c, H, FIRMWARE.bg);
  put(c, m.maker, { x: X0, y: 118, size: 54, ink: FIRMWARE.accent, max: WIDE });
  if (m.title === '') {
    checks(c, m);
  } else {
    state(c, m);
  }
  if (m.progress !== null) {
    meter(c, { x: X0, y: H - 170, w: WIDE, h: 26 }, { k: m.progress, fill: FIRMWARE.accent, track: FIRMWARE.tile });
  }
}

/** The OS loads: its mark large in the middle, its name, the bar. */
function osBoot(c: Ctx, m: Extract<ScreenModel, { kind: 'os-boot' }>): void {
  const { ink, accent, bg, tile } = lookOf(m.tier),
    s = 230;
  ground(c, H, bg);
  drawOsMark(c, m.tier, { at: { x: W / 2 - s / 2, y: H * 0.17, s }, look: { ink, accent } });
  put(c, m.name, { x: W / 2, y: H * 0.67, size: 124, ink, align: 'center', max: WIDE });
  meter(c, { x: W / 2 - 380, y: H * 0.78, w: 760, h: 26 }, { k: m.progress, fill: accent, track: tile });
}

/** Draws the card for `m` (every screen but the OS's desk). */
export function paintCard(c: Ctx, m: Exclude<ScreenModel, { kind: 'os' }>): void {
  switch (m.kind) {
    case 'standby': {
      standby(c, m.waiting);
      break;
    }
    case 'no-signal': {
      noSignal(c, m.hint);
      break;
    }
    case 'firmware': {
      firmware(c, m);
      break;
    }
    case 'os-boot': {
      osBoot(c, m);
      break;
    }
    default: {
      break;
    }
  }
}
