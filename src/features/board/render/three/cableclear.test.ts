// Every cable of the machine, plugged in and loose, in the room, on the desk, on the bench, on a shelf and under the desk, and on the studio's wall (Build my PC), for the ready-made machines: no cord and no plug
// goes into the floor, the desk, a wall, the case or a part (cablereach3d.ts `looseAt`, plugbox.ts, ropesolve.ts), and none hangs far with nothing to hold
// it. Each rig says what its cable keeps off (`CableRig.env`); a loose plug's corners are read off its model as it lies (cablecheck.ts).
import { afterAll, describe, expect, it } from 'vitest';
import { fullGame, presetGame } from '@/features/board/sim/buildpreset';
import { BUILD_PRESETS } from '@/features/board/sim/buildspecs';
import type { Game } from '@/worker/game/game';
import { setLayoutTier } from '../layout/layout';
import { cableFaults } from './cablecheck';
import { quietCanvas } from './testutil';

quietCanvas();

/** The small board's bottom headers are under its lowest card: their leads leave the header into the card's box, and nothing of a route can change that. */
const UNDER_CARD: Readonly<Record<string, readonly string[]>> = { Budget: ['sysfan', 'panel:F_PANEL', 'panel:USB_2'] };

interface Machine {
  name: string;
  game: () => Promise<Game>;
  known: readonly string[];
}

/** The machines: the ready-made ones, and one with all that fits. */
const MACHINES: Machine[] = [
  ...BUILD_PRESETS.map((p) => ({ name: p.name, game: async () => presetGame(p), known: UNDER_CARD[p.name] ?? [] })),
  { name: 'full', game: fullGame, known: [] },
];

afterAll(() => {
  setLayoutTier(0, 0);
});

describe.each(MACHINES)('the cables of the $name machine', ({ game, known }) => {
  it.each(['room', 'bench', 'a-mid', 'w-low', 'under', 'studio'] as const)(
    'go into nothing and are held, plugged in or loose, in the %s',
    async (place) => {
      const g = await game();
      expect(cableFaults(g.snapshot(), place, known)).toStrictEqual([]);
    },
    120_000,
  );
});
