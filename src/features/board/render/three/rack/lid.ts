// A server's lid (docs/render/rack.md "The movements"): a steel sheet on hooks, with a lever in its middle. The lever turns up and its cam drives the lid back off
// its hooks; then the lid lifts.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { SEG, drum } from '@/core/render/three/geometry';
import { decalTop, perforatedFlatRun, shapeOf, slab, tex } from '../casekit3d';
import { debossMat } from '../casekit/maps';
import { decalMat } from '../pcbmask3d';
import { block, corners, settled } from './kit';
import type * as kitTypes from './kit';
import { LID, moveAt } from './moves';
import { partOf } from './moving';
import type * as movingTypes from './moving';
import { SERVER, mm } from './plan';

/** The lever's pocket: across, its rear and its front end (mm before the rear), and the lever's pin in it. */
const POCKET = { w: 46, z0: 246, z1: 200 } as const;
const PIN = { z: 238, y: SERVER.h - 1.6 } as const;
/** How far the lever turns up (rad). */
const UP = 1.75;

/** A rect of the sheet, before it is laid down: y runs to the rear. */
const flat = (x: readonly [number, number], [z0, z1]: readonly [number, number]): threeTypes.Vector2[] =>
  corners(x, [-z0, -z1]);

/** The lever: a flat handle on its pin, a cam at its foot, the arrow that says which way it turns. */
function lever(L: kitTypes.Looks): Group {
  const g = new Group(),
    body = new Group();
  g.name = 'server lid lever';
  body.add(
    block({ x: [-17, 17], y: [-1, 1.4], z: [-3, 33] }, L.touch, 0.8),
    block({ x: [-9, 9], y: [-4, 0.4], z: [-4, 4] }, L.touch, 0.8),
  );
  for (const x of [-19.6, 15.4]) {
    const pin = drum({ x: 0, y: 0, z0: 0, z1: mm(4.2), r: mm(1.6), sides: SEG.part }, L.bright);
    pin.rotation.set(0, 0, Math.PI / 2);
    pin.position.set(mm(x + 2.1), 0, 0);
    body.add(pin);
  }
  const arrow = tex('server-lid-arrow', 128, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.strokeStyle = '#e8eef0';
    c.fillStyle = '#e8eef0';
    c.lineWidth = 11;
    c.beginPath();
    c.arc(w * 0.5, h * 0.62, w * 0.28, Math.PI, Math.PI * 1.9);
    c.stroke();
    c.beginPath();
    c.moveTo(w * 0.62, h * 0.6);
    c.lineTo(w * 0.98, h * 0.58);
    c.lineTo(w * 0.8, h * 0.84);
    c.fill();
  });
  body.add(decalTop(-mm(1.4) - 1, -mm(8), mm(8), mm(9), mm(25), decalMat(arrow, { cut: true })));
  g.add(settled(body));
  return g;
}

/** The pocket the lever lies in: its floor and its four walls. */
function pocket(body: Group, L: kitTypes.Looks): void {
  const { h } = SERVER,
    half = POCKET.w / 2,
    x = [-half, half] as const,
    y = [h - 6.4, h - 0.2] as const,
    z = [-POCKET.z0, -POCKET.z1] as const;
  body.add(block({ x, y: [h - 6.4, h - 5.8], z }, L.satin));
  for (const s of [-half, half]) {
    body.add(block({ x: [s - 0.4, s + 0.4], y, z }, L.satin));
  }
  for (const e of z) {
    body.add(block({ x, y, z: [e - 0.4, e + 0.4] }, L.satin));
  }
}

/** The sheet with its pocket, its turned edges, its vents over the fans, the maker's mark. */
function plateOf(L: kitTypes.Looks, d: number): Group {
  const body = new Group(),
    { w, h, sheet } = SERVER,
    half = w / 2,
    top = mm(h),
    // the sheet, open over the lever's pocket
    outer = flat([-half, half], [-d, -1]),
    hole = flat([-POCKET.w / 2, POCKET.w / 2], [-POCKET.z0, -POCKET.z1]),
    plate = slab(shapeOf(outer, [hole]), 0, mm(sheet), L.steel, mm(0.3));
  plate.rotation.x = -Math.PI / 2;
  plate.position.y = top - mm(sheet);
  body.add(plate);
  pocket(body, L);
  for (const s of [-1, 1]) {
    // the turned edge that runs on the chassis' wall
    body.add(
      block({ x: s < 0 ? [-half, -half + 0.9] : [half - 0.9, half], y: [h - 9, h - 0.4], z: [-d, -4] }, L.steel),
    );
  }
  const vent: [number, number, number, number] = [mm(-half + 14), mm(half - 14), mm(-104), mm(-86)],
    vents = perforatedFlatRun(top, [vent], 'slot', mm(7), 0x95_9a_a3, { metal: 0.6 }),
    maker = debossMat('server-lid', 'hako', 512, 128, '#2a2d32', '#b9bac0');
  body.add(...vents.children, decalTop(-top - 1, mm(-46), mm(46), mm(-300), mm(-277), maker));
  return settled(body);
}

/** The lid of a server `d` deep, in the server's frame. */
export function lidOf(L: kitTypes.Looks, d: number): movingTypes.Part {
  const root = new Group();
  root.name = 'server lid';
  const handle = lever(L);
  handle.position.set(0, mm(PIN.y), mm(-PIN.z));
  root.add(plateOf(L, d), handle);
  return partOf(root, LID, {
    anchors: [handle],
    place: (u) => {
      const p = moveAt(LID, u);
      handle.rotation.x = -UP * p.lever;
      // (its rear end leads: it tilts about its front edge)
      root.position.set(0, mm(p.rise), -mm(p.back));
      root.rotation.x = p.tilt;
    },
  });
}
