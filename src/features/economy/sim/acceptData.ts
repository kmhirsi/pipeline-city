// Game feature: the rules that take data of clients for the player (features/jobs/JOBS.md "Accept for me"). A rule never takes what the last known speed says will be missed.
// The export is a `Game` method (see game.ts).

import { usd } from '@/core/sim/usd';
import type { Game } from '@/worker/game/game';
import { RULES_EVERY } from './acceptBook';
import type * as book from './acceptBook';
import { tell } from './acceptRules';
import { allDrives } from './cloudDrives';
import * as fit from './contractFit';
import * as contractsSim from './contracts';
import { holdPay } from './economy';

/** What the client pays for the whole hold on a plain drive. */
const holdOf = (g: Game, o: contractsSim.ContractOffer): number =>
  o.duration *
  holdPay({
    cfg: g.cfg,
    kib: contractsSim.kibOf(o.blocks),
    hot: contractsSim.contractKind(o.kind)?.hot === true,
    mirrored: false,
    levelPay: o.levelPay,
  });

/** Why the rule does not take this data, before it looks for a drive. */
function whyNoData(g: Game, o: contractsSim.ContractOffer, { least, most }: book.AcceptRule): string | null {
  const pay = holdOf(g, o),
    now = g.contracts.filter((c) => c.kind === o.kind).length;
  if (pay < least) {
    return `it pays ${usd(pay)}, your least is ${usd(least)}`;
  }
  if (now >= most) {
    return `${now} of these run already, your most is ${most}`;
  }
  return g.contracts.some((c) => fit.missesLeft(c) === 0) ? 'a contract is one miss from its end' : null;
}

/** The best drive that keeps its room and its speed; or the one reason why there is none. */
function driveWith(facts: readonly fit.DriveFact[], o: contractsSim.ContractOffer): fit.DriveFact | string {
  const holds = fit.drivesFor(facts, o),
    roomy = holds.filter((f) => f.free - o.blocks >= f.blocks * fit.KEEP_FREE),
    good = roomy.find((f) => !fit.isBusy(f, o));
  if (good) {
    return good;
  }
  if (holds.length === 0) {
    return fit.closestWhy(facts, o);
  }
  return roomy.length === 0 ? 'a quarter of the drive must stay free' : 'reads would come too late';
}

/** The rules for data look at the open offers. */
export function acceptData(this: Game): void {
  const { rules } = this.biz.accept;
  if (this.baseTick % RULES_EVERY !== 0) {
    return;
  }
  for (const o of this.contractOffers.filter((x) => rules[x.kind].on)) {
    const line = { rule: o.kind, offer: String(o.id), client: o.client },
      to = whyNoData(this, o, rules[o.kind]) ?? driveWith(allDrives(this.biz), o);
    if (typeof to === 'string') {
      tell(this, { ...line, took: false, text: to });
      continue;
    }
    const done = this.biz.machine(to.machine)?.acceptContract(o.id, to.deviceId),
      c = done?.ok === true ? this.contracts.find((x) => x.id === done.contractId) : undefined;
    if (c) {
      c.auto = true;
      tell(this, { ...line, took: true, text: `${usd(holdOf(this, o))}, on ${to.on}` });
    }
  }
}
