/* oxlint-disable unicorn/no-array-fill-with-reference-type -- Graphics.fill takes a fill style, it is not Array.fill */
import { Container, Graphics } from 'pixi.js';
import * as layout from './layout/layout';
import { brandLockup } from '../../room/render/shell/casedecor';
import { box, disc, label, mix } from '@/core/render/ink';
import type * as devices from './devices';
import type { Theme } from '@/core/render/theme';

// The two monitors as flat art (the shop's thumbnails), at the design size of `MONITOR_D`, after their 3D bodies: the graphics one
// (`monitor3d.ts`) is a dark slab with a border of 7 mm on a square column, the text one (`monitorterm.ts`) a bone shell with a wide bezel.

const M = layout.MONITOR_D;
const CX = M.w / 2;
/** The desk under the monitor. */
const DESK = M.h + layout.MON_STAND / layout.MONITOR_K;
/** One millimetre at the design size. */
const MM = 23 / layout.MONITOR_K;
/** The text monitor's top: it is lower than the graphics one, on the same bottom edge. */
const TEXT_TOP = M.h - layout.TEXT_D.h;

interface Look {
  shell: string;
  bezel: string;
  ink: string;
  /** The shell's outline, the radius of its corners, and the screen in it. */
  panel: layout.Rect;
  rad: number;
  screen: layout.Rect;
  /** Half the width of the neck at its top and at the foot, and of the foot. */
  neck: [number, number];
  foot: number;
}

const GRAPHICS: Look = {
  shell: '#23262d',
  bezel: '#0a0b0e',
  ink: '#c9ced6',
  panel: { x: 0, y: 0, w: M.w, h: M.h },
  rad: 30,
  screen: { x: M.border, y: M.border, w: layout.SCREEN_D.w, h: layout.SCREEN_D.h },
  neck: [39 * MM, 39 * MM],
  foot: 139.5 * MM,
};

const TEXT: Look = {
  shell: '#d6d1c2',
  bezel: '#d6d1c2',
  ink: '#3c3f46',
  panel: { x: CX - 239 * MM, y: TEXT_TOP, w: 478 * MM, h: layout.TEXT_D.h },
  rad: 66,
  screen: { x: CX - 223 * MM, y: TEXT_TOP + 14 * MM, w: 446 * MM, h: 278.75 * MM },
  neck: [15 * MM, 17 * MM],
  foot: 125 * MM,
};

/** The stand: the neck behind the panel, down to a flat foot on the desk. */
function stand(g: Graphics, l: Look): void {
  const [top, low] = l.neck,
    y = M.h - 20,
    foot = DESK - 11 * MM;
  box(g, CX - l.foot - 20, DESK - 14, l.foot * 2 + 40, 30, 15, { fill: '#000000', fa: 0.25 });
  g.poly([CX - top, y, CX + top, y, CX + low, foot, CX - low, foot]).fill({ color: mix(l.shell, '#000000', 0.28) });
  g.poly([CX - top, y, CX - top * 0.3, y, CX - low * 0.3, foot, CX - low, foot]).fill({
    color: '#ffffff',
    alpha: 0.12,
  });
  box(g, CX - l.foot, foot, l.foot * 2, 11 * MM, 5 * MM, { fill: mix(l.shell, '#000000', 0.12) });
  box(g, CX - l.foot + 20, foot + 4, l.foot * 2 - 40, 10, 5, { fill: '#ffffff', fa: 0.25 });
}

/** The shell, lit along its top edge, and the screen in it: a prompt on the text monitor, a soft field with its mark on the other. */
function panel(g: Graphics, l: Look, gfx: boolean): void {
  const { panel: p, screen: s } = l;
  box(g, p.x, p.y, p.w, p.h, l.rad, { fill: l.bezel, stroke: mix(l.shell, '#000000', 0.35), lw: 6 });
  g.roundRect(p.x + 5, p.y + 5, p.w - 10, p.h - 10, l.rad - 4).stroke({ width: 5, color: '#ffffff', alpha: 0.18 });
  box(g, s.x - 8, s.y - 8, s.w + 16, s.h + 16, 12, { fill: '#050608' });
  box(g, s.x, s.y, s.w, s.h, 6, { fill: gfx ? '#16303c' : '#0b0f10' });
  if (gfx) {
    disc(g, CX, s.y + s.h * 0.42, 250, { fill: '#8fd8cf' });
    disc(g, CX + 110, s.y + s.h * 0.42 - 60, 215, { fill: '#16303c' });
    box(g, CX - 420, s.y + s.h * 0.72, 840, 44, 22, { fill: '#ffffff', fa: 0.16 });
    box(g, CX - 420, s.y + s.h * 0.72, 520, 44, 22, { fill: '#8fd8cf' });
    return;
  }
  for (const [k, w] of [1150, 820, 1430].entries()) {
    box(g, s.x + 190, s.y + 220 + k * 190, w, 74, 10, { fill: '#c9d6c8', fa: k === 0 ? 0.95 : 0.45 });
  }
  box(g, s.x + 190, s.y + 220 + 3 * 190, 110, 100, 6, { fill: '#e9b64c' });
}

/** The chin: the maker's lockup (`core/render/brands`, as on the 3D monitors), the text monitor's keys, the power light. */
function chin(g: Graphics, labels: Container, view: { l: Look; gfx: boolean; led: string }): void {
  const { l, gfx, led } = view,
    { panel: p, screen: s } = l,
    y = (s.y + s.h + p.y + p.h) / 2;
  brandLockup(labels, 'hikari', { x: gfx ? CX : p.x + 480, y, h: gfx ? 36 : 62, ink: l.ink });
  for (const k of gfx ? [] : [0, 1, 2, 3]) {
    box(g, p.x + p.w - (128 - k * 21) * MM, y - 4 * MM, 16 * MM, 8 * MM, 8, { fill: '#2a2d32' });
  }
  disc(g, p.x + p.w - 27 * MM, y, gfx ? 9 : 16, { fill: led });
}

/** `gfx`: the graphics display (`display1`), else the text one (`display0`). */
export function monitorArt(T: Theme, on: boolean, gfx = false): devices.Part {
  const root = new Container(),
    labels = new Container();
  const g = new Graphics(),
    l = gfx ? GRAPHICS : TEXT;
  root.addChild(g);
  // drawn at its design size and scaled up into place
  root.position.set(layout.MONITOR.x, layout.MONITOR.y);
  root.scale.set(layout.MONITOR_K);
  stand(g, l);
  panel(g, l, gfx);
  chin(g, labels, { l, gfx, led: on ? T.st : T.mute });
  // no sockets: the monitor's video cable and its mains cord are built in and come out from behind it
  labels.addChild(label(gfx ? 'GRAPHICS MONITOR' : 'CLI MONITOR', 20, l.panel.y - 40, 56, T.ink, { a: 0.8 }));
  root.addChild(labels);
  return { root };
}
