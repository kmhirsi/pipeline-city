// The wall of five fans in a server (docs/render/rack.md "Inside a server"). A module is the PC's own fan (`fans3d.ts`) in a carrier with a handle and a plug,
// so that a hand changes it while the server runs. New: the carrier, its handle, the wall it stands in.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { SEG, rounded, tube } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { fanPart } from '../fans3d';
import { mould } from './copies';
import { block, settled } from './kit';
import type * as kitTypes from './kit';
import { FAN, moveAt } from './moves';
import { partOf } from './moving';
import type * as movingTypes from './moving';
import { DEPTHS, FANS, SERVER, mm } from './plan';
import { FAN_X, MODULE } from './serverplan';

/** A fan module, and what turns in it. */
interface FanModule extends movingTypes.Part {
  /** Where its lamp is, on its top: the lamp looks up. */
  lamp: threeTypes.Object3D;
  rotor: Group;
}

/** The plug of a module, off its middle (mm): at its rear lower corner. */
const PLUG = { x: 26, y: 6.5 } as const;
/** The lamp of a module, on its top at its front. */
const LAMP = { x: 29, y: MODULE.y + FANS.size / 2 + 0.6, z: MODULE.d / 2 - 10 } as const;

/** The wall: the steel rails the modules stand between, the walls between them, the board under them with a socket for each. */
export function fanWall(g: Group, L: kitTypes.Looks): void {
  const half = SERVER.w / 2 - 2,
    z0 = DEPTHS.fans - MODULE.d / 2 - 1.4,
    z1 = DEPTHS.fans + MODULE.d / 2 + 0.4;
  g.add(
    block({ x: [-half, half], y: [SERVER.sheet, 11], z: [z1, z1 + 1] }, L.steel),
    block({ x: [-half, half], y: [SERVER.sheet, 4], z: [z0, z0 + 1] }, L.steel),
    block({ x: [-half + 4, half - 4], y: [1.4, 2.6], z: [z0 + 2, z1 - 2] }, L.pcb),
  );
  for (const x of FAN_X) {
    g.add(
      block({ x: [x + PLUG.x - 8, x + PLUG.x + 8], y: [2.6, 6.2], z: [z0 + 2, z0 + 9] }, L.header),
      block({ x: [x + PLUG.x - 6.4, x + PLUG.x + 6.4], y: [6.2, 6.3], z: [z0 + 3.4, z0 + 7.6] }, L.dark),
    );
  }
  for (let k = 0; k <= FANS.n; k++) {
    const x = (k - FANS.n / 2) * FANS.pitch;
    g.add(
      block({ x: [x - 0.6, x + 0.6], y: [SERVER.sheet, 79], z: [z0 + 1, z1] }, L.steel),
      block({ x: [x - 1.6, x + 1.6], y: [77.4, 79], z: [z0 + 1, z1] }, L.steel),
    );
  }
}

/** The module's handle: a flat bar on two arms, down on the frame's top; its pins are at the rear. */
function handle(L: kitTypes.Looks): Group {
  const g = new Group(),
    top = MODULE.y + FANS.size / 2,
    pts = rounded(
      [
        [mm(-24), 0, 0],
        [mm(-24), 0, mm(29)],
        [mm(24), 0, mm(29)],
        [mm(24), 0, 0],
      ],
      mm(6),
      SEG.cornerTight,
    );
  g.position.set(0, mm(top + 1.1), mm(-MODULE.d / 2 + 4));
  const bar = tube(pts, { r: mm(2.2), sides: SEG.rod, segs: 26 }, L.touch);
  // (a flat strap: a hand lifts by it)
  bar.scale.y = 0.6;
  g.add(settled(new Group().add(bar)));
  return g;
}
/** What the five modules share, round the foot of a module's middle: the fan in its carrier, what turns in it, the handle's bar. */
const moduleParts = mould((L: kitTypes.Looks) => {
  const body = new Group(),
    rotor = new Group(),
    shell = mat(0x22_24_29, { roughness: 0.6 }),
    { root: fan, spin } = fanPart({ size: 40, tier: 1 }, mm(FANS.size), { depth: mm(MODULE.d), level: 1 }),
    s = FANS.size / 2,
    d = MODULE.d / 2;
  fan.position.y = mm(MODULE.y);
  rotor.add(spin.rotor);
  body.add(fan);
  // the carrier: two rails down its sides, the ears of the handle, the plug at the foot
  for (const x of [-s - 0.9, s - 0.3]) {
    body.add(block({ x: [x, x + 1.2], y: [MODULE.y - s, MODULE.y + s - 4], z: [-6, 6] }, shell));
  }
  for (const x of [-27.6, 24.6]) {
    body.add(
      block({ x: [x, x + 3], y: [MODULE.y + s - 0.4, MODULE.y + s + 2.2], z: [-d + 1.4, -d + 6.6] }, shell, 0.5),
    );
  }
  body.add(
    block({ x: [PLUG.x - 6, PLUG.x + 6], y: [PLUG.y - 2.8, PLUG.y + 5], z: [-d + 1.6, -d + 6] }, L.plastic, 0.4),
    block({ x: [PLUG.x - 4, PLUG.x + 4], y: [PLUG.y + 5, PLUG.y + 14], z: [-d - 0.5, -d + 0.2] }, L.dark),
    // the arrow side: a coloured dot says which end the air leaves by
    block({ x: [-31, -27], y: [MODULE.y + s - 0.2, MODULE.y + s + 0.4], z: [d - 12, d - 8] }, L.touch),
    // the lamp's dark frame
    block({ x: [LAMP.x - 3, LAMP.x + 3], y: [LAMP.y - 0.8, LAMP.y], z: [LAMP.z - 3, LAMP.z + 3] }, L.plastic, 0.3),
  );
  return { body: settled(body), rotor: settled(rotor), bar: handle(L) };
});

/** The fan module `k`, in the server's frame. */
export function fanModule(k: number, L: kitTypes.Looks): FanModule {
  const root = new Group(),
    lamp = new Group(),
    shared = moduleParts(L),
    [body, rotor, bar] = [shared.body.clone(), shared.rotor.clone(), shared.bar.clone()];
  root.name = `server fan ${k}`;
  root.position.set(mm(FAN_X[k] ?? 0), 0, mm(DEPTHS.fans));
  rotor.position.y = mm(MODULE.y);
  // (now that it is one mesh: a merge leaves what spins as it is)
  rotor.userData['spin'] = true;
  lamp.position.set(mm(LAMP.x), mm(LAMP.y), mm(LAMP.z));
  lamp.rotation.x = -Math.PI / 2;
  root.add(body, rotor, bar, lamp);
  const part = partOf(root, FAN, {
    anchors: [bar],
    place: (u) => {
      const p = moveAt(FAN, u);
      bar.rotation.x = -1.5 * p.handle;
      root.position.y = mm(p.rise);
    },
  });
  return { ...part, rotor, lamp };
}
