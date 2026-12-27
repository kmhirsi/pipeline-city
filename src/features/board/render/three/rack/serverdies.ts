/* oxlint-disable import/max-dependencies -- it joins a server's model, the live dies and the replay of its memory */
// The two processors of a server at work (docs/render/rack.md "The dies"): the PC's own live dies (`Chips3D`) on the faces of `cpudie.ts`, and what each processor
// reaches for in the copper to the sticks that answer (`DieTraffic`, `memlight.ts`). One for the server in view, fed with that server's snapshot.
import type { Snapshot } from '@/worker/protocol';
import { smooth } from '@/core/render/lod/lod';
import { machineLive } from '@/core/render/fanmotor';
import { deviceAt } from '../../wiring/device-map';
import { homeOf } from '@/features/cpu/render/core/socketview';
import { planOf } from '@/features/cpu/render/die/dieart';
import { DieTraffic } from '@/features/cpu/render/die/dietraffic';
import type * as dietrafficTypes from '@/features/cpu/render/die/dietraffic';
import { DIE_PLAN } from '../../layout/layout';
import { Chips3D } from '../chips3d';
import type * as chips3dTypes from '../chips3d';
import { chipScene } from '../chipscene3d';
import type * as chipsceneTypes from '../chipscene3d';
import { LIVE_Z } from '../die3d';
import { MemLight } from './memlight';
import type * as nearTypes from './near';
import type { Server } from './server';

/** The zooms at a processor over which the light in the copper comes in (screen pixels a unit). */
const LIGHT = [0.045, 0.08] as const;
/** The memory is dealt out to the sticks of a processor by pages of this many bytes (`Dram.locate`). */
const PAGE_SHIFT = 8;

/** The faces of a server's dies, by socket. */
const rootsOf = (server: Server) => server.inside?.dies.map((d) => d.root) ?? [];

export class ServerDies {
  readonly chips = new Chips3D();
  private readonly light = new MemLight();
  private readonly traffic = new DieTraffic();
  /** The faces the live dies run on, by socket (`CpuDie.root`). */
  private readonly faces: (ReturnType<typeof rootsOf>[number] | null)[] = [null, null];
  private s: Snapshot | null = null;
  private cpus: chipsceneTypes.CpuAt[] = [];
  /** The working sticks' slots, by socket. */
  private sticks: number[][] = [[], []];
  private key = '';
  /** Whether the copper is near enough to see: the replay of what is reached for runs only then. */
  private lit = false;
  private t = 0;

  constructor(private readonly server: Server) {
    server.live.add(this.light.mesh);
    this.traffic.onMemory = (e) => {
      this.reach(e);
    };
  }

  /** The server's snapshot: its processors, and what they do. */
  show(s: Snapshot | null): void {
    if (s === this.s) {
      return;
    }
    this.s = s;
    const parts = (s?.devices ?? []).filter((d) => d.kind === 'cpu' || d.kind === 'ram'),
      key = JSON.stringify(parts.map((d) => [d.slot, d.spec, d.burnt]));
    if (key !== this.key) {
      this.key = key;
      this.cpus = chipScene(s).cpus;
      this.sticks = [0, 1].map((k) =>
        parts
          .filter((d) => d.kind === 'ram' && !d.burnt)
          .map((d) => Number(d.slot.slice('dimm'.length)))
          .filter((n) => Math.floor(n / 4) === k),
      );
      this.server.wear([0, 1].map((k) => this.cpus.find((c) => c.at === k)?.spec ?? null));
      this.chips.patchScene(s, []);
      this.replay(this.lit);
    }
    this.chips.update(s);
    if (this.lit) {
      this.traffic.update(s);
    }
  }

  /** The replay of the cores for the copper: on, from the newest snapshot; or off. */
  private replay(on: boolean): void {
    const cpu = on ? this.cpus[0]?.spec : undefined;
    this.lit = on;
    this.traffic.setPlan(cpu ? planOf(cpu) : null, this.cpus.length);
    this.traffic.update(on ? this.s : null);
  }

  /** A core reaches for an address: the stick that holds it answers, its own processor's or the other one's. */
  private reach({ kind, addr, socket = 0 }: dietrafficTypes.MemoryTouch): void {
    const home = homeOf(this.s?.cores, addr) ?? socket,
      from = this.cpus[socket]?.at,
      sticks = this.sticks[this.cpus[home]?.at ?? 0] ?? [],
      slot = sticks[(addr >>> PAGE_SHIFT) % Math.max(1, sticks.length)];
    if (from !== undefined && slot !== undefined && !deviceAt(addr)) {
      this.light.reach({ from, slot, write: kind === 'store' }, this.t);
    }
  }

  /** Per frame, after the rack's own (`Rack.see`): the dies and the copper, at the game's pace (`step.dt`, slower as the camera comes in). */
  frame(view: nearTypes.View, step: chips3dTypes.FrameStep): void {
    const { chips, faces, light, server } = this,
      dies = rootsOf(server);
    for (const [k, root] of dies.entries()) {
      const was = faces[k];
      if (root !== was) {
        faces[k] = root;
        chips.patchScene(this.s, was ? [was] : []);
        if (root) {
          chips.face(root, 'die', { rect: DIE_PLAN, z: LIVE_Z, slot: `socket-s${k}` });
        }
      }
    }
    chips.frame(view.cam, view.H, step);
    this.t += step.dt * 1000;
    const on = server.inside?.shown === true && machineLive(this.s),
      alpha = on ? smooth(LIGHT[0], LIGHT[1], server.zoom) : 0;
    if (alpha > 0.01 !== this.lit) {
      this.replay(!this.lit);
    }
    this.traffic.frame(this.t, step.paused);
    light.frame(this.t, view, { dpr: step.dpr, halo: chips.live.halo, alpha });
  }

  /** Another server is in view, or none: nothing of this one is alive. */
  dispose(): void {
    this.chips.dispose();
    this.light.dispose();
  }
}
