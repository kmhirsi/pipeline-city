import { assert, expect, test } from 'vitest';
import { specSheet } from '@/features/board/sim/buildspecs';
import { fullDrawW } from '@/features/board/sim/compat';
import { getSpec } from '@/features/board/sim/specs';
import { Game } from '@/worker/game/game';
import { CHALLENGES } from './challenges';
import { QUICK_TASKS, runBenchTasks } from './pcbench';

const COMMON = ['ram1b', 'nvme2', 'nic1', 'router2', 'gpu1', 'npu1', 'os1'];

/** A machine of these parts, in the order that they go in. */
function built(parts: readonly string[]): Game {
  const g = new Game({ seed: 1, sandbox: true, preassembled: true });
  for (const d of g.snapshot().devices.filter((x) => x.kind === 'ram')) {
    g.uninstall(d.id);
  }
  for (const id of parts) {
    const bought = g.purchase(id);
    const fitted = bought.ok && bought.invId !== undefined ? g.install(bought.invId) : bought;
    assert.isTrue(fitted.ok, id);
  }
  g.purchase('isp2');
  g.connectLan();
  return g;
}

/** The challenges that a machine of these parts meets, scored as the benchmark screen scores it. */
async function metBy(parts: readonly string[]): Promise<string[]> {
  const g = built(parts),
    { tier: boardTier, caseTier } = g.board,
    specs = g.board.devices.map((d) => d.spec),
    drawW = fullDrawW(g.board),
    { budget: price, loadW } = specSheet({ boardTier, caseTier, specs, drawW }),
    fans = specs.filter((id) => getSpec(id)?.kind === 'fan').length,
    scored = await runBenchTasks(g, QUICK_TASKS),
    results = Object.fromEntries(scored.map((r) => [r.id, r]));
  return CHALLENGES.filter((c) => c.met({ results, price, loadW, fans })).map((c) => c.id);
}

// (when the balance of the sim or a price moves and this fails, set the numbers of challenges.ts again)
test('each challenge can be reached, and the two machines are not the same', async () => {
  await expect(metBy(['board2', 'psu1', 'cpu1', ...COMMON])).resolves.toStrictEqual(['cheap']);
  await expect(metBy(['board2', 'psu2', 'cpu2', ...COMMON, 'cooler1', 'fan120'])).resolves.toStrictEqual([
    'quiet',
    'lean',
  ]);
});
