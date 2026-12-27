/* oxlint-disable import/max-dependencies -- a processor and its socket are built from the PC's package, screws and small parts */
// A processor's socket and the processor in it (docs/render/rack.md "Inside a server"), in board space. The PC's socket has a lever and a small package; this one is
// a large land grid socket: a load plate held by three screws, a frame of rails under it, the package in a carrier that slides in the rails.
import { Group, Object3D } from 'three';
import type * as threeTypes from 'three';
import { ownMaterials } from '@/core/render/three/artlod';
import { rectBox } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { badgeTex, brushed, decal, screws, shapeOf, slab, tex, tiled } from '../casekit3d';
import { steel } from '../cooler/look';
import { passiveRow, passives } from '../pcbkit3d';
import { decalMat } from '../pcbmask3d';
import { TOP_Z, at, boardBox } from './boardkit';
import { pasteMat } from './heatsink';
import { mould } from './copies';
import { FACE } from './etching';
import { corners, settled } from './kit';
import type * as kitTypes from './kit';
import { PLATE, PROCESSOR, moveAt } from './moves';
import { Captive, partOf } from './moving';
import type * as movingTypes from './moving';
import { mm } from './plan';
import { CPUS, PACKAGE, SINK, SOCKET } from './serverplan';

/** Heights over the board (mm): the socket's floor and rim, the package's substrate, the load plate. */
const H = { floor: 2.2, rim: 3.2, sub: 4.6, plate: 6.2 } as const;
/** How far the load plate and the rail frame stand open (rad). */
const OPEN = 1.95,
  TIP = 0.62;
/** The hinge, at the socket's rear (mm from the board's rear edge). */
const HINGE_Y = SINK.y - SOCKET.d / 2 + 2;

/** The field of spring contacts, or of the package's lands (`lands`): the PC's gold, about 1 mm apart, in two halves with a gap between them. */
const contacts = (lands: boolean): threeTypes.Material =>
  decalMat(
    tex(`server-contacts-${lands ? 'lands' : 'pins'}`, 1024, 1280, (c, w, h) => {
      c.fillStyle = lands ? '#1c4a34' : '#101216';
      c.fillRect(0, 0, w, h);
      const step = w / 54;
      for (let y = step; y < h - step / 2; y += step) {
        if (Math.abs(y - h / 2) > step * 2.4) {
          for (let x = step; x < w - step / 2; x += step) {
            c.fillStyle = '#d4af5f';
            c.fillRect(x - step * 0.27, y - step * 0.27, step * (lands ? 0.62 : 0.34), step * (lands ? 0.62 : 0.5));
          }
        }
      }
    }),
    { rough: 0.35, metal: 0.55 },
  );

const pins = mould(() => contacts(false));

/** A frame in a hinge's own space: its rear edge on the origin, its front to -y. */
function framed(
  o: { w: number; d: number; rim: [side: number, rear: number, front: number]; z: [number, number] },
  m: threeTypes.Material,
): threeTypes.Mesh {
  const { w, d, rim } = o,
    [side, rear, front] = rim;
  const outer = corners([-w / 2, w / 2], [-d, 0]),
    hole = corners([-w / 2 + side, w / 2 - side], [-d + front, -rear]);
  return slab(shapeOf(outer, [hole]), mm(o.z[0]), mm(o.z[1]), m, mm(0.25));
}

/** A group whose origin is the socket's hinge line. */
function hinged(k: number, name: string): Group {
  const g = new Group();
  g.name = name;
  g.position.set(mm(CPUS[k] ?? 0), -mm(HINGE_Y), TOP_Z + mm(H.sub));
  return g;
}

/** What of a socket stands still: its body with the contacts, the stiffening frame round it, the hinge's knuckles, the posts of the plate's screws. */
export function socketBody(g: Group, k: number, L: kitTypes.Looks): void {
  const cx = CPUS[k] ?? 0,
    metal = steel();
  g.add(
    boardBox(at(cx, SINK.y, { w: SOCKET.w + 6, d: SOCKET.d + 6 }), [0, mm(1.2)], { m: metal, round: 0.4 }),
    boardBox(at(cx, SINK.y, { w: SOCKET.w - 8, d: SOCKET.d - 12 }), [mm(1.2), mm(H.floor)], { m: L.plastic }),
  );
  for (const s of [-1, 1]) {
    g.add(
      boardBox(at(cx + s * (PACKAGE.w / 2 + 2.4), SINK.y, { w: 3.6, d: SOCKET.d - 12 }), [mm(H.floor), mm(H.rim)], {
        m: L.plastic,
      }),
      boardBox(at(cx, SINK.y + s * (PACKAGE.d / 2 + 2.4), { w: SOCKET.w - 8, d: 3.6 }), [mm(H.floor), mm(H.rim)], {
        m: L.plastic,
      }),
      boardBox(at(cx + s * 24, HINGE_Y - 1.5, { w: 9, d: 5 }), [mm(1.2), mm(H.plate + 0.4)], { m: metal, round: 0.8 }),
    );
  }
  g.add(decal(at(cx, SINK.y, { w: PACKAGE.w - 2, d: PACKAGE.d - 2 }), TOP_Z + mm(H.floor) + 1, pins(L)));
  for (const x of [-26, 0, 26]) {
    g.add(
      boardBox(at(cx + x, SINK.y + SOCKET.d / 2 - 1, { w: 7, d: 7 }), [mm(1.2), mm(H.plate - 1.4)], {
        m: metal,
        round: 0.6,
      }),
    );
  }
  const spots = [-1, 1].flatMap((s) =>
    [-1, 1].map((t) => ({ x: mm(cx + s * 33.6), y: -mm(SINK.y + t * 46), z: TOP_Z + mm(1.2) })),
  );
  g.add(screws(spots, 'z+', mm(1.8), L.bright));
}

/** The load plate of the socket `k`: a steel frame that holds the lid down by its flange, three captive screws at its front. */
export function loadPlate(k: number): movingTypes.Part {
  const root = hinged(k, `server load plate ${k}`),
    body = new Group(),
    metal = steel(),
    z = H.plate - H.sub - 1.2;
  body.add(framed({ w: SOCKET.w, d: SOCKET.d + 1, rim: [11, 13, 15], z: [z, z + 1.4] }, metal));
  // (its raised ribs, and the tab a finger lifts it by)
  for (const s of [-1, 1]) {
    body.add(rectBox({ x: mm(s * 31 - 1.2), y: mm(8), w: mm(2.4), h: mm(70) }, mm(z + 1.4), mm(z + 2.2), metal));
  }
  body.add(rectBox({ x: mm(9), y: mm(SOCKET.d + 1), w: mm(12), h: mm(4) }, mm(z + 0.3), mm(z + 1.2), metal));
  const spots = [-26, 0, 26].map((x) => ({ x: mm(x), y: -mm(SOCKET.d - 3), z: mm(z + 1.4) })),
    captive = new Captive(spots, screws(spots, 'z+', mm(2.9), steel()));
  root.add(settled(body), captive.root);
  return partOf(root, PLATE, {
    place: (u) => {
      const p = moveAt(PLATE, u);
      for (const [i, s] of [p.s2, p.s1, p.s0].entries()) {
        captive.set(i, s);
      }
      root.rotation.x = -OPEN * p.open;
    },
  });
}

/** The heat spreader: a flange glued to the substrate, a plateau on it with the maker's etching, the paste. In a group of its own: it fades off the die. `etch`: a new one's, with no paste. */
function spreader(etch: threeTypes.Material | null = null): Group {
  const lid = new Group(),
    nickel = mat(0xb9_ba_bf, { metalness: 0.78, roughness: 0.36, map: tiled(brushed(), 1, 1) }),
    body = new Group(),
    top = mm(PACKAGE.top - H.sub),
    plateau = shapeOf(corners([-23.5, 23.5], [-30, 30]));
  body.add(
    rectBox({ x: -mm(27), y: -mm(34), w: mm(54), h: mm(68) }, mm(0.9), mm(1.9), nickel),
    slab(plateau, mm(1.9), top, nickel, mm(0.4)),
  );
  lid.name = 'server cpu lid';
  lid.add(settled(body));
  if (etch !== null) {
    const { w, h } = FACE,
      face = { x: -mm(w / 2), y: -mm(h / 2), w: mm(w), h: mm(h) };
    lid.add(decal(face, top + 0.6, etch));
    return lid;
  }
  const mark = badgeTex('server-cpu', 512, 256, 'axiom', '#3a3e46', null, null, { h: 0.36 }),
    r = { x: -mm(14), y: mm(18.6), w: mm(28), h: mm(10) };
  lid.add(decal(r, top + 0.6, decalMat(mark, { rough: 0.5, metal: 0.4, cut: true })));
  lid.add(decal({ x: -mm(20), y: -mm(28), w: mm(40), h: mm(46) }, top + 1.2, pasteMat()));
  return lid;
}

/** A processor's parts the live die needs (docs/render/rack.md "The die"). */
export interface Processor extends movingTypes.Part {
  lid: threeTypes.Object3D;
  /** All of it that is not the die: an overlay lights it. */
  shell: Group;
  /** Where the die goes: the middle of the substrate's top, z off the board, `userData.size` its room in units. */
  die: Object3D;
}

/** What the two processors share: the frame of rails, the package in its carrier, its lid. */
const packageParts = mould((L: kitTypes.Looks) => {
  const rails = new Group(),
    body = new Group();
  rails.add(framed({ w: 67, d: SOCKET.d - 6, rim: [3, 7, 3.2], z: [-0.4, 0.5] }, L.satin));
  // the package, its middle on the carrier's origin: the substrate with its lands, the small parts round the lid
  const half = { x: PACKAGE.w / 2, y: PACKAGE.d / 2 };
  body.add(rectBox({ x: -mm(half.x), y: -mm(half.y), w: mm(PACKAGE.w), h: mm(PACKAGE.d) }, -mm(0.5), mm(0.9), L.pcb));
  const lands = decal(
    { x: -mm(half.x - 1), y: -mm(half.y - 1), w: mm(PACKAGE.w - 2), h: mm(PACKAGE.d - 2) },
    -mm(0.5) - 1,
    contacts(true),
  );
  lands.rotation.x = Math.PI;
  body.add(lands);
  passives(
    body,
    [-1, 1].flatMap((s) =>
      passiveRow({ x: -mm(22), y: s * mm(half.y - 1), n: 20, step: mm(2.3), pkg: '0402', turn: true }),
    ),
    mm(0.9),
  );
  // (what the lid covers: the die's own capacitors, over and under it)
  passives(
    body,
    [-27, -24, -21, 21, 24, 27].flatMap((y) =>
      passiveRow({ x: -mm(18), y: mm(y), n: 17, step: mm(2.25), pkg: '0402', turn: true }),
    ),
    mm(0.9),
  );
  const slide = mat(0x2a_6f_80, { roughness: 0.5 }),
    wide = PACKAGE.w + 4,
    long = PACKAGE.d + 6,
    frame = framed({ w: wide, d: long, rim: [3, 3, 3.6], z: [0.1, 1.5] }, slide);
  frame.position.y = mm(long / 2);
  body.add(frame, rectBox({ x: -mm(13), y: mm(long / 2 - 0.4), w: mm(26), h: mm(8) }, mm(0.3), mm(1.3), slide));
  return { rails: settled(rails), body: settled(body), lid: spreader() };
});

/** A new processor in its carrier, its middle on the origin, with this etching on its lid (`lidEtch`): as the shop shows it. */
export function packaged(L: kitTypes.Looks, etch: threeTypes.Material): Group {
  return new Group().add(packageParts(L).body.clone(), spreader(etch));
}

/** The processor of the socket `k`: the frame of rails, the carrier with the package in it. */
export function processor(k: number, L: kitTypes.Looks): Processor {
  const root = hinged(k, `server cpu ${k}`),
    shared = packageParts(L),
    [rails, body, lid] = [shared.rails.clone(), shared.body.clone(), shared.lid.clone()],
    carrier = new Group(),
    shell = new Group(),
    die = new Object3D(),
    midY = -mm(SINK.y - HINGE_Y);
  // (it fades off its die, and the other processor's does not)
  ownMaterials(lid);
  die.name = `server cpu die ${k}`;
  die.position.z = mm(0.9);
  die.userData['size'] = { w: mm(44), h: mm(56) };
  carrier.position.y = midY;
  shell.add(body, lid);
  carrier.add(shell, die);
  root.add(rails, carrier);
  const part = partOf(root, PROCESSOR, {
    anchors: [carrier, lid],
    fades: [carrier],
    place: (u) => {
      const p = moveAt(PROCESSOR, u);
      root.rotation.x = -TIP * p.tip;
      // (in the tipped frame: out along the rails, then up off them)
      carrier.position.set(0, midY - mm(p.slide), mm(p.rise));
    },
  });
  return { ...part, lid, shell, die };
}
