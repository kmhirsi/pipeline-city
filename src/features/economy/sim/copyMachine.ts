// Buys and builds a second machine like one that stands (GAME.md "A copy of a machine"). `copyPlan.ts` says what it takes; here it is bought and fitted
// with the commands that the player has, so a copy can hold nothing that a player could not build.

import { getSpec } from '../../board/sim/specs';
import { layoutOf } from '../../board/sim/buildspecs';
import type * as builds from '../../board/sim/buildspecs';
import type { Game } from '@/worker/game/game';
import { MACHINE_NAME_MAX } from '@/worker/game/machineKinds';
import { freePlace, placePc } from '@/worker/game/site/placeGame';
import { purchasesOf } from '@/worker/game/snapshotPlayer';
import type { Result } from '@/worker/game/types';
import { planCopy } from './copyPlan';
import type * as plans from './copyPlan';
import { deliverPc } from './newPc/deliverPc';
import { fitParts, fitSpec } from './newPc/fitAll';

export const gameLayout = ({ board, os }: Game): builds.BuildLayout =>
  layoutOf({ caseTier: board.caseTier, boardTier: board.tier, devices: board.devices, os: os?.spec.tier ?? 0 });

/** What a machine with these parts takes and costs now. */
export const planOf = (g: Game, layout: builds.BuildLayout): plans.CopyPlan =>
  planCopy({
    layout,
    purchases: purchasesOf(g),
    parts: g.inventory.map((i) => i.spec),
    money: g.money,
  });

export const copyPlanOf = (g: Game): plans.CopyPlan => planOf(g, gameLayout(g));

/** The next free name after a name of the player's own: "Web box", "Web box 2". */
export function nextName(name: string, taken: readonly string[]): string {
  const { stem = name, gap = ' ', last = '1' } = /^(?<stem>.*?)(?:(?<gap> ?)(?<last>\d+))?$/u.exec(name)?.groups ?? {};
  for (let n = Number(last) + 1; ; n++) {
    const tail = `${gap}${n}`,
      next = `${stem.slice(0, MACHINE_NAME_MAX - tail.length).trimEnd()}${tail}`;
    if (!taken.includes(next)) {
      return next;
    }
  }
}

/** The id that a drive or a set of `from` has in `to`: the one in the same place. */
function sameDrive(from: Game, to: Game, id: string): string | undefined {
  const slot = from.osDrive(id)?.slot;
  return (to.driveSets.find((s) => s.port === slot) ?? to.board.devices.find((d) => d.slot === slot))?.id;
}

/** The sets of drives, the operating system and its choices. */
function copyDrives(from: Game, to: Game): void {
  for (const { kind, bays } of from.driveSets) {
    to.makeDriveSet({ kind, bays: [...bays] });
  }
  for (const bay of from.spareBays.filter((b) => !to.spareBays.includes(b))) {
    to.setSpareBay(bay, true);
  }
  if (from.os) {
    fitSpec(to, from.os.spec.id, from.osDrive(from.os.deviceId)?.slot);
  }
  const { spoolSlots, spoolOff, spoolAlloc, dataReserve } = from.osCfg,
    moved = (table: Record<string, number>): Record<string, number> =>
      Object.fromEntries(
        Object.entries(table).flatMap(([id, n]) => {
          const same = sameDrive(from, to, id);
          return same === undefined ? [] : [[same, n]];
        }),
      );
  to.osCfg = {
    spoolSlots,
    spoolOff: spoolOff.map((id) => sameDrive(from, to, id)).filter((id) => id !== undefined),
    spoolAlloc: moved(spoolAlloc),
    dataReserve: moved(dataReserve),
  };
}

/** The clocks and the cables. */
function copySetup(from: Game, to: Game): void {
  for (const d of from.board.devices) {
    const same = to.board.devices.find((x) => x.slot === d.slot && x.spec === d.spec),
      kind = getSpec(d.spec)?.kind;
    if (!same || d.clock === undefined) {
      continue;
    }
    if (kind === 'cpu') {
      to.setCpuClock(d.clock);
    } else if (kind === 'ram') {
      to.setRamClock(same.id, d.clock);
    }
  }
  const port = (id: string | null): string | undefined => {
    const slot = from.board.devices.find((d) => d.id === id)?.slot;
    return slot === undefined ? undefined : to.board.devices.find((d) => d.slot === slot)?.id;
  };
  for (const cable of to.missingCables()) {
    to.connectCable(cable, cable === 'video' ? port(from.video) : undefined);
  }
  if (from.lan !== null) {
    to.connectCable('lan', port(from.lan));
  }
}

/** The kit that the copy has no use for goes back to the shop, which has paid for it (`buy`). The last of each kind: the player's own parts stay. */
function giveBack(g: Game, specs: readonly string[]): void {
  for (const spec of specs) {
    const item = g.inventory.findLast((i) => i.spec === spec);
    g.inventory = g.inventory.filter((i) => i !== item);
  }
}

/**
 * Buys what the copy lacks. The plan has checked the money and the levels, so a refusal here is a bug: nothing may be half bought in silence. What the shop
 * pays for the spare kit is taken off first, so the money that the plan asks for is enough.
 */
function buy(g: Game, { offer, lines, back }: plans.CopyPlan): Game {
  g.money += back.value;
  g.tradeBuy(offer?.name ?? '', -back.value);
  const get = (id: string): void => {
    const r = g.purchase(id);
    if (!r.ok) {
      throw new Error(`copy of ${g.name}: ${id}: ${r.reason}`);
    }
  };
  const before = new Set(g.biz.machines);
  get(offer?.id ?? '');
  for (const { spec, buy: n } of lines) {
    for (let i = 0; i < n; i++) {
      get(spec);
    }
  }
  const made = g.biz.machines.find((m) => !before.has(m));
  if (!made) {
    throw new Error(`copy of ${g.name}: the shop sent no machine`);
  }
  return made;
}

/** The name of a copy, when the player has given the first one a name of his own. */
function ownName({ name, biz }: Game): { name?: string } {
  const taken = biz.machines.map((m) => m.name);
  return /^(?:PC|Server) \d+$/u.test(name) ? {} : { name: nextName(name, taken) };
}

/** The new machine with its parts in, from the shop and from Parts: a PC in Parts, a server in its rack. */
function builtOf(g: Game, plan: plans.CopyPlan): { made: Game; left: number } {
  const layout = gameLayout(g),
    own = ownName(g);
  if (g.kind === 'pc') {
    return deliverPc(g, { plan, layout, ...own });
  }
  const made = Object.assign(buy(g, plan), own),
    left = fitParts(made, layout);
  giveBack(g, plan.back.specs);
  return { made, left };
}

/** One more machine like this one, built and off: a PC waits in Parts for its place. */
export function buildLike(g: Game, plan: plans.CopyPlan): { made: Game; left: number } {
  const built = builtOf(g, plan),
    { made } = built;
  copyDrives(g, made);
  copySetup(g, made);
  return built;
}

/** One more machine like this one, built, plugged and off, a PC at the first free place that takes it. It is the machine in view from then on. */
export function copyMachine(g: Game): Result<{ machine: number }> {
  const plan = copyPlanOf(g);
  if (plan.why !== null) {
    return { ok: false, reason: plan.why };
  }
  const { biz } = g,
    { made, left } = buildLike(g, plan);
  if (made.kind === 'pc') {
    placePc(made, freePlace(biz, made.board.caseTier));
    copySetup(g, made); // (the cords to the room go in now that it stands there)
  }
  biz.focus = made.id;
  made.pacer.show();
  made.note(
    'install',
    `${made.name} is built like ${g.name}${left > 0 ? `: ${left} parts did not go in, they are in Parts` : ''}`,
  );
  return { ok: true, machine: made.id };
}
