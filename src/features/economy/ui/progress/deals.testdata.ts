// Client orders, data to keep and jobs of the log, for the tests of the Jobs window.
import type { JobLogEntry } from '@/features/jobs/sim/joblog';
import type { ContractOfferSnap, ContractSnap } from '@/worker/game/types';
import type { OrderOfferSnap, OrderSnap, OrdersSnap } from '../../sim/orders/snapTypes';

export const offer = (o: Partial<OrderOfferSnap> = {}): OrderOfferSnap => ({
  id: '3-6-batch',
  kind: 'loan',
  client: 'Acme Archives',
  count: 14,
  duration: 1200,
  limit: null,
  bonus: 840,
  left: 600,
  missing: [],
  ...o,
});

export const active = (o: Partial<OrderSnap> = {}): OrderSnap => ({
  id: '3-6-batch',
  kind: 'loan',
  client: 'Acme Archives',
  count: 10,
  duration: 1000,
  limit: null,
  bonus: 840,
  done: 5,
  left: 600,
  ...o,
});

/** A loan plan that ran for 31 s, from 110 to 141. */
export const job = (o: Partial<JobLogEntry> = {}): JobLogEntry => ({
  id: 1,
  type: 'loan',
  scale: 1,
  outcome: 'done',
  arrival: 0,
  start: 100,
  ran: 110,
  finish: 141,
  end: 141,
  deadline: 900,
  payout: 30,
  late: false,
  attempts: 1,
  os: 1,
  ...o,
});

export const orders = (o: Partial<OrdersSnap> = {}): OrdersSnap => ({
  offers: [],
  active: null,
  ended: [],
  known: true,
  ...o,
});

export const ended = (how: OrdersSnap['ended'][number]['how']): OrdersSnap['ended'][number] => {
  const { id, kind, client, count, done, bonus, limit } = active();
  return { id, kind, client, count, done, bonus, limit, how, tick: 9 };
};

export const data = (o: Partial<ContractOfferSnap> = {}): ContractOfferSnap => ({
  id: 4,
  kind: 'cloud.archive',
  name: 'Cold archive',
  client: 'Acme Archives',
  hot: false,
  bytes: 6144,
  duration: 1500,
  readEvery: 200,
  minDriveTier: 0,
  rate: 0.25,
  mirrorRate: 0.3,
  fee: 5,
  penalty: 90,
  expiresIn: 300,
  canAccept: true,
  why: null,
  deviceId: 'd1',
  drives: [{ deviceId: 'd1', name: 'Hard drive', why: null }],
  ...o,
});

export const held = (o: Partial<ContractSnap> = {}): ContractSnap => ({
  id: 4,
  kind: 'cloud.archive',
  name: 'Cold archive',
  client: 'Acme Archives',
  hot: false,
  deviceId: 'd1',
  drive: 'Hard drive',
  bytes: 6144,
  mirrored: false,
  duration: 1500,
  left: 375,
  health: 'ok',
  nextRead: 20,
  pending: 0,
  served: 7,
  missed: 0,
  maxMisses: 4,
  rate: 0.25,
  earned: 280,
  fees: 10,
  ...o,
});
