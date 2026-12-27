// The fields of the business that every machine reads and writes as its own: `game.money` is `game.biz.money`.

import type { Business } from './business';
import type { Room } from './room';

const BUSINESS_FIELDS = [
  'cfg',
  'sandbox',
  'billedWh',
  'nextBillTick',
  'unpaid',
  'unpaidSince',
  'billPaid',
  'lastBill',
  'money',
  'baseTick',
  'completed',
  'dropped',
  'declined',
  'expired',
  'lastCompleted',
  'avgTurnaround',
  'repParts',
  'clientBase',
  'lvl',
  'levelTicks',
  'leveledUpAt',
  'recentUnlocks',
  'sandboxLevel',
  'sandboxOff',
  'sandboxKindsOff',
  'tray',
  'nextKeyId',
  'inventory',
  'nextInvId',
  'contractOffers',
  'contracts',
  'nextContractId',
  'contractRng',
  'orders',
  'trade',
  'progress',
  'firstBootTick',
  'log',
  'jobLog',
  'dex',
  'level',
] as const satisfies readonly (keyof Business)[];

const ROOM_FIELDS = [
  'routerTier',
  'ispTier',
  'networkLinked',
  'deadTicks',
  'powerCut',
  'offersQ',
] as const satisfies readonly (keyof Room)[];

/** The fields of the business and its room that a `Game` has as its own. */
export type SharedState = Pick<Business, (typeof BUSINESS_FIELDS)[number]> & Pick<Room, (typeof ROOM_FIELDS)[number]>;

/** Gives `proto` (the prototype of `Game`'s state) an accessor for every shared field: `get money() { return this.biz.money; }` and its setter. */
export function shareBusiness(proto: { readonly biz: Business }): void {
  for (const key of BUSINESS_FIELDS) {
    Object.defineProperty(proto, key, {
      configurable: true,
      get(this: { biz: Business }) {
        return this.biz[key];
      },
      set(this: { biz: Business }, value: unknown) {
        Object.assign(this.biz, { [key]: value });
      },
    });
  }
  for (const key of ROOM_FIELDS) {
    Object.defineProperty(proto, key, {
      configurable: true,
      get(this: { biz: Business }) {
        return this.biz.room[key];
      },
      set(this: { biz: Business }, value: unknown) {
        Object.assign(this.biz.room, { [key]: value });
      },
    });
  }
}
