// The display and the status light of the indoor unit. On: the temperature that it holds, and the share of its limit that it moves. At its limit: the room's
// temperature, in amber. Off: a dim light alone. No power: nothing.
import { bar, word } from '@/features/board/render/three/rack/gear/panel';
import { LAMP } from '@/features/board/render/three/rack/gear/lamps';
import type { Cover } from './cover';
import type { Look } from './look';
import type * as planTypes from './plan';

const INK = '#c9f3ff',
  WARN = '#ffb547',
  DIM = '#5f93a6';

/** The small display: the temperature, and a bar. */
function small(c: CanvasRenderingContext2D, { w, h }: planTypes.Form['display'], l: Look): void {
  const limit = l.mode === 'limit',
    color = limit ? WARN : INK;
  word(c, `${limit ? l.roomC : l.targetC}°`, { x: w / 2 + 1, y: h * 0.42, size: h * 0.66, color, align: 'center' });
  bar(c, l.load, { x: w * 0.2, y: h * 0.82, w: w * 0.6, h: h * 0.08, color });
}

/** The big one: what it holds, the room, and the watts it takes. */
function big(c: CanvasRenderingContext2D, { w, h }: planTypes.Form['display'], l: Look): void {
  const limit = l.mode === 'limit',
    color = limit ? WARN : INK;
  word(c, `${l.targetC}°`, { x: 6, y: h * 0.42, size: h * 0.62, color });
  word(c, `room ${l.roomC}°`, { x: w - 5, y: h * 0.26, size: h * 0.2, color: limit ? WARN : DIM, align: 'right' });
  word(c, `${l.drawW} W`, { x: w - 5, y: h * 0.56, size: h * 0.26, color: INK, align: 'right' });
  bar(c, l.load, { x: 6, y: h * 0.83, w: w - 11, h: h * 0.07, color });
}

/** Shows the state; `t`: the calm clock (s), by which the light at the limit breathes. */
export function showOn({ panel, lamps, form }: Cover, look: Look, t: number): void {
  const { mode } = look,
    lit = mode !== 'dead' && mode !== 'off',
    key = lit ? `${mode === 'limit'} ${look.targetC} ${look.roomC} ${look.drawW} ${Math.round(look.load * 10)}` : '';
  panel.say(key, (c) => {
    (form.glass ? big : small)(c, form.display, look);
  });
  if (mode === 'dead') {
    lamps.set(0, LAMP.green, 0);
  } else if (mode === 'off') {
    lamps.set(0, LAMP.amber, 0.12);
  } else {
    lamps.set(0, mode === 'limit' ? LAMP.amber : LAMP.green, mode === 'limit' ? 0.9 + 0.5 * Math.sin(t * 3) : 1.1);
  }
}
