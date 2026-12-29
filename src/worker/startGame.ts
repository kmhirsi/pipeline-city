// The game that an `init` message asks for: a save, or a new one. Pure, for `host.ts`.

import { CAMPAIGN_POWER_RATE, CAMPAIGN_START_MONEY } from '../features/economy/sim/economy';
import { Game } from './game/game';
import type { ToSim } from './protocol';

export function startGame(msg: Extract<ToSim, { type: 'init' }>): Game {
  if (msg.save) {
    return Game.fromSave(msg.save, { powerRatePerWh: CAMPAIGN_POWER_RATE });
  }
  return new Game({
    seed: msg.seed ?? 1,
    sandbox: Boolean(msg.sandbox),
    preassembled: Boolean(msg.preassembled),
    maxed: Boolean(msg.maxed),
    ...(msg.sandbox === true
      ? {}
      : { economy: { startMoney: CAMPAIGN_START_MONEY, powerRatePerWh: CAMPAIGN_POWER_RATE } }),
  });
}
