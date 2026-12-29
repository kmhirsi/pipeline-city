// How hot a machine gets at full load, for a page that compares two of them. The game's own model runs for it (some 20 ms): one machine at a time, after the page shows,
// and each machine once.
import { useEffect, useState } from 'preact/hooks';
import type * as trialTypes from '../../sim/heat/trial';
import { fullLoad } from '../../sim/heat/trial';

type Answer = trialTypes.Heat | null;

/** The machines that were worked out, the last ones. */
const KEPT = 60;
const known = new Map<string, Answer>();

/** Between two runs the page draws (ms). */
const REST_MS = 40;
let line: Promise<void> = Promise.resolve();

const rest = async (): Promise<void> => {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, REST_MS);
  });
};

function keep(key: string, heat: Answer): void {
  const [oldest] = known.keys();
  if (known.size >= KEPT && oldest !== undefined) {
    known.delete(oldest);
  }
  known.set(key, heat);
}

const keyOf = ({ board, cables }: trialTypes.Build, airC: number): string =>
  JSON.stringify([
    board.tier,
    board.caseTier,
    board.devices.map((d) => [d.slot, d.spec, d.clock, d.burnt]),
    Object.keys(cables).filter((c) => cables[c] === true),
    airC,
  ]);

/** Undefined: not known yet; null: the machine does not hold full load. */
export function useHeat(build: trialTypes.Build, air: number): Answer | undefined {
  const airC = Math.round(air),
    key = keyOf(build, airC),
    [, show] = useState(0);
  useEffect(() => {
    let wanted = true;
    const work = async (before: Promise<void>): Promise<void> => {
      await before;
      await rest();
      if (!wanted) {
        return;
      }
      if (!known.has(key)) {
        keep(key, fullLoad(build, airC));
      }
      show((n) => n + 1);
    };
    if (!known.has(key)) {
      line = work(line);
    }
    return () => {
      wanted = false;
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- the key has all that the answer depends on
  }, [key]);
  return known.get(key);
}
