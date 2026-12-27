/* oxlint-disable import/max-dependencies -- the test joins a server, its game and the replay of its memory */
// The two processors of a server at work (docs/render/rack.md "The dies"): which processor shows which die, what goes from over them, whose sticks light. No WebGL.
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { must } from '@/core/render/must';
import { builtinTheme } from '@/core/render/theme';
import { serverRig } from '@/features/cpu/sim/multicore/serverkit';
import { DieTraffic } from '@/features/cpu/render/die/dietraffic';
import { HOME_SHIFT } from '@/features/memory/sim/socketLink';
import { ArtSet } from '../artset3d';
import { Chips3D } from '../chips3d';
import { quietCanvas } from '../testutil';
import { looks } from './kit';
import { MemLight } from './memlight';
import { CHASSIS } from './plan';
import { Server } from './server';
import { ServerDies } from './serverdies';

quietCanvas();

const game = serverRig({ cpu: 'cpus1', sockets: 2 });
game.powerButton();
for (let i = 0; i < 4; i++) {
  game.advanceBaseTick();
}
const snapshot = game.snapshot(),
  server = new Server(looks(), CHASSIS.short, { near: { art: new ArtSet(), T: builtinTheme() } });
server.pose({ slide: 1, lid: 1 });
const inside = must(server.inside, 'the inside'),
  dies = new ServerDies(server),
  STEP = { dt: 1 / 60, paused: false, dpr: 1 };

/** The camera straight over the processor `k`, `away` units from it, and a picture from there. */
function over(k: number, away: number): PerspectiveCamera {
  server.root.updateMatrixWorld(true);
  const at = must(inside.parts.cpu[k], 'the processor').die.getWorldPosition(new Vector3()),
    cam = new PerspectiveCamera(40, 16 / 9, 10, 1e6);
  cam.position.set(at.x, at.y + away, at.z);
  cam.lookAt(at);
  cam.updateMatrixWorld(true);
  server.see(cam, 1080);
  dies.frame({ cam, H: 1080 }, STEP);
  return cam;
}

beforeEach(() => {
  vi.restoreAllMocks();
  // (the live layer paints on a canvas of the page)
  vi.spyOn(Chips3D.prototype, 'frame').mockImplementation(() => {
    // no picture in Node
  });
});
afterAll(() => {
  dies.dispose();
});

describe('the processors of a server', () => {
  it('show no die from afar, and each its own from near', () => {
    dies.show(snapshot);
    over(0, 40_000);
    expect(inside.dies.map((d) => d.root)).toStrictEqual([null, null]);
    over(0, 1200);
    expect(inside.dies[0]?.root?.visible).toBe(true);
    over(1, 1200);
    expect(inside.dies[1]?.root?.visible).toBe(true);
    expect(server.zoom).toBeGreaterThan(0.5);
  });

  it('are bare from near: the guide and the heatsink go, and come back', () => {
    const heatsink = must(inside.parts.heatsink[1], 'the heatsink').root,
      guide = inside.parts.guide.root;
    over(1, 1200);
    expect([heatsink.visible, guide.visible]).toStrictEqual([false, false]);
    over(1, 40_000);
    expect([heatsink.visible, guide.visible]).toStrictEqual([true, true]);
  });

  it('go with what the sockets hold: one processor leaves the other socket empty', () => {
    const devices = snapshot.devices.filter((d) => !/^(?:socket-s1|heatsink-s1|dimm[4-7])$/u.test(d.slot)),
      one = { ...snapshot, devices };
    dies.show(one);
    expect(inside.parts.cpu.map((c) => c.root.visible)).toStrictEqual([true, false]);
    dies.show(snapshot);
    expect(inside.parts.cpu.map((c) => c.root.visible)).toStrictEqual([true, true]);
  });
});

/** How many buses light when the processor `from` reads from the stick `slot`. */
function runsOf(from: number, slot: number): number {
  const light = new MemLight(),
    send = vi.spyOn(light.flow, 'send');
  light.reach({ from, slot, write: false }, 1000);
  return send.mock.calls.length;
}

describe('the light in the copper', () => {
  it("lights the sticks of the processor that holds the address, whichever asks: the second one's are slots 4 to 7", () => {
    const reach = vi.spyOn(MemLight.prototype, 'reach'),
      frame = vi.spyOn(DieTraffic.prototype, 'frame').mockImplementation(function told(this: DieTraffic) {
        for (const socket of [0, 1]) {
          for (const block of [0, 1]) {
            this.onMemory?.({ kind: 'load', addr: (block << HOME_SHIFT) + 256, cls: 'ld', at: 0, core: 0, socket });
          }
        }
      });
    dies.show(snapshot);
    over(1, 3000);
    expect(frame).toHaveBeenCalledOnce();
    expect(reach.mock.calls.map(([r]) => [r.from, Math.floor(r.slot / 4)])).toStrictEqual([
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
    ]);
  });

  it('runs on the lanes of that stick, and over the link too when the other processor asks', () => {
    expect(runsOf(1, 5)).toBe(1);
    expect(runsOf(0, 5)).toBe(2);
  });
});
