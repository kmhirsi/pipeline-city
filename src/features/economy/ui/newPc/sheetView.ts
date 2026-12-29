// What the sheet of a new PC shows: the parts that the player chose, what they cost, and whether they work together.
import { computed, signal } from '@preact/signals';
import type { BuildLayout } from '@/features/board/sim/buildspecs';
import { planCopy } from '../../sim/copyPlan';
import { LOW_PC } from '../../sim/machineOffers';
import { fitPc, heatOf, troubleOf } from '../../sim/newPc/pcFit';
import { suggestedPc } from '../../sim/newPc/pcRecipes';
import { optionsOf, rowsOf } from './pcRows';
import type * as model from './pcRows';
import { stock } from './stock';

/** Where the parts on the sheet come from: a build of the shop, or a PC of the player's by its number. */
export type Preset = 'best' | 'low' | 'empty' | number;

const EMPTY_PC: BuildLayout = { caseTier: 1, boardTier: 1, parts: [], os: 0 };

export const layout = signal<BuildLayout>(LOW_PC);
/** Null: the player changed a part. */
export const preset = signal<Preset | null>('best');
/** The player builds it himself. */
export const wantsHand = signal(false);
/** The row that shows what else can stand there. */
export const openRow = signal<model.RowId | null>(null);

export const plan = computed(() => stock.value && planCopy({ ...stock.value, layout: layout.value }));
export const rows = computed<model.PcRow[]>(() => (stock.value ? rowsOf(layout.value, stock.value) : []));
export const options = computed<model.PcOption[]>(() =>
  stock.value && openRow.value !== null ? optionsOf(layout.value, openRow.value, stock.value) : [],
);

/** What is wrong with it, and what gets too hot at full work. */
export const health = computed(() => {
  const fitted = fitPc(layout.value);
  if (!fitted.ok) {
    return { faults: [fitted.reason], stops: [fitted.reason], heat: [] };
  }
  const all = troubleOf(fitted.board, fitted.layout.os),
    stops = all.filter((t) => t.stops).map((t) => t.text);
  return {
    faults: all.filter((t) => !t.stops).map((t) => t.text),
    stops,
    heat: stops.length > 0 ? [] : heatOf(fitted.board),
  };
});

/** A PC that cannot start comes in parts: the player finishes it. */
export const mustBuild = computed(() => health.value.stops.length > 0);
export const byHand = computed(() => wantsHand.value || mustBuild.value);

const best = computed(() => (stock.value ? suggestedPc(stock.value) : LOW_PC));

/** The builds of the shop, and the price of each one. */
export const shopBuilds = computed(() => ({ best: best.value, low: LOW_PC, empty: EMPTY_PC }));
const priceOf = (build: BuildLayout): number => (stock.value ? planCopy({ ...stock.value, layout: build }).total : 0);
export const presetPrices = computed(() => ({
  best: priceOf(best.value),
  low: priceOf(LOW_PC),
  empty: priceOf(EMPTY_PC),
}));
