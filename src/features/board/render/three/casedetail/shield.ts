// The rear I/O shield (casedetail3d.ts): the plate that comes with the board, with every connector's mouth in it.
import type { Group } from 'three';
import { mat } from '@/core/render/three/materials';
import type { BoardFeatures } from '@/features/board/sim/specs';
import { decalX, wallX } from '../casekit3d';
import type * as rj45jack3dTypes from '../rj45jack3d';
import { boxW } from './common';
import { newShield, rim, spanAt } from './shieldCtx';
import type * as shieldCtxTypes from './shieldCtx';
import { knockout, LOOKS } from './shieldLooks';
import { mouthOf, PORTS } from './shieldPorts';
import { shieldPrint } from './shieldPrint';

type Shield = shieldCtxTypes.Shield;

/** The front of each housing, its mouths cut in it: folded steel, or the audio block's black plastic. */
function fronts(sh: Shield): void {
  for (const { y, h, z0, z1, plastic, ports } of sh.housings) {
    const outer = spanAt({ y, z: (z0 + z1) / 2 }, { y: h, z: (z1 - z0) / 2 });
    rim(sh, outer);
    const m = plastic ? mat(0x1d_1e_22, { roughness: 0.55 }) : sh.steel,
      mouths = ports.map((p) => mouthOf(p));
    sh.g.add(wallX(sh.x - 14, sh.x - 5, outer, mouths, m));
  }
}

/** The labels, then the stamped plate's folded rim. */
function finish(sh: Shield): void {
  const { g, x, s, stamped, plateM } = sh,
    print = shieldPrint(sh);
  if (print) {
    const labels = mat(0xff_ff_ff, { map: print, transparent: true, roughness: 0.6, depthWrite: false });
    g.add(decalX(x - 9.5, s, -1, labels));
  }
  if (stamped) {
    for (const [y0, y1, z0, z1] of [
      [s.y0, s.y1, s.z0, s.z0 + 12],
      [s.y0, s.y1, s.z1 - 12, s.z1],
      [s.y0, s.y0 + 12, s.z0, s.z1],
      [s.y1 - 12, s.y1, s.z0, s.z1],
    ] as const) {
      g.add(boxW({ x: [x - 16, x - 8], y: [-y1, -y0], z: [z0, z1] }, plateM));
    }
  }
}

/**
 * The board's I/O shield on the outside of the rear wall, with every connector of its tier at real size (`layout/ioPorts.ts`; `machine/` and the room
 * aim the plugs and the USB key at the working ones). By the board's tier (skins.ts): a loose stamped steel shield on the Starter and the Basic (bare
 * steel, a folded rim, an embossed rim round each opening, a knockout for each port the board lacks), an integrated black one on the better boards.
 * The stacks stand in housings whose fronts nearly touch. `lan`: the RJ45 jack's two lights (out: the network lights them,
 * `network/render/jackleds.ts`); null where the board has no jack.
 */
export function ioShield(feat: BoardFeatures, tier: number): { root: Group; lan: rj45jack3dTypes.JackLamps | null } {
  const sh = newShield(feat, tier);
  let lan: rj45jack3dTypes.JackLamps | null = null;
  fronts(sh);
  for (const p of sh.plan) {
    lan = (PORTS[p.kind] ?? LOOKS[p.kind])?.(sh, p) ?? lan;
  }
  for (const p of sh.blanks) {
    knockout(sh, p);
  }
  finish(sh);
  return { root: sh.g, lan };
}
