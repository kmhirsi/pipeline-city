// The ways of the power and of the data in a server, as an overlay draws them (docs/render/rack.md "The overlays"): from the two supplies over the copper bars into
// the board, by the regulators to each processor, to the memory, the riser, the fans and the drives; and the data between the same parts and the jacks. In mm in the
// server's frame; what each carries comes from the state. Pure: no Three.
import type * as powerscaleTypes from '@/core/render/three/powerscale';
import { BAYS, BOARD, DEPTHS, SUPPLY, mm } from './plan';
import type * as planTypes from './plan';
import { SUPPLY_Y, serverPorts } from './ports';
import { BOARD_TOP, CPUS, DIMMS, FAN_X, SINK, SOCKET, boardX, riserSlots, supplyFront } from './serverplan';
import type * as stateTypes from './state';

type V3 = readonly [x: number, y: number, z: number];
export interface Run {
  id: string;
  pts: [number, number, number][];
  tone: powerscaleTypes.Role;
  /** Its share of the scale's top (0 to 1) in a state. */
  load: (s: stateTypes.ServerState) => number;
  /** A thin branch. */
  thin: boolean;
}

/** What the parts take (W): at rest, and more at full work. */
const WATTS = { cpu: [38, 165], memory: [12, 24], card: [14, 70], fan: [2, 14], drive: [2.4, 5] } as const;
const takes = ([rest, more]: readonly [number, number], work: number): number => rest + more * work;
/** What a server draws with all of it at full work (W): the top of the scale. */
const FULL = 640;

const on = (s: stateTypes.ServerState): boolean => s.power === 'on';
const sum = (a: readonly number[]): number => a.reduce((n, x) => n + x, 0);
const mean = (a: readonly number[]): number => sum(a) / Math.max(1, a.length);

/** The draw of each part of a server in a state (W). A part that failed takes none. */
export const drawOf = (s: stateTypes.ServerState): Record<'cpu' | 'memory' | 'card' | 'fan' | 'drive', number[]> => {
  const live = on(s);
  return {
    cpu: s.cpus.map((c) => (live ? takes(WATTS.cpu, c.work) : 0)),
    memory: s.memory.map((c) => (live ? takes(WATTS.memory, c.work) : 0)),
    card: s.cards.map((c) => (live ? takes(WATTS.card, c.work) : 0)),
    fan: s.fans.map((f) => (live && !f.failed ? takes(WATTS.fan, f.speed) : 0)),
    drive: s.drives.map((x) => (live && !x.failed ? takes(WATTS.drive, x.work) : 0)),
  };
};
/** A draw's place on the scale: a root, as on the PC's (`levelOf`), so a few watts still show. */
export const levelIn = (w: number): number => (w > 0.05 ? Math.min(1, Math.sqrt(w / FULL) * 1.15) : 0);

/** On the board's copper, and how the lines pass over the sockets' sides. */
const Y = BOARD_TOP + 1.2;
/** The board's front lane, before the regulators; the regulators; the lanes behind the sockets. */
const LANE = { front: DEPTHS.board - 7, vrm: DEPTHS.board - BOARD.d + 226, east: BOARD.x + BOARD.w - 7 } as const;
const CPU_Z = DEPTHS.board - BOARD.d + SINK.y;

const run = (
  id: string,
  pts: readonly V3[],
  { tone = 'use', thin = false, load }: Pick<Run, 'load'> & Partial<Pick<Run, 'tone' | 'thin'>>,
): Run => ({ id, pts: pts.map(([x, y, z]) => [mm(x), mm(y), mm(z)]), tone, thin, load });

/** Where the two copper bars from the supplies' board to the mainboard lie. */
const barsOf = (d: number): readonly [number, number] => [supplyFront(d) + 27.5, supplyFront(d) + 43.5];

/** From each supply over its bar into the board. */
const supplyRuns = (d: number): Run[] =>
  ([0, 1] as const).map((k) => {
    const zk = barsOf(d)[k],
      z = supplyFront(d) + 11,
      x = SUPPLY.x + SUPPLY.w / 2;
    return run(
      `supply ${k}`,
      [
        [x, SUPPLY_Y[k] + 12, z - 60],
        [x, SUPPLY_Y[k] + 8, z + 5],
        [x, 15, zk],
        [90, 15, zk],
        [LANE.east, Y, zk],
        [LANE.east, Y, LANE.front],
      ],
      { tone: 'hub', load: (s) => levelIn(s.supplies[k]?.watts ?? 0) },
    );
  });

/** To the processor `k` by its regulators, and to its memory. */
function cpuRuns(k: number, c: number): Run[] {
  const x = boardX(c),
    load = (s: stateTypes.ServerState): number => levelIn(drawOf(s).cpu[k] ?? 0);
  const out: Run[] = [
    run(
      `cpu ${k}`,
      [
        [LANE.east, Y, LANE.front - 2.4 * k],
        [x, Y, LANE.front - 2.4 * k],
        [x, Y, LANE.vrm + 6],
      ],
      { tone: 'hub', load },
    ),
  ];
  for (const dx of [-27, -14, 0, 14, 27]) {
    out.push(
      run(
        `cpu ${k} phase ${dx}`,
        [
          [x, Y, LANE.vrm + 6],
          [x + dx, Y, LANE.vrm + 2],
          [x + dx, Y, LANE.vrm - 20],
          [x + dx * 0.7, BOARD_TOP + 5, CPU_Z + SOCKET.d / 2 - 14],
          [x + dx * 0.5, BOARD_TOP + 8.6, CPU_Z + 4],
        ],
        { thin: true, load },
      ),
    );
  }
  for (const o of [0, 1, 2, 3]) {
    const mx = boardX(DIMMS[4 * k + o] ?? 0);
    out.push(
      run(
        `memory ${k} ${o}`,
        [
          [x + (o < 2 ? -30 : 30), Y, LANE.vrm + 6],
          [mx, Y, LANE.vrm],
          [mx, BOARD_TOP + 5, CPU_Z + 40],
          [mx, BOARD_TOP + 9, CPU_Z],
        ],
        { thin: true, load: (s) => levelIn((drawOf(s).memory[k] ?? 0) / 4) },
      ),
    );
  }
  return out;
}

/** The power of a server `d` deep. */
export function powerRuns({ d }: Pick<planTypes.Chassis, 'd'>): Run[] {
  const [slot] = riserSlots({ d }),
    rx = (slot?.x ?? 0) + 1,
    rz = -d + 64,
    [bar] = barsOf(d),
    n = riserSlots({ d }).length,
    cards = (s: stateTypes.ServerState): number => sum(drawOf(s).card.slice(0, n));
  return [
    ...supplyRuns(d),
    ...CPUS.flatMap((c, k) => cpuRuns(k, c)),
    run(
      'riser',
      [
        [LANE.east, Y, bar],
        [LANE.east, Y, rz + 34],
        [rx, Y, rz + 34],
        [rx, 20, rz],
        [rx, slot?.y ?? 40, rz],
      ],
      { load: (s) => levelIn(cards(s)) },
    ),
    run(
      'front',
      [
        [LANE.east, Y, LANE.front],
        [104, 6, DEPTHS.fans + 2],
        [104, 6, DEPTHS.cage - 3],
        [57, 8, DEPTHS.cage - 3],
        [-209, 8, DEPTHS.cage - 3],
      ],
      { load: (s) => levelIn(sum(drawOf(s).drive)) },
    ),
    ...FAN_X.map((x, k) =>
      run(
        `fan ${k}`,
        [
          [LANE.east, Y, LANE.front],
          [x + 25, Y, LANE.front + 3],
          [x + 25, 30, LANE.front + 5],
        ],
        { thin: true, load: (s) => levelIn(drawOf(s).fan[k] ?? 0) },
      ),
    ),
  ];
}

const socketX = [boardX(CPUS[0]), boardX(CPUS[1])] as const,
  SIDE = SOCKET.w / 2;
const data = (load: Run['load'], thin = false): Pick<Run, 'load' | 'tone' | 'thin'> => ({ load, thin, tone: 'hub' });

/** The link between the two processors: a few lanes, half of them each way. */
const linkRuns = (): Run[] =>
  [-18, -6, 6, 18].map((o, i) => {
    const pts: V3[] = [
      [socketX[0] + SIDE, Y, CPU_Z + o],
      [socketX[1] - SIDE, Y, CPU_Z + o],
    ];
    return run(
      `link ${o}`,
      i % 2 === 0 ? pts : pts.toReversed(),
      data((s) => (on(s) ? (s.cpus[0]?.work ?? 0) : 0), true),
    );
  });

/** Between a processor and its memory, both ways. */
const memoryRuns = (k: 0 | 1): Run[] =>
  [0, 1, 2, 3].flatMap((o) =>
    [-34, 26].map((dz) => {
      const mx = boardX(DIMMS[4 * k + o] ?? 0),
        pts: V3[] = [
          [mx, BOARD_TOP + 6, CPU_Z + dz],
          [mx, Y, CPU_Z + dz * 0.8],
          [socketX[k] + (o < 2 ? -SIDE : SIDE) * 0.85, Y, CPU_Z + dz * 0.5],
        ];
      return run(
        `memory ${k} ${o} ${dz}`,
        dz > 0 ? pts : pts.toReversed(),
        data((s) => (on(s) ? (s.memory[k]?.work ?? 0) : 0), true),
      );
    }),
  );

/** A bank of drives to its own processor: along the backplane, under the fans, over the board. */
function driveRun(k: 0 | 1): Run {
  const end = BAYS.x[k] + BAYS.n * BAYS.pitch,
    x = socketX[k];
  return run(
    `drives ${k}`,
    [
      [BAYS.x[k] + 6, 12, DEPTHS.cage - 3],
      [end, 12, DEPTHS.cage - 3],
      [end, 6, DEPTHS.fans],
      [end, Y, LANE.front - 3],
      [x + 34, Y, LANE.vrm - 8],
      [x + 26, Y, CPU_Z + 40],
    ],
    data((s) => (on(s) ? mean(s.drives.slice(k * BAYS.n, (k + 1) * BAYS.n).map((v) => v.work)) : 0)),
  );
}

/** The data of a server `d` deep: its light is the work of the parts it goes between. */
export function dataRuns({ d }: Pick<planTypes.Chassis, 'd'>): Run[] {
  const slots = riserSlots({ d }),
    [slot] = slots,
    rx = (slot?.x ?? 0) + 1,
    cards = (s: stateTypes.ServerState): number =>
      on(s) ? mean(s.cards.slice(0, slots.length).map((c) => c.work)) : 0;
  return [
    ...linkRuns(),
    ...memoryRuns(0),
    ...memoryRuns(1),
    driveRun(0),
    driveRun(1),
    run(
      'riser',
      [
        [socketX[1] - 20, Y, CPU_Z - 44],
        [rx, Y, -d + 118],
        [rx, 20, -d + 70],
        [rx, slot?.y ?? 40, -d + 70],
      ],
      data(cards),
    ),
    ...serverPorts({ d }).lan.map(([x], k) =>
      run(
        `jack ${k}`,
        [
          [x, 14, -d + 4],
          [x, Y, -d + 22],
          [boardX(24), Y, -d + 44],
          [socketX[0] - 10 + 8 * k, Y, CPU_Z - 46],
        ],
        data(cards, true),
      ),
    ),
  ];
}
