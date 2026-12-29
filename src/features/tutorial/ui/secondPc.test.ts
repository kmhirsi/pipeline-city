/* oxlint-disable import/max-dependencies -- the guide plays a real game: the purchase, the place and the sale of a PC */
import { describe, expect, it } from 'vitest';
import { machineAccount } from '@/core/ui/testdata.fleet';
import { must } from '@/features/cpu/sim/must';
import { LOW_PC } from '@/features/economy/sim/machineOffers';
import { newPc } from '@/features/economy/sim/newPc/newPc';
import { sellMachine } from '@/features/economy/sim/whole';
import { settlePc } from '@/features/economy/sim/newPc/settlePc';
import { Game } from '@/worker/game/game';
import { placePc } from '@/worker/game/site/placeGame';
import { pagesOf } from './dialogue';
import * as secondPc from './secondPc';
import { INITIAL_TUTORIAL } from './tutorialTypes';

/** A player at level 10 with a router and a plan, who has just bought one more PC to build it by hand. */
function inParts(): Game {
  const g = new Game({ seed: 3, preassembled: true, startLevel: 10, economy: { levelGating: false } });
  g.money = 1e6;
  for (const id of ['router1', 'isp1']) {
    g.purchase(id);
  }
  newPc(g, { layout: LOW_PC, hand: true });
  g.install(
    must(
      g.inventory.find((i) => i.spec === 'router1'),
      'router on the shelf',
    ).id,
  );
  return must(g.biz.machine(2), 'PC 2');
}
/** The same with the PC on the bench. */
function bought(): Game {
  const pc = inParts();
  placePc(pc, 'bench');
  return pc;
}

const cardOf = (pc: Game, st = INITIAL_TUTORIAL, inView = 2) =>
  secondPc.pcGuide(pc.snapshot(), { inView, machines: pc.biz.machines.map((m) => m.machineSummary()) }, st);

/** Does the one thing the card asks: drags the lit part in, buys the lit part, plugs the lit cable, or presses Power. */
function follow(pc: Game): { ok: boolean } {
  const s = pc.snapshot();
  const targets = cardOf(pc)?.step.targets(s) ?? [];
  const named = (prefix: string) => targets.find((t) => t.startsWith(prefix))?.slice(prefix.length);
  const item = s.inventory.find((i) => i.id === named('inv:'));
  if (item) {
    return pc.install(
      item.id,
      targets.find((t) => item.freeSlots.includes(t)),
    );
  }
  const buy = named('buy:');
  if (buy !== undefined) {
    return pc.purchase(buy);
  }
  const cable = named('cable.');
  if (cable !== undefined) {
    return pc.connectCable(cable);
  }
  return targets.includes('power') ? pc.powerButton() : { ok: true };
}

/** Follows the guide for `ticks`: the cards in the order they came up, and what the game refused. */
function play(pc: Game, ticks: number): { cards: string[]; refused: { ok: boolean }[] } {
  const cards = new Set<string>();
  const refused: { ok: boolean }[] = [];
  for (let i = 0; i < ticks; i++) {
    cards.add(cardOf(pc)?.step.id ?? 'none');
    const r = follow(pc);
    if (!r.ok) {
      refused.push(r);
    }
    pc.biz.first.advanceBaseTick();
  }
  return { cards: [...cards], refused };
}

describe('the guide of a new PC', () => {
  it('asks first for a place in the room, whatever is in view', () => {
    const pc = inParts();
    expect(cardOf(pc)).toMatchObject({ step: { id: 'pc2place' }, act: 'place' });
    expect(cardOf(pc, INITIAL_TUTORIAL, 1)?.step.id).toBe('pc2place');
  });

  it('needs nothing more of a PC that comes built than its place, in view or not', () => {
    const { first } = inParts().biz;
    for (const m of first.biz.machines.filter((x) => x !== first)) {
      sellMachine(m, false);
    }
    newPc(first, { layout: LOW_PC });
    const pc = must(first.biz.machines.at(-1), 'the new PC');
    expect(cardOf(pc, INITIAL_TUTORIAL, pc.id)).toMatchObject({ step: { id: 'pc2place' }, label: pc.name });
    settlePc(pc, 'bench');
    expect([cardOf(pc, INITIAL_TUTORIAL, pc.id), cardOf(pc, INITIAL_TUTORIAL, 1)]).toStrictEqual([null, null]);
  });

  it('leads from the bare case to a PC on the network by its own targets', () => {
    const pc = bought();
    expect(cardOf(pc)?.label).toBe('PC 2, step 1 of 2');
    expect(play(pc, 200)).toStrictEqual({ cards: ['pc2build', 'pc2connect', 'none'], refused: [] });
    expect(pc.machineSummary().clients.length).toBeGreaterThan(0);
  });

  it('asks for clients where the player splits them by hand, with the way to the Traffic window', () => {
    const pc = bought();
    pc.biz.room.sharing = 'hand';
    expect(play(pc, 200)).toStrictEqual({ cards: ['pc2build', 'pc2connect', 'pc2clients'], refused: [] });
    expect(cardOf(pc)).toMatchObject({ label: 'PC 2, step 3 of 3', act: 'ports' });
  });

  it('shows the way to the PC while the other one is in view', () => {
    expect(cardOf(bought(), INITIAL_TUTORIAL, 1)).toMatchObject({ step: { id: 'pc2away' }, act: 'show' });
  });

  it('asks for the cords, not to build it again, once a PC that is built goes to another place', () => {
    const pc = bought();
    play(pc, 200);
    pc.powerButton();
    expect(placePc(pc, 'w-low')).toStrictEqual({ ok: true });
    pc.biz.first.advanceBaseTick();
    const card = cardOf(pc),
      s = pc.snapshot();
    expect(card?.step.id).toBe('pc2connect');
    expect(card?.step.goal?.(s)).toBe('Next: its 2 cords to the room.');
  });

  it('asks for the power to go off before a part goes in', () => {
    const s = { ...bought().snapshot(), powered: true };
    const machines = [machineAccount(), machineAccount({ id: 2, offline: 'no cable' })];
    expect(secondPc.pcGuide(s, { inView: 2, machines }, INITIAL_TUTORIAL)?.problem).toMatch(/switch it off/u);
  });

  it('sends the player to the shop when the shelf has no such part', () => {
    const s = { ...bought().snapshot(), inventory: [] };
    const machines = [machineAccount(), machineAccount({ id: 2, offline: 'no cable' })];
    const step = secondPc.pcGuide(s, { inView: 2, machines }, INITIAL_TUTORIAL)?.step;
    expect(step?.targets(s)).toStrictEqual(['hud:shop']);
    expect(step?.goal?.(s)).toMatch(/the Shop sells one/u);
  });

  it('lights the best part when an old one lies next to it on the shelf', () => {
    const pc = bought();
    pc.purchase('cpu0');
    pc.purchase('cpu2');
    const best = must(
      pc.inventory.find((i) => i.spec === 'cpu2'),
      'the new processor',
    );
    expect(cardOf(pc)?.step.targets(pc.snapshot())).toStrictEqual(['inventory', `inv:${best.id}`, 'cpu0']);
  });

  it('is over once clients reach the PC, and after Skip', () => {
    const pc = bought();
    const machines = [machineAccount(), machineAccount({ id: 2, clients: ['web'] })];
    expect(secondPc.pcServes(machines)).toBe(true);
    expect(secondPc.pcGuide(pc.snapshot(), { inView: 2, machines }, INITIAL_TUTORIAL)).toBeNull();
    expect(cardOf(pc, { ...INITIAL_TUTORIAL, acks: [secondPc.PC2_ACK] })).toBeNull();
  });

  it('is not there with one PC', () => {
    expect(cardOf(new Game({ seed: 3, preassembled: true }))).toBeNull();
    expect(secondPc.pcServes([machineAccount({ clients: ['web'] })])).toBe(false);
  });

  it('is not there for a server, which can come before the second PC', () => {
    const machines = [machineAccount(), machineAccount({ id: 2, kind: 'server' })];
    const s = new Game({ seed: 3, preassembled: true }).snapshot();
    expect(secondPc.pcGuide(s, { inView: 1, machines }, INITIAL_TUTORIAL)).toBeNull();
  });

  it('keeps every page short enough for the card', () => {
    const lengths = secondPc.GUIDE_TEXTS.flatMap((t) => pagesOf(t)).map((page) => page.length);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(140);
  });
});
