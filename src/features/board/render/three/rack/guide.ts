// The air guide over a server's processors (docs/render/rack.md "Inside a server"): one moulded cover with a tunnel over each heatsink and a low roof over the
// memory, so that the fans' air goes through the fins and not over them. New: a PC has none.
import { Group, Vector2 } from 'three';
import { mat } from '@/core/render/three/materials';
import { decalTop, shapeOf, slab, tex } from '../casekit3d';
import { decalMat } from '../pcbmask3d';
import { block, settled } from './kit';
import type * as kitTypes from './kit';
import { GUIDE, moveAt } from './moves';
import { partOf } from './moving';
import type * as movingTypes from './moving';
import { BOARD, mm } from './plan';
import { BOARD_TOP, CPUS, SINK, boardX } from './serverplan';

/** The guide: its ends along the air, its wall, the roof over a heatsink and over the memory, its foot (mm). */
const G = { z0: -307, z1: -154.5, t: 1.8, high: BOARD_TOP + SINK.h + 4.4, low: 47.6, foot: BOARD_TOP + 1.4 } as const;
/** Half a tunnel's width, and how far its wall leans. */
const HALF = SINK.w / 2 + 3.2,
  LEAN = 5;

/** The roof line, west to east: down at each side, up over each heatsink. `e`: that far inside it. */
function line(e: number): [number, number][] {
  const west = BOARD.x + 1.5 + e,
    east = BOARD.x + BOARD.w - 1.5 - e,
    out: [number, number][] = [
      [west, G.foot],
      [west, G.low - e],
    ];
  for (const c of CPUS) {
    const x = boardX(c),
      a = HALF - e;
    out.push(
      [x - a - LEAN, G.low - e],
      [x - a, G.low + LEAN - e],
      [x - a, G.high - e - 3],
      [x - a + 3, G.high - e],
      [x + a - 3, G.high - e],
      [x + a, G.high - e - 3],
      [x + a, G.low + LEAN - e],
      [x + a + LEAN, G.low - e],
    );
  }
  out.push([east, G.low - e], [east, G.foot]);
  return out;
}

/** What is printed on it: the way of the air, and that it goes on before the server runs. */
const label = (): ReturnType<typeof tex> =>
  tex('server-guide', 512, 384, (c, w, h) => {
    c.fillStyle = '#d6d9de';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#1f6678';
    c.fillRect(0, 0, w, h * 0.22);
    c.fillStyle = '#eef2f4';
    c.font = `700 ${h * 0.13}px sans-serif`;
    c.textBaseline = 'middle';
    c.fillText('AIR GUIDE', w * 0.05, h * 0.115);
    c.fillStyle = '#2a2d32';
    for (const [i, x] of [0.2, 0.5, 0.8].entries()) {
      const y = h * (0.36 + 0.02 * (i % 2));
      c.fillRect(w * x - 11, y + h * 0.13, 22, h * 0.26);
      c.beginPath();
      c.moveTo(w * x - 36, y + h * 0.14);
      c.lineTo(w * x + 36, y + h * 0.14);
      c.lineTo(w * x, y);
      c.fill();
    }
    c.font = `600 ${h * 0.085}px sans-serif`;
    c.textAlign = 'center';
    c.fillText('Fit before power on', w / 2, h * 0.88);
  });

/** The guide, in the server's frame. */
export function guide(L: kitTypes.Looks): movingTypes.Clear {
  const root = new Group(),
    body = new Group(),
    plastic = mat(0x22_24_29, { roughness: 0.62 }),
    ring = [...line(0), ...line(G.t).toReversed()].map(([x, y]) => new Vector2(mm(x), mm(y)));
  root.name = 'server air guide';
  body.add(slab(shapeOf(ring), mm(G.z0), mm(G.z1), plastic, mm(0.3)));
  for (const c of CPUS) {
    const x = boardX(c),
      y = G.high;
    // two ribs across the roof, and the two points a hand takes it by
    for (const z of [-292, -172]) {
      body.add(block({ x: [x - HALF + 5, x + HALF - 5], y: [y - 0.4, y + 1.2], z: [z - 1.2, z + 1.2] }, plastic));
    }
    body.add(
      block({ x: [x - 15, x + 15], y: [y - 0.2, y + 2], z: [-288, -276] }, L.touch, 0.8),
      block({ x: [x - 12, x + 12], y: [y + 2, y + 2.6], z: [-284, -280] }, L.touch, 0.2),
    );
  }
  // the low roof's ribs, along the air
  for (const x of [-203, -194, -76, -67, -53, -44, 73, 82]) {
    body.add(block({ x: [x - 0.7, x + 0.7], y: [G.low - 0.3, G.low + 1.4], z: [G.z0 + 8, G.z1 - 8] }, plastic));
  }
  const at = boardX(CPUS[0]);
  const words = decalMat(label(), { rough: 0.55 });
  body.add(decalTop(-mm(G.high) - 2, mm(at - 27), mm(at + 27), mm(-262), mm(-221.5), words));
  root.add(settled(body));
  return partOf(root, GUIDE, {
    place: (u) => {
      const p = moveAt(GUIDE, u);
      root.position.y = mm(p.rise);
      root.rotation.x = p.tilt;
    },
  });
}
