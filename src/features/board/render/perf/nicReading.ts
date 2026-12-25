// The network port: the data that crosses it, against what the port, the router and the plan let through.
//
// The port counts frames (`NetSnap.frames`): the data one way and an acknowledgement for every second data frame the other way. The two counters together give
// both flows back.

import { fmtFrames } from '@/features/network/render/plan/netmeter';
import { NET } from '@/features/network/sim/specs';
import type { DeviceSnap, Snapshot } from '@/worker/game/game';
import { stateOf } from './machine';
import { mainIn, mbitText, metric } from './metric';
import type { PerfMetric, PerfReading } from './types';
import type { CounterWindow } from './window';

const MBIT_PER_FRAME = (NET.frameBytes * 8) / 1e6;

/** The data each way in Mbit a second, from the frames a second: rx = down + up / ackEvery, tx = up + down / ackEvery. */
function flows(rx: number, tx: number): { down: number; up: number } {
  const ack = 1 / NET.ackEvery;
  const scale = MBIT_PER_FRAME / (1 - ack * ack);
  return { down: Math.max(0, rx - tx * ack) * scale, up: Math.max(0, tx - rx * ack) * scale };
}

function ways(s: Snapshot, w: CounterWindow): [down: PerfMetric, up: PerfMetric] {
  const { down, up } = flows(w.rate('rx'), w.rate('tx'));
  const { downMbps, upMbps } = s.net.bandwidth;
  const unit = 'Mbit/s';
  return [
    metric({ key: 'down', label: 'Download', value: down, limit: downMbps, unit, text: mbitText(down) }),
    metric({ key: 'up', label: 'Upload', value: up, limit: upMbps, unit, text: mbitText(up) }),
  ];
}

function details(s: Snapshot, w: CounterWindow): PerfMetric[] {
  const { nic } = s.net.stack;
  const packets = w.rate('rx') + w.rate('tx');
  const buffer = { value: nic.fifo, limit: nic.fifoSegs, unit: 'segments', text: `${nic.fifo} of ${nic.fifoSegs}` };
  return [
    ...(w.seconds > 0 ? ways(s, w) : []),
    metric({ key: 'packets', label: 'Packets', value: packets, unit: '/s', text: `${fmtFrames(packets)}/s` }),
    metric({ key: 'drops', label: 'Dropped', value: nic.drops, unit: 'segments', text: `${nic.drops}` }),
    metric({ key: 'buffer', label: 'Buffer', ...buffer }),
  ];
}

/** The reading of a network card, or of the motherboard's jack (`d` null); it feeds the window `w` itself. A port without the cable is idle. */
export function nicReading(s: Snapshot, d: DeviceSnap | null, w: CounterWindow): PerfReading {
  const { port, frames } = s.net;
  const cabled = port.kind !== null && port.deviceId === (d?.id ?? null);
  w.push({ tick: s.baseTick, counts: cabled ? { rx: frames.rx, tx: frames.tx } : {} });
  // a port carries both ways at once: the main number is the way that is nearer to its limit
  const [down, up] = ways(s, w);
  const main = (up.share ?? 0) > (down.share ?? 0) ? up : down;
  const busy = w.grew('rx') + w.grew('tx') > 0;
  const state = stateOf({ powered: s.powered, burnt: d?.burnt ?? s.board.burnt, busy }, w);
  return {
    id: d?.id ?? 'lan',
    kind: 'nic',
    name: d?.name ?? 'Board jack',
    deviceIds: d ? [d.id] : [],
    state,
    main: mainIn(state, main),
    details: cabled && s.powered ? details(s, w) : [],
    strain: 0,
  };
}
