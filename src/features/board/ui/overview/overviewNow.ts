// What the Overview tab shows of the machine in view: the first line, the other warnings, the processor's time and the parts.
import { nameInView } from '@/app/machinesView';
import { nextIn } from '@/features/jobs/ui/window/goTo';
import type { Snapshot } from '@/worker/game/game';
import type { Alert } from '../../sim/alerts/types';
import { gameAlerts } from '../alerts/gameAlerts';
import * as heatModel from '../heat/heatModel';
import * as perfModel from '../perf/perfModel';
import { heatSaid } from './leadHeat';
import * as leadModel from './leadModel';
import * as rowsModel from './rowsModel';

type PerfNow = Parameters<typeof perfModel.modelOf>[0];
type Item = perfModel.PerfModel['items'][number];

interface OverviewNow {
  lead: leadModel.Lead;
  /** The warnings that the first line does not speak of. */
  others: Alert[];
  /** The processor runs a program now. */
  busy: boolean;
  time: Item['time'];
  rows: rowsModel.PartRow[];
}

export function overviewNow(s: Snapshot, perf: PerfNow | null): OverviewNow {
  const alerts = gameAlerts(s).list,
    heat = heatModel.modelOf(s, null),
    model = perf && perfModel.modelOf(perf),
    items = model?.items ?? [],
    cpu = items.find((it) => it.kind === 'cpu'),
    lead = leadModel.leadOf({
      name: nameInView.value,
      powered: s.powered,
      starts: s.startsIn !== undefined,
      idle: s.phase === 'idle-os' || s.phase === 'waiting-for-key',
      alerts,
      heat: heatSaid(heat),
      slow: perf?.bottleneck ?? null,
      kindOf: (id) => items.find((it) => it.id === id)?.kind,
      next: nextIn(s),
    }),
    said = lead.act?.do === 'look' ? lead.act.alert : null;
  return {
    lead,
    others: alerts.filter((a) => a !== said),
    busy: cpu?.state === 'active',
    time: cpu?.time ?? [],
    rows: model && s.powered ? rowsModel.rowsOf(model.cards, heat.items) : [],
  };
}
