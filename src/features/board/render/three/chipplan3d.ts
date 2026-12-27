/* oxlint-disable import/max-dependencies -- it plans every kind of chip's view, one type each */
// The chips' views planned from a snapshot's parts (chips3d.ts): the processors' floorplans and the cards. A view whose parts are the ones it was last
// planned from stands: a patched machine (`Chips3D.patchScene`) plans only the views whose parts changed.
import type { Snapshot } from '@/worker/protocol';
import type { Theme } from '@/core/render/theme';
import { planOf } from '@/features/cpu/render/die/dieart';
import type { DieView } from '@/features/cpu/render/die/diemulti';
import type { GpuView } from '@/features/gpu/render/gpuview';
import type { NpuCardView } from '@/features/npu/render/npuview';
import type { TpmView } from '@/features/tpm/render/tpmview';
import type { HelperView } from '@/features/helper/render/helperview';
import type { NicView } from '@/features/network/render/nic/nicview';
import type { PartSources } from './chipparts3d';
import { chipScene } from './chipscene3d';
import type * as chipsceneTypes from './chipscene3d';

/** What each view was last planned from: none after a new scene, so every view is planned. */
export type Planned = Partial<Record<'cpu' | 'gpus' | 'npus' | 'mods' | 'helpers' | 'nics', string>>;

/** The views a plan sets, the theme their art is drawn in, and what the faces' parts to point at come from. */
export interface PlanTo {
  theme: Theme;
  src: PartSources;
  /** By the place of the processor's socket. */
  dies: readonly Pick<DieView, 'setPlan' | 'clear' | 'socket'>[];
  gpu: Pick<GpuView, 'setScene'>;
  npu: Pick<NpuCardView, 'setScene'>;
  tpm: Pick<TpmView, 'setScene'>;
  helper: Pick<HelperView, 'setScene'>;
  nic: Pick<NicView, 'setScene'>;
}

/** Each die gets the floorplan of the processor in its socket, and that one's number among the ones that run. */
function planDies(cpus: readonly chipsceneTypes.CpuAt[], { theme, dies }: PlanTo): void {
  for (const [at, die] of dies.entries()) {
    const socket = cpus.findIndex((c) => c.at === at),
      cpu = cpus[socket];
    if (cpu) {
      die.socket = socket;
      die.setPlan(theme, planOf(cpu.spec));
    } else {
      die.clear();
    }
  }
}

/** Plans the views whose parts differ from `was`, and gives what each view is planned from now. */
export function planViews(s: Snapshot | null, was: Planned, to: PlanTo): Planned {
  const { cpus, gpus, npus, mods, helpers, nics } = chipScene(s),
    { theme, src } = to;
  const now = {
    cpu: JSON.stringify(cpus.map(({ at, spec }) => [at, spec.id])),
    gpus: JSON.stringify(gpus),
    npus: JSON.stringify(npus),
    mods: JSON.stringify(mods),
    helpers: JSON.stringify(helpers),
    nics: JSON.stringify(nics),
  };
  if (was.cpu !== now.cpu) {
    planDies(cpus, to);
  }
  src.cpus = new Map(cpus.map(({ at, spec }) => [at, spec]));
  src.cards = new Map([...gpus, ...npus].map((c) => [c.slot, { visual: c.visual, origin: c.origin }]));
  if (was.gpus !== now.gpus) {
    to.gpu.setScene(theme, gpus);
  }
  if (was.npus !== now.npus) {
    to.npu.setScene(theme, npus);
  }
  src.tpms = new Map(mods.map((m) => [m.slot, { visual: m.visual, hdr: m.hdr }]));
  if (was.mods !== now.mods) {
    to.tpm.setScene(theme, mods);
  }
  src.helpers = new Map(helpers.map((m) => [m.slot, { visual: m.visual, rect: m.rect }]));
  if (was.helpers !== now.helpers) {
    to.helper.setScene(theme, helpers);
  }
  src.nics = new Map(nics.map((n) => [n.slot, { visual: n.visual, index: n.index }]));
  if (was.nics !== now.nics) {
    to.nic.setScene(theme, nics);
  }
  return now;
}
