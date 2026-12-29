// The shapes of the network of the rack in the snapshot (`Snapshot.rackNet`): the switches, the load balancer, and what each server's management controller tells.

import type { ShelfId } from '@/worker/game/site/places';
import type { RackId } from '@/worker/game/site/racks';
import type { Balancing } from './balancer';
import type { ClientType } from './ports';
import type { UplinkPart } from './uplink';

export interface SnapPort {
  up: boolean;
  /** 0 to 1 of its speed. */
  busy: number;
  /** The machine whose cable is in it, and whether that is the cable of its management controller; neither at the uplink's. */
  machine?: number;
  managed?: boolean;
  /** The switch whose uplink is in it. */
  switch?: number;
}

/** A part that the player can buy, and why it is of no use now. */
interface SnapOffer {
  price: number;
  block: string | null;
}

export interface SnapSwitch {
  /** Its gear id; a small one has a number below 0. */
  id: number;
  /** "switch in the half rack". */
  name: string;
  /** Its rack, or the shelf that has it. */
  rack: RackId | null;
  shelf: ShelfId | null;
  on: boolean;
  /** The switch that its uplink goes to, or null: the router. */
  above: number | null;
  /** The cables of its uplink, their speed together (Mbit/s each way), and whether they are in the 10 Gbit/s cages. */
  links: number;
  mbps: number;
  fast: boolean;
  /** How full the uplink was lately each way, 0 to 1, and whether clients wait for it. */
  down: number;
  up: number;
  full: boolean;
  /** Transfers that the uplink holds back now, and the megabytes they still have to send. */
  held: number;
  queueMB: number;
  /** The copper ports first, then the cages. */
  ports: SnapPort[];
  offers: Record<UplinkPart, SnapOffer>;
}

export interface SnapBalancer {
  owned: boolean;
  price: number;
  /** The machine it runs on, or null, and whether clients reach it there. */
  machine: number | null;
  live: boolean;
  /** The player has switched it off. */
  off: boolean;
  how: Balancing;
  groups: Partial<Record<ClientType, number[]>>;
  /** The machines it leaves out: they do not answer. */
  out: number[];
  /** The jobs that it follows, the most it can, and the part of its machine's processor that they take (0 to 1). */
  open: number;
  most: number;
  share: number;
  /** The memory that it holds there, bytes. */
  ramBytes: number;
  /** What it did in the last minute of game time: the clients that each machine got from it, how many ticks sooner a client gets his answer than in turn (the mean), and the jobs that it took from a machine that went down. */
  minute: { sent: Record<number, number>; sooner: number; saved: number };
  /** Why it cannot run on a machine, by the machine's id; one that can is not listed. */
  blocks: Record<number, string>;
}

interface SnapTemp {
  id: string;
  name: string;
  kind: 'cpu' | 'ram' | 'card' | 'drive';
  tempC: number;
  /** It slows itself down from here on. */
  limitC: number;
}

/** What the controller reads in its server. */
export interface SnapSensors {
  watts: number;
  inletC: number;
  temps: SnapTemp[];
  /** The fans that turn or could, the bays, and their speed (0 to 1). */
  fans: { good: number; dead: number; bays: number; speed: number };
  /** `cord`: it has power at its cord. */
  supplies: { slot: string; name: string; watts: number; loadW: number; ok: boolean; cord: boolean }[];
  drives: { slot: string; name: string; wearPct: number; state: 'good' | 'worn' | 'damaged' | 'dead' }[];
  driveBays: number;
  /** The drive sets of its storage controller. */
  sets: { name: string; state: 'ok' | 'degraded' | 'rebuilding' | 'failed' }[];
  /** The parts that wear out and die soon: where each one is, and the sign. */
  failing: { place: string; sign: string }[];
}

export interface SnapController {
  machine: number;
  /** The depth of its chassis, mm, and the drive bays that have a drive in them, from 0. */
  depth: number;
  bays: number[];
  /** Why the laptop cannot reach the controller, or null. */
  lost: string | null;
  /** The blue light on the server's front that shows which one it is. */
  light: boolean;
  /** How many PCs' worth of clients it brings (`clientShare.ts`). */
  brings: number;
  /** Null while the laptop cannot reach it. */
  sensors: SnapSensors | null;
}

export interface SnapRackNet {
  /** The router's jacks, and the ones in use. */
  router: { ports: number; used: number };
  switches: SnapSwitch[];
  /** Null before the level that sells it. */
  balancer: SnapBalancer | null;
  controllers: SnapController[];
}
