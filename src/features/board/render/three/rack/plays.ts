// Dev only: the movements of a server as a person sees them, one by one (docs/render/rack.md "The pose player"): what is open before each, what moves, and from
// where to look. The sheet (`sheet.ts`), the preview and `__board.rack({ play })` take them from here.
import type * as posesTypes from './poses';
import type * as cardspotTypes from './cardspot';
import type * as planTypes from './plan';
import { COUNTS, shutPose } from './poses';

/** Where the eye stands: what it looks at (mm, in the server's frame at rest), its turn and its height (degrees), how far off it is (mm). */
export interface Eye {
  at: readonly [number, number, number];
  yaw: number;
  pitch: number;
  off: number;
}
export interface Play {
  /** What is open or out while this moves; `deep`: also in the deep server. */
  from: Partial<posesTypes.ServerPose>;
  deep?: Partial<posesTypes.ServerPose>;
  /** The pose at the share `u` of the movement. */
  move: (u: number) => Partial<posesTypes.ServerPose>;
  eye: Eye;
}

/** The numbers of the parts `k` of `n`, all the others in place. */
const only = (n: number, k: number, u: number): number[] => Array.from({ length: n }, (_, i) => (i === k ? u : 0));
const open = { slide: 1, lid: 1 } as const,
  bare = { ...open, riser: 1, guide: 1 } as const;
const out = { h: only(COUNTS.heatsink, 0, 1), p: only(COUNTS.plate, 0, 1) };
/** The first socket out on the rails: the server's own z and its way out. */
const CPU_AT = [-137, 30, 150] as const;

/** The cards the views show in each rack's server. */
export const CARDS: Record<keyof typeof planTypes.RACKS, readonly cardspotTypes.ServerCard[]> = {
  half: [{ kind: 'nic', visual: 'nic-10g' }],
  full: [
    { kind: 'gpu', visual: 'gpu-2' },
    { kind: 'nic', visual: 'nic-40g' },
    { kind: 'gpu', visual: 'gpu-3' },
  ],
};
export const PLAYS = {
  slide: { from: {}, move: (u) => ({ slide: u }), eye: { at: [0, 40, 120], yaw: 42, pitch: 24, off: 1500 } },
  arm: { from: {}, move: (u) => ({ arm: u }), eye: { at: [0, 40, -470], yaw: 205, pitch: 38, off: 1250 } },
  cable: { from: {}, move: (u) => ({ slide: u }), eye: { at: [0, 40, -300], yaw: 215, pitch: 42, off: 1500 } },
  lid: { from: { slide: 1 }, move: (u) => ({ lid: u }), eye: { at: [0, 110, 170], yaw: 38, pitch: 30, off: 1350 } },
  lever: {
    from: { slide: 1 },
    move: (u) => ({ lid: u * 0.45 }),
    eye: { at: [0, 88, 165], yaw: 30, pitch: 34, off: 330 },
  },
  riser: { from: open, move: (u) => ({ riser: u }), eye: { at: [-60, 120, 50], yaw: -35, pitch: 32, off: 900 } },
  card: {
    from: { ...open, riser: 1 },
    move: (u) => ({ card: only(COUNTS.card, 0, u) }),
    eye: { at: [-90, 210, 60], yaw: -28, pitch: 26, off: 900 },
  },
  guide: {
    from: { ...open, riser: 1 },
    move: (u) => ({ guide: u }),
    eye: { at: [-60, 90, 160], yaw: 30, pitch: 38, off: 1000 },
  },
  heatsink: {
    from: bare,
    move: (u) => ({ heatsink: only(COUNTS.heatsink, 0, u) }),
    eye: { at: [-137, 70, 150], yaw: 24, pitch: 56, off: 520 },
  },
  plate: {
    from: { ...bare, heatsink: out.h },
    move: (u) => ({ plate: only(COUNTS.plate, 0, u) }),
    eye: { at: CPU_AT, yaw: 32, pitch: 38, off: 380 },
  },
  cpu: {
    from: { ...bare, heatsink: out.h, plate: out.p },
    move: (u) => ({ cpu: only(COUNTS.cpu, 0, u) }),
    eye: { at: [-137, 50, 170], yaw: 30, pitch: 48, off: 620 },
  },
  dimm: {
    from: bare,
    move: (u) => ({ dimm: only(COUNTS.dimm, 3, u) }),
    eye: { at: [-80, 60, 150], yaw: 34, pitch: 34, off: 520 },
  },
  fan: {
    from: open,
    move: (u) => ({ fan: only(COUNTS.fan, 1, u) }),
    eye: { at: [-70, 90, 262], yaw: 28, pitch: 34, off: 620 },
  },
  caddy: {
    from: {},
    move: (u) => ({ caddy: only(COUNTS.caddy, 5, u) }),
    eye: { at: [-125, 45, 40], yaw: 34, pitch: 20, off: 460 },
  },
  psu: {
    from: {},
    deep: { arm: 1 },
    move: (u) => ({ psu: only(COUNTS.psu, 1, u) }),
    eye: { at: [170, 45, -470], yaw: 215, pitch: 24, off: 700 },
  },
} as const satisfies Record<string, Play>;
export type PlayName = keyof typeof PLAYS;

/** The whole pose of a play at `u` in the short or the deep server: what is open before it, and what moves. */
export const playPose = (name: PlayName, u: number, deep = false): posesTypes.ServerPose => {
  const p: Play = PLAYS[name];
  return { ...shutPose(), ...p.from, ...(deep ? p.deep : {}), ...p.move(u) };
};
