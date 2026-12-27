/* oxlint-disable import/max-dependencies -- the light of an overlay joins the lines, the plates and the air */
// The light of one overlay on one rack as it stands, by the PC's own meshes: the leads as lines of power or of the network, a plate on each device, the air at the
// servers' two ends as ribbons. Built again when a lead or a server moves (`racklens.ts`).
import { Group } from 'three';
import { NetFlows } from '@/features/network/render/lens/flows';
import { Ribbons } from '../../air/ribbons';
import { PowerFlows } from '../../power/flows';
import type * as netTypes from '../../power/net';
import type * as nearTypes from '../near';
import { mm } from '../plan';
import { RackBreath } from './breath';
import { HOT, platesOf } from './plates';
import type * as platesTypes from './plates';
import { netLines, netLives, powerLevels, powerLines } from './wires';
import type * as wiresTypes from './wires';
import type * as wordsTypes from './words';

const NONE: ReadonlySet<string> = new Set();
/** The plate of a device: a thin edge and a breath of light, so what it is still shows under it. */
const LOOK = { fill: 0.04, edge: 0.035, idle: 0.1 };

/** Each value above nothing is lit. */
const lit = (a: readonly number[]): Uint8Array => Uint8Array.from(a, (v) => (v > 0 ? 1 : 0));

/** The plates as the power overlay's places. */
const nodesOf = (plates: readonly platesTypes.Plate[]): netTypes.PowerNode[] =>
  plates.map(({ id, role, face: { at, half } }) => ({
    id,
    role,
    at: [mm(at[0]), mm(at[1]), mm(at[2])],
    ex: [mm(half[0]), 0, 0],
    ey: [0, mm(half[1]), 0],
    round: mm(6),
    watts: () => 0,
    state: () => 'on',
  }));

/** The light of one overlay on one rack as it stands: built again when a lead or a server moves. */
export class Light {
  readonly root = new Group();
  private readonly plates: platesTypes.Plate[];
  private readonly lines: netTypes.PowerLine[];
  private readonly wires: wiresTypes.NetWire[];
  private readonly flows: PowerFlows;
  private readonly net: NetFlows | null;
  private readonly breath: RackBreath | null;
  private readonly ribbons: Ribbons | null;
  private now: wordsTypes.RackNow | null = null;

  constructor(
    readonly mode: wordsTypes.LensMode,
    wiring: wiresTypes.Wiring,
    shut: readonly platesTypes.Shut[],
  ) {
    this.plates = platesOf(mode, wiring, shut);
    this.lines = mode === 'power' ? powerLines(wiring.wires()) : [];
    this.wires = mode === 'net' ? netLines(wiring.wires()) : [];
    this.flows = new PowerFlows(
      {
        lines: this.lines,
        rings: [],
        nodes: nodesOf(this.plates),
        seats: new Map(),
        wall: null,
        monitor: null,
        hub: null,
        psu: null,
      },
      LOOK,
    );
    // (the plates of the far side would lie over the near one)
    this.flows.through(false);
    this.net = mode === 'net' ? new NetFlows({ lines: this.wires }) : null;
    const most = Math.max(-1, ...shut.map((s) => s.k));
    this.breath =
      mode === 'air'
        ? new RackBreath(
            wiring.plan,
            Array.from({ length: most + 1 }, (_, k) => shut.find((s) => s.k === k)?.unit ?? null),
          )
        : null;
    this.ribbons = this.breath && new Ribbons(this.breath);
    this.root.name = 'rack overlay';
    this.root.add(this.flows.mesh, ...[this.net?.mesh ?? [], this.ribbons?.mesh ?? []].flat());
  }

  set(now: wordsTypes.RackNow): void {
    this.now = now;
    const level = powerLevels(this.lines, now),
      nodes = this.plates.map((p) => p.level(now));
    this.flows.set(
      {
        level: Float32Array.from(level),
        state: lit(level),
        open: new Uint8Array(0),
        nodeLevel: Float32Array.from(nodes),
        nodeState: lit(nodes),
        tags: [],
        parts: new Map(),
        roles: new Map(),
        warn: new Set(),
        refW: 1,
      },
      NONE,
    );
    const lives = this.wires.map((w) => netLives(w, now));
    this.net?.set({
      down: Float32Array.from(lives, (l) => l.pace),
      up: Float32Array.from(lives, (l) => l.pace),
      state: Uint8Array.from(lives, (l) => l.state),
      tags: [],
      limit: null,
    });
  }

  frame({ cam, H }: nearTypes.View, dt: number): void {
    const clock = performance.now() / 1000;
    this.flows.frame(cam, H, { dt, clock, light: 1 });
    this.net?.frame({ cam, pxHeight: H, dt, clock });
    if (this.breath && this.ribbons && this.now) {
      this.breath.step(
        dt,
        this.now.servers.map((s) => s.state),
      );
      const lo = Math.min(HOT - 5, ...this.now.servers.map((s) => s.state.inletC));
      this.ribbons.frame(cam, H, { lo, hi: HOT });
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    this.flows.dispose();
    this.net?.dispose();
    this.ribbons?.dispose();
  }
}
