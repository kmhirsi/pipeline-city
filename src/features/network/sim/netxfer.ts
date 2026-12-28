// Game feature: the network transfers (docs/NETWORK.md): one tick of downloads and uploads.
// Methods mixed into `Game` (see game.ts). Re-exported from network.ts.

import { fifoSegsOf, NET, pickOffer } from '.';
import { balancerTick, meterBalancer } from './balancerTick';
import { cabling } from './cabling';
import { Desk, takerOf, viaOf } from './dispatch';
import { countFrames, deliverAcks, newDownload, runFlow, settleDownloads } from './downloads';
import { inTurn, lineTransfers, transferShare } from './line';
import { hasFabric, trafficNow } from './traffic';
import type { Game } from '@/worker/game/game';
import type { Transfer } from '@/worker/game/internal';
import { clientTypeOf } from './ports';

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
  const plan = cabling(this.biz);
  for (const g of machines) {
    g.link = g.computeLink(plan);
  }
  roomTick(this);
  this.startSharing();
  for (const g of machines) {
    this.biz.running = g;
    receive(g);
  }
  balancerTick(this);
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
  let n = 0;
  for (const t of this.downloads) {
    n += (t.flow?.sending ?? true) ? 1 : 0;
  }
  for (const t of this.uploads) {
    n += t.waiting === true ? 0 : 1;
  }
  return n; // (each machine asks it of every other one, some times a tick)
}

/** The megabytes a transfer really moves this tick: its share, but no more than is left (the last tick of a transfer is a part of one). */
const moved = (t: Transfer, share: number): number => Math.max(0, Math.min(share, t.totalMB - t.doneMB));

/** Results that wait to go out take the free client slots, in the order they were read out. */
function openUploads(g: Game): void {
  for (const t of g.uploads.filter((u) => viaOf(g.biz, u.key.cls)?.linkUsable !== false)) {
    if (lineTransfers(g) >= g.link.bw.clients) {
      break;
    }
    if (t.waiting === true) {
      t.waiting = false;
    }
  }
}

/** Offers for this machine (`Desk`) start to download while a client slot and a place in its spool are free. */
function openDownloads(g: Game, desk: Desk): void {
  const slots = g.os?.queueSlots ?? 0,
    { room } = g.biz;
  while (desk.hasOne(g) && lineTransfers(g) < g.link.bw.clients && g.reserved() < slots) {
    const next = pickOffer({
      offers: g.offersQ.waiting(),
      now: g.baseTick,
      bandTicks: NET.ageBandTicks,
      mayStart: (k) => desk.takes(g, k),
    });
    if (!next) {
      break;
    }
    g.offersQ.take(next.id);
    desk.forget();
    if (room.sharing === 'on') {
      room.turns.took(takerOf(g));
    } else {
      room.balancer.last[clientTypeOf(next.cls)] = g.id;
    }
    next.pluggedAt = g.baseTick;
    next.c0 = g.countersNow();
    delete next.ranAt;
    delete next.reloaded; // a returned offer starts over: it runs when the kernel begins it
    g.downloads.push(newDownload(g, next, false));
  }
}

/** What a transfer has of the line in this tick each way, Mbit/s. */
type Shares = Record<'down' | 'up', (t: Transfer) => number>;

/** Run every flow of the machine a tick (the segments it puts on the wire, `network/sim/transport.ts`) and move the bytes of its uploads, with what each of them has of the line. */
function moveBytes(g: Game, share: Shares): void {
  // The line's bytes are shared among the downloads that have segments to send and room in their window. Each flow puts on the wire what its share and its window allow.
  for (const t of [...g.downloads, ...g.restores]) {
    runFlow(g, t, share.down(t) / 8);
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
  const { room } = this.biz;
  const desk = new Desk(this.biz);
  for (const g of turn) {
    openUploads(g);
  }
  for (const g of turn) {
    openDownloads(g, desk);
  }
  room.traffic = hasFabric(this) ? trafficNow(this) : null;
  room.uplinks.tick(this, room.traffic);
  meterBalancer(this);
  const work = turn.map((g) => ({ g, share: { down: transferShare(g, 'down'), up: transferShare(g, 'up') } }));
  for (const { g, share } of work) {
    this.biz.running = g;
    moveBytes(g, share);
  }
}

/** Move the bytes of the uploads that hold a client slot (they share the line's upload speed); a whole one is delivered. */
function runUploads(g: Game, share: Shares['up']): void {
  const sending = g.activeUploads();
  if (sending.length > 0) {
    for (const t of sending) {
      const each = share(t) / 8;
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
