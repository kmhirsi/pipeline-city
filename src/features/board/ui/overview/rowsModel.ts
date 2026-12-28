// The parts of the Machine window: what each does now (the numbers of the Performance overlay) and how hot it is (those of the Airflow overlay). Pure.
import type { HeatPart } from '../../sim/heat/types';
import type { PerfItem } from '../perf/perfItems';

export interface PartRow {
  id: string;
  /** What a press picks: the part, or null when there is nothing to pick. */
  pick: string | null;
  icon: PerfItem['icon'];
  name: string;
  num: string;
  unit: string;
  /** 0 to 1; null: it does nothing now. */
  bar: number | null;
  caption: string;
  slow: boolean;
  tempC: number | null;
  heat: HeatPart['tone'];
}

/** The hottest of these devices. */
function heatOf(devices: readonly string[], heat: readonly HeatPart[]): HeatPart | null {
  const own = heat.filter((h) => h.ids.some((id) => devices.includes(id)));
  return own.toSorted((a, b) => b.near - a.near)[0] ?? null;
}

export function rowsOf(items: readonly PerfItem[], heat: readonly HeatPart[]): PartRow[] {
  return items
    .filter((it) => !it.spare)
    .map((it) => {
      const h = heatOf(it.devices, heat);
      return {
        id: it.id,
        pick: it.devices[0] ?? null,
        icon: it.icon,
        name: it.name,
        num: it.num,
        unit: it.unit,
        bar: it.bar,
        caption: it.caption,
        slow: it.why !== null,
        tempC: h && Math.round(h.tempC),
        heat: h?.tone ?? 'ok',
      };
    });
}
