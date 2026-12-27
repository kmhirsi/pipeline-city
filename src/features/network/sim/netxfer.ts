// Game feature: the network transfers (docs/NETWORK.md): one tick of downloads and uploads.
// Methods mixed into `Game` (see game.ts). Re-exported from network.ts.

import { fifoSegsOf, jobSizes, NET, pickOffer } from '.';
import { inTurn, lineShare, lineTransfers } from './line';
import { NIC_FLAG_ABORT, NIC_FLAG_REPLAY, NIC_SEG_WORDS, NIC_STAMP_MASK, NIC_STAMP_SHIFT } from '@/core/sim/memmap';
import type { NicSegment } from './nic';
import { Flow, RttEstimate } from './transport';
import type { Game } from '@/worker/game/game';
import type { Key, Transfer } from '@/worker/game/internal';
import { jobLimit } from '../../economy/sim/jobLimit';
import { needsMet } from '../../economy/sim/levels';

/** The links of all machines, as the room has them: the USB keys retire when the first one comes up, and the line is dead while none is. */
function roomTick(first: Game): void {
  const { room, machines, progress } = first.biz;
  const up = machines.find((g) => g.linkUsable);
  // The link arrives (first time, or back after a dead spell): the USB keys the client left behind retire.
  if (up && !room.linkWasUsable) {
    up.retireUsbKeys();
  }
  room.linkWasUsable = up !== undefined;
  if (up) {
    if (!progress.linkUp) {
      const { bw } = up.link;
      up.note('net', `link up: ${bw.downMbps} Mbit down, ${bw.upMbps} up (limited by ${bw.binding})`);
    }
    progress.linkUp = true;
    room.networkLinked = true;
    room.deadTicks = 0;
  } else if (room.networkLinked) {
    room.deadTicks++;
  }
}

/** The machine's end of the link: its chip, the answers it sent, and what its kernel has whole. */
function receive(g: Game): void {
  const usable = g.linkUsable;
  g.nic.linkUp = usable;
  g.nic.fifoSegs = fifoSegsOf(g.board.devices.find((d) => d.id === g.link.port.deviceId)?.spec ?? null); // the chip the cable is in has its own packet buffer
  if (usable) {
    deliverAcks(g); // the answers reach their senders before the host adopts a job (the last acknowledgement of a download that is one segment long comes in the tick it is whole)
  }
  g.adoptReceived(); // what the kernel has whole is kept, whatever the link does next
  if (!usable) {
    g.loseTransfers();
  }
}

/** One base tick of the network for all machines, after they ran (called on the first one): the links, the transfers on the line they share, and the feed into each kernel. */
export function netTick(this: Game): void {
  const { machines } = this.biz;
  for (const g of machines) {
    g.link = g.computeLink();
  }
  roomTick(this);
  for (const g of machines) {
    this.biz.running = g;
    receive(g);
  }
  this.runTransfers();
  for (const g of machines) {
    this.biz.running = g;
    g.feedKernel();
  }
}

/** Uploads that hold a client slot and move bytes. */
export function activeUploads(this: Game): Transfer[] {
  return this.uploads.filter((t) => t.waiting !== true);
}

/**
 * This machine's transfers holding a client slot, of both directions (the router's and the plan's `clients` cap those of all machines, `lineTransfers`). A download holds its slot while it has segments to put on the wire (a flow that has
 * sent them all and waits for the last acknowledgements holds none, as before there was a transport).
 */
export function activeTransfers(this: Game): number {
  return this.downloads.filter((t) => t.flow?.sending ?? true).length + this.activeUploads().length;
}

/** The megabytes a transfer really moves this tick: its share, but no more than is left (the last tick of a transfer is a part of one). */
const moved = (t: Transfer, share: number): number => Math.max(0, Math.min(share, t.totalMB - t.doneMB));

/**
 * Count the frames of `mb` megabytes of payload that cross the uplink port the way `dir` says (`rx`: into the machine, `tx`: out of it): the data frames
 * on the way they flow, and the acknowledgements the receiver sends back on the other way, one for `NET.ackEvery` data frames. The port's statistics are
 * these, and the jacks' activity lights follow them (`network/render/jackleds.ts`). Fractions stay in the totals, so a whole transfer counts exactly.
 */
function countFrames(f: { rx: number; tx: number }, mb: number, dir: 'rx' | 'tx'): void {
  const data = (mb * 1e6) / NET.frameBytes;
  f[dir] += data;
  f[dir === 'rx' ? 'tx' : 'rx'] += data / NET.ackEvery;
}

/** Results that wait to go out take the free client slots, in the order they were read out. */
function openUploads(g: Game): void {
  for (const t of g.uploads) {
    if (lineTransfers(g) >= g.link.bw.clients) {
      break;
    }
    if (t.waiting === true) {
      t.waiting = false;
    }
  }
}

/** Offers for this machine (`serverFor`) start to download while a client slot and a place in its spool are free. */
function openDownloads(g: Game): void {
  const slots = g.os?.queueSlots ?? 0;
  const caps = g.capsWith(true);
  while (lineTransfers(g) < g.link.bw.clients && g.reserved() < slots) {
    const next = pickOffer({
      offers: g.offersQ.waiting(),
      now: g.baseTick,
      bandTicks: NET.ageBandTicks,
      mayStart: (k) => g.biz.serverFor(k.cls) === g && needsMet(k.needs, caps).ok,
    });
    if (!next) {
      break;
    }
    g.offersQ.take(next.id);
    next.pluggedAt = g.baseTick;
    next.c0 = g.countersNow();
    delete next.ranAt;
    delete next.reloaded; // a returned offer starts over: it runs when the kernel begins it
    g.downloads.push(newDownload(g, next, false));
  }
}

/** Run every flow of the machine a tick (the segments it puts on the wire, `network/sim/transport.ts`) and move the bytes of its uploads, with its share of the line each way. */
function moveBytes(g: Game, share: { down: number; up: number }): void {
  // The line's bytes are shared among the downloads that have segments to send and room in their window. Each flow puts on the wire what its share and its window allow.
  const moving = g.downloads.filter((t) => t.flow?.moving === true).length;
  const each = moving > 0 ? share.down / 8 / moving : 0;
  for (const t of [...g.downloads, ...g.restores]) {
    runFlow(g, t, each);
  }
  // A download is whole when the kernel has acknowledged every segment (it has queued the job: the receive window holds it until the host sees that); one the sender gave up goes back to the offers.
  settleDownloads(g);
  g.restores = g.restores.filter((t) => t.flow?.done !== true && t.flow?.failed !== true);
  runUploads(g, share.up);
}

/**
 * One tick of the transfers of every machine with a usable link. A client slot serves one transfer of either direction, and the machines share the slots: the
 * results of all of them take the free ones first (they are paid work), then their downloads. The shares of the line are fixed before the first byte moves.
 */
export function runTransfers(this: Game): void {
  const turn = inTurn(this);
  for (const g of turn) {
    openUploads(g);
  }
  for (const g of turn) {
    openDownloads(g);
  }
  const work = turn.map((g) => ({ g, share: { down: lineShare(g, 'down'), up: lineShare(g, 'up') } }));
  for (const { g, share } of work) {
    this.biz.running = g;
    moveBytes(g, share);
  }
}

function abandonDownload(g: Game, t: Transfer): void {
  t.key.attempts++;
  g.offersQ.giveBack(t.key);
  g.netCount.lost++;
  g.wireQ.push({
    at: g.baseTick + 1,
    seg: { key: t.key.id, seq: 0, count: 0, total: 0, words: new Uint32Array(0), flags: NIC_FLAG_ABORT, limit: 0 },
  });
  g.note(
    'net',
    `download #${String(t.key.jobNo).padStart(2, '0')} failed: the machine did not answer, it goes back to the offers`,
  );
}

function settleDownloads(g: Game): void {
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

/** Move the bytes of the uploads that hold a client slot (they share the line's upload speed); a whole one is delivered. */
function runUploads(g: Game, upMbps: number): void {
  const sending = g.activeUploads();
  if (sending.length > 0) {
    const each = upMbps / 8 / sending.length;
    for (const t of sending) {
      countFrames(g.netFrames, moved(t, each), 'tx');
      t.doneMB += each;
    }
    for (const t of sending.filter((x) => x.doneMB >= x.totalMB)) {
      g.uploads = g.uploads.filter((x) => x !== t);
      g.spool = g.spool.filter((k) => k.id !== t.key.id); // delivery is the receipt: the spool slot is free
      g.netCount.uploaded++;
      g.netCount.delivered++;
      t.key.done = true;
      g.progress.firstNetJob = true;
      g.progress.firstOsJob = true;
      g.deliver(t.key, 'delivered over the network');
    }
  }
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
function runFlow(g: Game, t: Transfer, share: number): void {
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
function deliverAcks(g: Game): void {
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

/** The program of a job as a client sends it: generated from the job's template and seed (a USB key carries the same one). */
