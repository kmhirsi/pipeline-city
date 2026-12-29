/* oxlint-disable import/max-dependencies -- the sheet between the page and the sim: a real game stands on the other side */
import { assert, beforeEach, describe, expect, it } from 'vitest';
import * as simLink from '@/app/simLink';
import { snapshot } from '@/app/store';
import { must } from '@/core/sim/must';
import { newPcOpen } from '@/core/ui/state';
import { layoutOf } from '@/features/board/sim/buildspecs';
import type * as builds from '@/features/board/sim/buildspecs';
import type { Game } from '@/worker/game/game';
import { netRig } from '@/worker/game/testkit';
import type { FromSim, ToSim } from '@/worker/protocol';
import { LOW_PC } from '../../sim/machineOffers';
import { PC_BUILDS } from '../../sim/newPc/pcRecipes';
import { buyWhole } from '../shop/own/waiting';
import * as sheet from './sheet';
import * as view from './sheetView';

/** A worker that keeps what the page sends, and lets the test answer. */
class Sim extends EventTarget {
  sent: ToSim[] = [];
  postMessage(m: ToSim): void {
    this.sent.push(m);
  }
  say(data: FromSim): void {
    this.dispatchEvent(new MessageEvent('message', { data }));
  }
}

let sim = new Sim(),
  game: Game = netRig('ssd1');

/** The parts of a machine as the game has them. */
const partsOf = ({ caseTier, boardTier, devices, os }: ReturnType<Game['snapshot']>): builds.BuildLayout =>
  layoutOf({ caseTier, boardTier, devices, os: os?.tier ?? 0 });

/** The sheet opens, as from the shop. */
async function open(): Promise<void> {
  buyWhole('pc2');
  await Promise.resolve();
}

beforeEach(() => {
  newPcOpen.value = false;
  sim = new Sim();
  const isWorker = (x: unknown): x is Worker => x === sim;
  assert(isWorker(sim));
  simLink.link.worker = sim;
  game = netRig('ssd1');
  game.money = 1e6;
  game.inventory = [];
  snapshot.value = game.snapshot();
});

describe('the sheet of a new PC', () => {
  it('opens from the shop with a build that one press buys, and buys nothing before', async () => {
    await open();
    expect(newPcOpen.value).toBe(true);
    expect(sim.sent).toStrictEqual([]);
    expect(view.layout.value).toStrictEqual(PC_BUILDS[0]);
    expect(view.plan.value?.why).toBeNull();
    sheet.buyIt();
    expect(sim.sent).toMatchObject([{ type: 'newPc', order: { layout: PC_BUILDS[0], hand: false } }]);
    expect(newPcOpen.value).toBe(false);
  });

  it('starts over each time that it opens', async () => {
    await open();
    sheet.choose('low');
    sheet.setByHand(true);
    newPcOpen.value = false;
    await open();
    expect([view.preset.value, view.byHand.value]).toStrictEqual(['best', false]);
  });

  it('changes a part, and is no build of the shop then', async () => {
    await open();
    sheet.choose('low');
    view.openRow.value = 'ram';
    sheet.change(
      must(
        view.options.value.find((o) => o.key === 'ram1b'),
        'the stick',
      ),
    );
    expect(view.layout.value.parts.map((p) => p.spec)).toContain('ram1b');
    expect([view.preset.value, view.openRow.value]).toStrictEqual([null, null]);
  });

  it('comes in parts when the player builds it, and always when a part is missing', async () => {
    await open();
    sheet.choose('empty');
    expect([view.mustBuild.value, view.byHand.value, view.plan.value?.total]).toStrictEqual([true, true, 380]);
    sheet.choose('low');
    expect([view.mustBuild.value, view.byHand.value]).toStrictEqual([false, false]);
    sheet.setByHand(true);
    sheet.buyIt();
    expect(sim.sent).toMatchObject([{ type: 'newPc', order: { layout: LOW_PC, hand: true } }]);
  });

  it('asks the sim for the parts of a PC, and buys one like it', async () => {
    await open();
    sheet.choose(1);
    expect(sim.sent).toMatchObject([{ type: 'readMachine', machine: 1 }]);
    const s = game.snapshot();
    sim.say({ type: 'machine', machine: 1, snapshot: s });
    expect(view.layout.value).toStrictEqual(partsOf(s));
    sheet.buyIt();
    expect(sim.sent.at(-1)).toMatchObject({ type: 'newPc', order: { like: 1 } });
  });

  it('is not worked out again while the shop, the money and Parts are the same', async () => {
    await open();
    const before = view.rows.value;
    snapshot.value = game.snapshot();
    expect(view.rows.value).toBe(before);
  });
});
