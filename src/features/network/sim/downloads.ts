// The downloads of a machine, segment by segment (docs/NETSTACK.md): what the sender puts on the wire, what the kernel answers, and one that is lost. `netxfer.ts` shares
// the line out among them.

import { jobSizes, NET } from '.';
import { NIC_FLAG_ABORT, NIC_FLAG_REPLAY, NIC_SEG_WORDS, NIC_STAMP_MASK, NIC_STAMP_SHIFT } from '@/core/sim/memmap';
import type { NicSegment } from './nic';
import { Flow, RttEstimate } from './transport';
import type { Game } from '@/worker/game/game';
import type { Key, Transfer } from '@/worker/game/internal';
import { jobLimit } from '../../economy/sim/jobLimit';

/**
 * Count the frames of `mb` megabytes of payload that cross the uplink port the way `dir` says (`rx`: into the machine, `tx`: out of it): the data frames
 * on the way they flow, and the acknowledgements the receiver sends back on the other way, one for `NET.ackEvery` data frames. The port's statistics are
 * these, and the jacks' activity lights follow them (`network/render/jackleds.ts`). Fractions stay in the totals, so a whole transfer counts exactly.
 */
export function countFrames(f: { rx: number; tx: number }, mb: number, dir: 'rx' | 'tx'): void {
  const data = (mb * 1e6) / NET.frameBytes;
  f[dir] += data;
  f[dir === 'rx' ? 'tx' : 'rx'] += data / NET.ackEvery;
}

/**
 * A download of a job's program: cut into the segments the NIC takes (one spool block, `NIC_SEG_WORDS` words, each) and given a flow to carry them. The segments share the job's megabytes of
 * line time; the first window is what the line moves in a round trip. A replay (the kernel lost the job at a boot) costs no line time and loses nothing.
 */
export function newDownload(g: Game, key: Key, replay: boolean): Transfer {
  const words = g.jobWords(key);
  const segs = Math.max(1, Math.ceil(words.length / NIC_SEG_WORDS));
  const segMB = replay ? 0 : jobSizes(key.cls, key.type, key.scale).downMB / segs;
  const share = g.link.bw.downMbps / 8 / (g.downloads.length + 1);
  const cwnd = segMB > 0 ? Math.ceil((share * NET.rttTicks) / segMB) : 2;
  // the downloads of a link learn the round trip together; a replay never leaves the machine, so what it measures says nothing about the link
  const rtt = replay ? NET.rttTicks : (g.netRtt ??= new RttEstimate(NET.rttTicks));
  const flow = new Flow({ id: key.id, seed: g.seed, segs, segMB, rtt, cwnd, loss: replay ? 0 : g.wireLoss() });
  const limit = jobLimit(key, g.board);
  return { key, totalMB: flow.workMB, doneMB: 0, words, segs, limit, flow, ...(replay ? { replay: true } : {}) };
}

/** One tick of a download's flow: its share of the line, the segments it puts on the wire (the wire may lose them) and what the jack's counters and the progress bar follow. */
export function runFlow(g: Game, t: Transfer, share: number): void {
  const { flow: f, words, segs } = t;
  if (f === undefined || words === undefined || segs === undefined) {
    return;
  }
  const was = { ...f.stats };
  if (t.replay !== true) {
    f.loss = g.wireLoss(); // the line, the router and the card can change while a download runs (a card heats up)
  }
  const sends = f.step(g.baseTick, f.moving ? share : 0);
  for (const k of ['sent', 'resent', 'lost', 'timeouts'] as const) {
    g.netWire[k] += f.stats[k] - was[k];
  }
  if (t.replay !== true) {
    countFrames(g.netFrames, f.earned, 'rx');
    t.doneMB = f.carriedMB;
    t.totalMB = f.workMB;
  }
  const stamp = (g.baseTick & NIC_STAMP_MASK) << NIC_STAMP_SHIFT; // the clock the segment leaves by: the kernel echoes it in the acknowledgement
  for (const s of sends) {
    if (s.lost) {
      continue;
    }
    const seg: NicSegment = {
      key: t.key.id,
      seq: s.seq,
      count: segs,
      total: words.length,
      words: words.subarray(s.seq * NIC_SEG_WORDS, (s.seq + 1) * NIC_SEG_WORDS),
      flags: ((t.replay === true ? NIC_FLAG_REPLAY : 0) | stamp) >>> 0,
      limit: t.limit ?? 0,
    };
    g.wireQ.push({ at: g.baseTick + 1, seg }); // the NIC's step in the next tick takes it
  }
}

/** The acknowledgements that have reached their senders: each tells a flow which segment the kernel wants next, and (the echo of the segment's stamp) how long ago that segment left. */
export function deliverAcks(g: Game): void {
  const due = g.wireAcks.filter((a) => a.at <= g.baseTick);
  if (due.length === 0) {
    return;
  }
  g.wireAcks = g.wireAcks.filter((a) => a.at > g.baseTick);
  for (const a of due) {
    (g.downloads.find((t) => t.key.id === a.key) ?? g.restores.find((t) => t.key.id === a.key))?.flow?.ack(
      g.baseTick,
      a.next,
      (g.baseTick - a.stamp) & NIC_STAMP_MASK,
    );
  }
}

export function abandonDownload(g: Game, t: Transfer, why = 'the machine did not answer'): void {
  t.key.attempts++;
  g.offersQ.giveBack(t.key);
  g.netCount.lost++;
  g.wireQ.push({
    at: g.baseTick + 1,
    seg: { key: t.key.id, seq: 0, count: 0, total: 0, words: new Uint32Array(0), flags: NIC_FLAG_ABORT, limit: 0 },
  });
  g.note('net', `download #${String(t.key.jobNo).padStart(2, '0')} failed: ${why}, it goes back to the offers`);
}

export function settleDownloads(g: Game): void {
  const kept: Transfer[] = [];
  for (const t of g.downloads) {
    const { flow } = t;
    if (flow === undefined) {
      kept.push(t);
      continue;
    }
    if (flow.failed) {
      abandonDownload(g, t);
    } else if (flow.done) {
      g.rx.push(t.key);
      g.netCount.downloaded++;
    } else {
      kept.push(t);
    }
  }
  g.downloads = kept;
}
