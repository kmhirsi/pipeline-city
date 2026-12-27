// What each part of the server in view does, from its own snapshot (docs/render/rack.md "The state"): its real temperature and its real watts, in place of what the
// model works out from the load. The other servers have their short account only (`rackpower.ts`). Pure.
import type { DeviceSnap } from '@/worker/game/types';
import type { Snapshot } from '@/worker/protocol';
import type { ServerState } from '../rack/state';

const sum = (a: readonly number[]): number => a.reduce((n, x) => n + x, 0);
const round = (w: number): number => Math.round(w * 10) / 10;

/** The sticks beside the processor `k`. */
const bankOf = (devices: readonly DeviceSnap[], k: number): DeviceSnap[] =>
  devices.filter((d) => d.kind === 'ram' && Math.floor(Number(d.slot.slice('dimm'.length)) / 4) === k);

/** One part as the overlays read it (the sticks of a processor are one); nothing in its place: nothing works there. */
function partOf<T extends { work: number }>(p: T, ds: readonly DeviceSnap[], inletC: number): T {
  return {
    ...p,
    empty: ds.length === 0,
    work: ds.length > 0 ? p.work : 0,
    tempC: Math.max(inletC, ...ds.map((d) => d.tempC)),
    watts: round(sum(ds.map((d) => d.powerW))),
  };
}

/** The state `s` of a server with the numbers of its snapshot. */
export function withParts(
  s: ServerState,
  { devices, storage, energy }: Pick<Snapshot, 'devices' | 'storage' | 'energy'>,
): ServerState {
  const at = (slot: string): DeviceSnap[] => devices.filter((d) => d.slot === slot),
    gives = (p: ServerState['supplies'][number], k: number): boolean =>
      p.live && !p.failed && at(`psu-bay${k}`).length > 0,
    live = s.supplies.filter((p, k) => gives(p, k)).length;
  return {
    ...s,
    cpus: s.cpus.map((p, k) => partOf(p, at(`socket-s${k}`), s.inletC)),
    memory: s.memory.map((p, k) => partOf(p, bankOf(devices, k), s.inletC)),
    cards: s.cards.map((p, k) => partOf(p, at(`pcie${k}`), s.inletC)),
    fans: s.fans.map((p, k) => {
      const [d] = at(`fan-bay${k}`);
      return { ...p, empty: !d, watts: d?.powerW ?? 0 };
    }),
    drives: s.drives.map((p, k) => {
      const [d] = at(`drive-bay${k}`),
        busy = s.power === 'on' && storage.some((x) => x.deviceId === d?.id && x.busy);
      return { ...p, empty: !d, work: busy ? 0.9 : 0, watts: d?.powerW ?? 0 };
    }),
    supplies: s.supplies.map((p, k) => ({
      ...p,
      empty: at(`psu-bay${k}`).length === 0,
      live: p.live && at(`psu-bay${k}`).length > 0,
      watts: s.power === 'on' && gives(p, k) ? Math.round(energy.wallW / live) : 0,
    })),
  };
}
