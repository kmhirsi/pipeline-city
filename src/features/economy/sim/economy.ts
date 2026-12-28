// Economy: placeholder balance config plus pure helpers (demand, reputation, payout, purchase catalog).
// No DOM. Every number that affects balance is in ECONOMY; see docs/GAME.md for how pacing was set.

export type { EconomyConfig } from './economyConfig';
export { cents, usd } from '@/core/sim/usd';
export { ECONOMY, SANDBOX_MONEY, CAMPAIGN_START_MONEY, CAMPAIGN_POWER_RATE, meterKwh } from './economyConfig';
export {
  caseTierOf,
  boardTierOf,
  offerPrice,
  SELL_RATE,
  SPARE_FLOOR,
  sellValue,
  spareValue,
  caseTooSmall,
  catalog,
} from './economyCatalog';
export {
  holdPay,
  readFee,
  lossPenalty,
  postTicks,
  reputation,
  payMulFor,
  lateCfg,
  lateShare,
  payout,
  slaFactor,
  pickTemplate,
} from './economyPay';
