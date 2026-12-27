/* oxlint-disable import/max-dependencies -- the places of all the parts of a server */
// Where a hand takes hold of the server in view (docs/render/rack.md "The hands"): an unseen box round each part, each empty place and each thing that opens, which
// answers the pointer and gives the outline its shape. The ids of the places are the game's slots (a part's box has its device's id); what opens is `server.<step>`.
import { Box3, Group, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { tag } from '@/core/render/three/pick';
import { DIMM_H } from '../../layout/layout';
import { BUTTONS } from './front';
import { ARM } from './gear/arm';
import { HANGS, JACK_OFF } from './gear/rearleads';
import type * as handpartsTypes from './handparts';
import { holdBox } from './hold';
import type * as kitTypes from './kit';
import { RISER, SLIDE, moveAt } from './moves';
import { BAYS, BOARD, DEPTHS, EARS, SERVER, SUPPLY, mm } from './plan';
import type * as planTypes from './plan';
import { SUPPLY_Y, serverPorts } from './ports';
import type * as posesTypes from './poses';
import { BAY_X, BOARD_TOP, CPUS, DIMMS, FAN_X, MODULE, SINK, SOCKET, boardX, cardRoom, riserSlots } from './serverplan';

type Pose = posesTypes.ServerPose;
type Cords = handpartsTypes.Leads;

/** When the hand reaches a place; how far it is off its rest then (mm up); how much of its height is there (1: all). */
interface Reach {
  when: (p: Pose, cords: Cords) => boolean;
  up?: (p: Pose) => number;
  tall?: (p: Pose) => number;
}
interface Grip extends Reach {
  mesh: threeTypes.Object3D;
  /** The slot, or `server.<step>`; null: the server's own body, which has its name in the rack. */
  id: string | null;
  /** Its middle's height and its own (units). */
  y: number;
  h: number;
}

const always: Reach = { when: () => true },
  shut: Reach = { when: (p) => p.lid === 0 },
  open = (p: Pose): boolean => p.lid === 1,
  bare = (p: Pose): boolean => open(p) && p.guide === 1,
  up = (p: Pose): number => moveAt(RISER, p.riser).rise;
const round = (c: number, half: number): readonly [number, number] => [c - half, c + half];
/** How far the boxes stand out: the drives' in front, the handles' of the ears; the supplies' behind, a loose plug's place. */
const FRONT = 16,
  HANDLE = 46,
  REAR = 34,
  PLUG = 62;

/** A box on the board: the middle of the part from the board's west and rear edges, its size, its height over the board. */
const onBoard = (x: number, y: number, [w, d, h]: readonly [number, number, number]): kitTypes.Block => ({
  x: round(boardX(x), w / 2),
  y: [BOARD_TOP, BOARD_TOP + h],
  z: round(DEPTHS.board - BOARD.d + y, d / 2),
});

export class ServerGrips {
  /** In the server's frame. */
  readonly root = new Group();
  private readonly grips: Grip[] = [];
  private slide = 0;

  constructor(private readonly plan: planTypes.Chassis) {
    this.root.name = 'server grips';
    this.body();
    this.swaps();
    this.inside();
    this.cards();
    this.show(null);
  }

  private add(id: string | null, box: kitTypes.Block, reach: Reach): void {
    const mesh = holdBox(box);
    if (id !== null) {
      tag(mesh, id);
    }
    this.grips.push({ mesh, id, y: mesh.position.y, h: mm(box.y[1] - box.y[0]), ...reach });
    this.root.add(mesh);
  }

  /** The server itself, its two buttons, the handles of its ears, its lid, the cable arm behind the deep one. */
  private body(): void {
    const { d } = this.plan,
      half = SERVER.w / 2,
      x = [-half, half] as const;
    this.add(null, { x, y: [1, SERVER.h - 3], z: [-d, 2] }, shut);
    this.add(null, { x, y: [-1, 1], z: [-d, 2] }, always);
    this.add('server.lid', { x, y: [SERVER.h - 3, SERVER.h + 1], z: [-d, -4] }, shut);
    for (const [id, { x: at, y, r }] of [
      ['server.power', BUTTONS.power],
      ['server.light', BUTTONS.find],
    ] as const) {
      this.add(id, { x: round(at, r + 2.6), y: round(y, r + 3), z: [0, FRONT] }, always);
    }
    for (const side of [-1, 1]) {
      const [a, b] = [side * (half - 2), side * (EARS.w / 2)];
      this.add('server.slide', { x: [Math.min(a, b), Math.max(a, b)], y: [1, SERVER.h], z: [0, HANDLE] }, always);
    }
    if (d > 500) {
      const z = [-d + ARM.outer - 8, -d + ARM.inner] as const,
        reach = (p: Pose): boolean => p.arm === 0 && p.slide === 0;
      this.add('server.arm', { x: [ARM.x - 12, 128], y: round(ARM.y, ARM.tall / 2), z }, { when: reach });
    }
  }

  /** The drives in front, the supplies behind, with the place of a cord that is out. */
  private swaps(): void {
    const { d } = this.plan;
    for (const [k, x] of BAY_X.entries()) {
      this.add(`drive-bay${k}`, { x: round(x, BAYS.pitch / 2 - 0.4), y: [BAYS.y0, BAYS.y1], z: [0, FRONT] }, always);
    }
    for (const [k, y] of SUPPLY_Y.entries()) {
      const x = [SUPPLY.x, SUPPLY.x + SUPPLY.w] as const;
      this.add(`psu-bay${k}`, { x, y: [y, y + SUPPLY.h], z: [-d - REAR, SUPPLY.d - d] }, always);
    }
    this.network();
    for (const [k, [x, y, z]] of serverPorts(this.plan).inlets.entries()) {
      const id = `cable.cord:psu-bay${k}`,
        // (off its inlet a plug hangs beside it: `gear/rearleads.ts`)
        hangs = {
          x: round(x - HANGS.west, 22),
          y: round(y - HANGS.drop * k, 14),
          z: [z - HANGS.far - 34, z - HANGS.far + 24],
        } as const;
      this.add(
        id,
        { x: round(x, 16), y: round(y, 13), z: [z - PLUG, z] },
        { when: (p, cords) => cords[k] === 0 && p.psu[k] === 0 },
      );
      this.add(id, hangs, { when: (p, cords) => cords[k] === 1 && p.psu[k] === 0 });
    }
  }

  /** The network cable's two plugs, in their jacks or off them. */
  private network(): void {
    const [[a, y, z], [b]] = serverPorts(this.plan).lan,
      { far, drop } = JACK_OFF,
      x = [Math.min(a, b) - 9, Math.max(a, b) + 9] as const;
    for (const out of [0, 1]) {
      const low = y - drop * out,
        rear = z - far * out;
      this.add(
        'cable.lan',
        { x, y: [low - 9, low + 24], z: [rear - 22, rear + 2] },
        { when: (_, cords) => cords[2] === out },
      );
    }
  }

  /** Under the lid: the fans, the air guide, and under it the sockets and the sticks. */
  private inside(): void {
    for (const [k, x] of FAN_X.entries()) {
      const box = { x: round(x, 40), y: round(MODULE.y, 40), z: round(DEPTHS.fans, MODULE.d / 2) };
      this.add(`fan-bay${k}`, box, { when: open });
    }
    const guide = {
      x: [BOARD.x + 2, BOARD.x + BOARD.w - 2],
      y: [40, BOARD_TOP + SINK.h + 6],
      z: [-306, DEPTHS.board - 3],
    } as const;
    this.add('server.guide', guide, { when: (p) => open(p) && p.guide === 0 });
    for (const [k, x] of CPUS.entries()) {
      this.add(`socket-s${k}`, onBoard(x, SINK.y, [SOCKET.w, SOCKET.d, 11]), { when: bare });
      // (with none there its place lies under the processor's: the pointer finds the processor, and a heatsink that is let go there goes over it)
      const tall = (p: Pose): number => (p.heatsink[k] === 1 ? 8 / SINK.h : 1);
      this.add(`heatsink-s${k}`, onBoard(x, SINK.y, [SINK.w, SINK.d, SINK.h]), { when: bare, tall });
    }
    for (const [k, x] of DIMMS.entries()) {
      this.add(`dimm${k}`, onBoard(x, SINK.y, [9.6, DIMM_H / mm(1), 34]), { when: bare });
    }
  }

  /** The riser with its grips, and the cards on it once it is up. */
  private cards(): void {
    const { d } = this.plan,
      slots = riserSlots(this.plan),
      xs = slots.map((s) => s.x),
      riser = { x: [Math.min(...xs) - 27, Math.max(...xs) + 20], y: [58, 86], z: [-d + 10, -d + 118] } as const;
    this.add('server.riser', riser, { when: open, up });
    for (const [k, { x, dir, y }] of slots.entries()) {
      const [a, b] = [x + dir * 21, x + dir * 72],
        z = [-d + 2, -d + cardRoom(this.plan)] as const,
        box = { x: [Math.min(a, b), Math.max(a, b)], y: round(y, 11), z } as const;
      this.add(`pcie${k}`, box, { when: (p) => open(p) && p.riser === 1, up });
    }
  }

  /** What each place answers with: the device in it, or the slot. */
  name(idOf: (slot: string) => string): void {
    for (const { mesh, id } of this.grips) {
      if (id !== null && !id.includes('.')) {
        tag(mesh, idOf(id));
      }
    }
  }

  /** The boxes stand by the parts at this pose, with its leads in (0) or out (1); null: no hand is on this server. */
  show(pose: Pose | null, cords: Cords = [0, 0, 0]): void {
    this.root.visible = pose !== null;
    if (!pose) {
      return;
    }
    this.slide = pose.slide;
    for (const { mesh, y, h, when, up: rise, tall } of this.grips) {
      const share = tall?.(pose) ?? 1;
      mesh.visible = when(pose, cords);
      mesh.scale.y = share;
      mesh.position.y = y + mm(rise?.(pose) ?? 0) - (h * (1 - share)) / 2;
    }
  }

  /** Can the hand reach this place now? */
  reaches(slot: string): boolean {
    return this.root.visible && this.grips.some((g) => g.id === slot && g.mesh.visible);
  }

  /** The place of a slot in the world with the server open for it; null: the server has no such place. */
  boxOf(slot: string): Box3 | null {
    const grip = this.grips.find((g) => g.id === slot);
    if (!grip) {
      return null;
    }
    this.root.updateWorldMatrix(true, true);
    const box = new Box3().setFromObject(grip.mesh);
    if (/^(?:drive|psu)/u.test(slot)) {
      return box;
    }
    // (while the server is on its way out: where the place will be)
    const left = mm(this.plan.pull) * (1 - moveAt(SLIDE, this.slide).way);
    return box.translate(new Vector3().setFromMatrixColumn(this.root.matrixWorld, 2).multiplyScalar(left));
  }
}
