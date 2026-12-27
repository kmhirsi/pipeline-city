// Test helpers: a machine with server processors, and jobs put straight into the job table of its OS.
import { BLOCK_BYTES, IRQ, JobState, KSLOT, KSLOT_BYTES, PCH_RESULT_WORDS } from '@/core/sim/memmap';
import { basicFan, fanSlots, getSpec } from '@/features/board/sim';
import {
  FMAP,
  FRAME_END,
  FRAME_FIRST,
  FREE_BLOCK_FRAME,
  JT_BASE,
  JT_TOP,
  placesFor,
  RESERVED_FRAME,
} from '@/features/os/sim';
import { Game } from '@/worker/game/game';
import { econ } from '@/worker/game/testkit';
import { must } from '../must';

export interface ServerParts {
  cpu: string;
  /** Processors: one or two. */
  sockets: number;
  /** Memory sticks (256K each with error correction) at each processor. */
  sticks?: readonly number[];
  os?: string;
  seed?: number;
}

/** A clock at which a PC's cooler and regulator keep up with the largest server processor. */
const COOL_CLOCK = 1.5;

/** Buy and fit a part. */
function fit(g: Game, id: string, slot?: string): void {
  const b = g.purchase(id),
    r = b.ok ? g.install(b.invId, slot) : b;
  if (!r.ok) {
    throw new Error(`fit ${id}: ${r.reason}`);
  }
}

/**
 * The largest PC board with server processors in it, powered off. The parts are put on the board by hand: the socket and the memory slots are the server board's, and
 * the processors run at a low clock, because this board cannot feed them more.
 */
export function serverRig({ cpu, sockets, sticks = [2, 2], os = 'os4', seed = 7 }: ServerParts): Game {
  const g = new Game({ seed, preassembled: true, economy: { ...econ([]), levelGating: false, caseGating: false } });
  g.money = 10_000_000;
  g.powerButton();
  for (const id of ['board1', 'board2', 'board3', 'psu3', 'cooler2', 'rad1']) {
    fit(g, id);
  }
  g.board.devices = g.board.devices.filter((d) => !['cpu', 'ram'].includes(getSpec(d.spec)?.kind ?? ''));
  for (let s = 0; s < sockets; s++) {
    g.board.devices.push({ id: `cpu-s${s}`, spec: cpu, slot: `socket-s${s}` });
    for (let k = 0; k < (sticks[s] ?? 0); k++) {
      g.board.devices.push({ id: `ram-s${s}${k}`, spec: 'ram5', slot: `dimm${4 * s + k}` });
    }
  }
  for (const d of g.board.devices.filter((x) => x.slot.startsWith('socket-s'))) {
    d.clock = COOL_CLOCK;
  }
  fit(g, 'nvme2');
  fit(g, os);
  for (const s of fanSlots(g.board).filter((x) => !g.board.devices.some((d) => d.slot === x.id))) {
    fit(g, basicFan(s.size === 140 ? 140 : 120).id, s.id);
  }
  for (const c of g.missingCables()) {
    g.connectCable(c);
  }
  return g;
}

/** Step the machine until `done`, at most `max` base ticks. */
export function until(g: Game, done: () => boolean, max = 9000): number {
  let t = 0;
  for (; t < max && !done(); t++) {
    g.advanceBaseTick();
  }
  if (!done()) {
    throw new Error(`not done after ${max} ticks: ${g.halt ?? g.currentPhase()}`);
  }
  return t;
}

/** Put programs in the job table, as the OS does with the keys it takes in, and wake the kernel. */
export function submitAll(
  g: Game,
  programs: readonly Uint32Array[],
): { states: () => number[]; text: (k: number) => string } {
  const { deviceId, spec } = must(g.os, 'an OS'),
    disk = g.diskFor(
      must(
        g.board.devices.find((d) => d.id === deviceId),
        'the OS drive',
      ),
    ),
    dv = new DataView(g.machine.ram.buffer);
  let next = Math.ceil(spec.diskBytes / BLOCK_BYTES);
  for (const [k, program] of programs.entries()) {
    const lba = next,
      at = JT_BASE + k * KSLOT_BYTES;
    next += Math.ceil((program.length * 4) / BLOCK_BYTES);
    disk.poke(lba, new Uint8Array(program.buffer, program.byteOffset, program.length * 4));
    dv.setUint32(at + KSLOT.KEY, 100 + k, true);
    dv.setUint32(at + KSLOT.LEN, program.length, true);
    dv.setUint32(at + KSLOT.LBA, lba, true);
    dv.setUint32(at + KSLOT.SEQ, k + 1, true);
    dv.setUint32(at + KSLOT.STATE, JobState.Queued, true);
  }
  dv.setUint32(JT_TOP, JT_BASE + programs.length * KSLOT_BYTES, true);
  const { many } = placesFor(true, g.osWide(spec.tier));
  if (many !== null) {
    for (const k of programs.keys()) {
      dv.setUint32(many.queue.at + 4 * k, JT_BASE + k * KSLOT_BYTES, true);
    }
    dv.setUint32(many.queue.tail, programs.length, true);
  }
  g.machine.raise(IRQ.USB);
  return {
    states: () => programs.map((_, k) => dv.getUint32(JT_BASE + k * KSLOT_BYTES + KSLOT.STATE, true)),
    text: (k) =>
      Array.from({ length: PCH_RESULT_WORDS * 4 }, (_, i) => dv.getUint8(JT_BASE + k * KSLOT_BYTES + KSLOT.RESULT + i))
        .map((c) => (c ? String.fromCodePoint(c) : ' '))
        .join('')
        .trim(),
  };
}

/** The frames of memory that belong to a program. */
export function framesInUse(g: Game): number {
  const dv = new DataView(g.machine.ram.buffer);
  return Array.from({ length: FRAME_END - FRAME_FIRST }, (_, f) =>
    dv.getUint32(FMAP + 4 * (FRAME_FIRST + f), true),
  ).filter((w) => w !== 0 && w !== RESERVED_FRAME && w !== FREE_BLOCK_FRAME).length;
}
