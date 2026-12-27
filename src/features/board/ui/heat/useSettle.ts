// Where the part settles once the advice is followed. The sim's own model runs for it (some milliseconds), so it runs once for each new advice, after the box shows.
import { useEffect, useState } from 'preact/hooks';
import { afterFix } from '../../sim/heat/settle';
import type { HeatAdvice, HeatPart } from '../../sim/heat/types';
import * as models from './heatModel';

const WAIT_MS = 60;

export function useSettle({ from }: models.HeatModel, part: HeatPart, advice: HeatAdvice | null): number | null {
  const [settles, setSettles] = useState<{ key: string; c: number | null } | null>(null),
    fix = advice?.fix ?? null,
    built = from.board.devices.map((d) => `${d.slot}=${d.spec}@${d.clock ?? ''}`).join(' '),
    key = fix ? [fix.do, fix.id, fix.slot, models.tagOf(part), Math.round(from.airC), built].join('|') : '';
  useEffect(() => {
    const t = setTimeout(() => {
      setSettles({ key, c: fix ? afterFix(from, part, fix) : null });
    }, WAIT_MS);
    return () => {
      clearTimeout(t);
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- the key has all that the answer depends on
  }, [key]);
  return settles?.key === key ? settles.c : null;
}
