// MOCK (docs/BRAND_CHOICE.md): who makes a part, what that maker stands for, and what the shop can say of a part for the player's jobs and machine.
import { BRAND_PARTS } from '@/features/board/sim/brandSpecs';
import * as boardSim from '@/features/board/sim/specs';
import { vrmRatioOf } from '@/features/board/sim/compat';
import * as cpu from '@/features/cpu/sim/cpuprofile';
import * as brands from '@/core/render/brands';
import type { Snapshot } from '@/worker/game/game';
import { JOB_CLASSES } from '../../../sim/levelsClasses';
import type * as classTypes from '../../../sim/levelsClasses';
import { levelDef } from '../../../sim/levels';

const LINE: Partial<Record<brands.BrandId, string>> = {
  axiom: 'The standard line. One for each kind of work.',
  ocula: 'The standard cards. More lanes at each step.',
  fujin: 'The standard line. The most cooling, with a pump to watch.',
  suzume: 'Small and many. Few watts, a longer job.',
  kame: 'Made to last. Simple, and no more than you need.',
  hanabi: 'The fastest at one job. Hot, hungry and dear.',
};

const TAKE: Partial<Record<brands.BrandId, string>> = {
  axiom: 'you want one part that does each kind of work well.',
  ocula: 'you want the most lanes, and you have a slot for them.',
  suzume: 'jobs wait in line, or your power, regulator or cooling is near its limit.',
  kame: 'you do not want to change it again.',
  hanabi: 'jobs come back late, and you have power and cooling to spare.',
};

export const makerLine = (id: brands.BrandId): string => LINE[id] ?? '';
export const takeLine = (id: brands.BrandId): string => TAKE[id] ?? '';

const hasMaker = (kind: string): kind is keyof typeof brands.MAKER => Object.hasOwn(brands.MAKER, kind);

/** The maker of a part, or null for a kind with none (software, a plan). */
export function makerOf(specId: string): brands.BrandId | null {
  const kind = boardSim.getSpec(specId)?.kind ?? '';
  return BRAND_PARTS.find((p) => p.spec.id === specId)?.maker ?? (hasMaker(kind) ? brands.MAKER[kind] : null);
}

/** The picture of a made-up part (the shop's stills hold the game's own parts only). */
export const mockStill = (specId: string): string | null =>
  BRAND_PARTS.some((p) => p.spec.id === specId) ? `/tools/brands/mock/${specId}.webp` : null;

/** Which of a processor's three speeds a class of job leans on. */
const LEANS: Partial<Record<classTypes.JobClassId, keyof cpu.CpuProfile>> = {
  scan: 'memory',
  db: 'memory',
  web: 'branchy',
  secure: 'branchy',
};
const leanOf = (id: classTypes.JobClassId): keyof cpu.CpuProfile => LEANS[id] ?? 'compute';

const coresIn = (spec: boardSim.DeviceSpec): number => (spec.kind === 'cpu' ? (spec.cores ?? 1) : 1);

interface Share {
  id: classTypes.JobClassId;
  pct: number;
}

/** The player's jobs by class, the largest first. */
export function jobShares(s: Snapshot): Share[] {
  const { mix } = levelDef(s.level.level);
  return JOB_CLASSES.map(({ id }) => ({ id, pct: mix[id] ?? 0 }))
    .filter((x) => x.pct > 0)
    .toSorted((a, b) => b.pct - a.pct);
}

/** How fast one job of a class runs on a processor, and how much it does with every core at work. */
export function speedOn(specId: string, id: classTypes.JobClassId): { one: number; all: number } {
  const spec = boardSim.getSpec(specId),
    p = cpu.cpuProfile(specId);
  const one = p === null ? 0 : p[leanOf(id)];
  return { one, all: spec === undefined ? one : one * coresIn(spec) };
}

/** The work of a card with every lane busy, for each tick. */
const laneWork = (spec: boardSim.DeviceSpec): number =>
  spec.kind === 'gpu' ? (spec.gpu?.lanes ?? 0) * (spec.clock?.base ?? 0) : 0;

/** A part's two scores for the player's mix of jobs: one job, and all that it does at once. */
export function scoreFor(s: Snapshot, specId: string): { one: number; all: number } {
  const spec = boardSim.getSpec(specId);
  if (spec === undefined) {
    return { one: 0, all: 0 };
  }
  if (spec.kind === 'gpu') {
    return { one: spec.clock?.base ?? 0, all: laneWork(spec) };
  }
  let one = 0,
    all = 0;
  for (const { id, pct } of jobShares(s)) {
    const v = speedOn(specId, id);
    one += (v.one * pct) / 100;
    all += (v.all * pct) / 100;
  }
  return { one, all };
}

/** The few words over a tile, in place of its tier. */
export function factOf(specId: string): string {
  const spec = boardSim.getSpec(specId);
  if (spec?.kind === 'cpu') {
    const n = coresIn(spec);
    return `${n} ${n === 1 ? 'core' : 'cores'} · ${spec.loadW} W`;
  }
  if (spec?.kind === 'cooler') {
    return spec.loop === undefined ? `${spec.coolingPerC} W for each °C` : 'Pump, needs a radiator';
  }
  return spec?.kind === 'gpu' ? `${spec.gpu?.lanes ?? 0} lanes · ${spec.loadW} W` : '';
}

/** Does the part run jobs, so that the list can say which one is the quickest? */
export function doesJobs(specId: string): boolean {
  const kind = boardSim.getSpec(specId)?.kind;
  return kind === 'cpu' || kind === 'gpu';
}

/** Is every number of `specId` no better than those of the fitted part (its power aside)? Then it stands with the older parts. */
export function outgrown(specId: string, fitted: string | null): boolean {
  const a = boardSim.getSpec(specId),
    b = fitted === null ? undefined : boardSim.getSpec(fitted),
    pa = cpu.cpuProfile(specId),
    pb = fitted === null ? null : cpu.cpuProfile(fitted);
  if (a === undefined || b === undefined || a.id === b.id || pa === null || pb === null) {
    return false;
  }
  return (
    coresIn(a) <= coresIn(b) &&
    pa.compute <= pb.compute + 0.01 &&
    pa.memory <= pb.memory + 0.01 &&
    pa.branchy <= pb.branchy + 0.01
  );
}

export interface FitLine {
  ok: boolean;
  label: string;
  text: string;
}

/** What the player's machine says to a part: its regulator, its supply, its power leads. */
export function fitLines(s: Snapshot, specId: string): FitLine[] {
  const spec = boardSim.getSpec(specId);
  if (spec === undefined) {
    return [];
  }
  const fitted = s.devices.flatMap((d) => boardSim.getSpec(d.spec) ?? []),
    psu = fitted.find((d) => d.kind === 'psu'),
    others = fitted.filter((d) => d.kind !== spec.kind).reduce((sum, d) => sum + d.loadW, 0),
    out: FitLine[] = [];
  if (spec.kind === 'cpu') {
    const load = Math.round(vrmRatioOf(s.boardTier, spec) * 100);
    out.push({ ok: load <= 100, label: 'Board regulator', text: `${load}% loaded` });
  }
  if (psu !== undefined) {
    const need = Math.round(others + spec.loadW);
    out.push({ ok: need <= psu.watts, label: 'Power supply', text: `${need} of ${psu.watts} W` });
    if (spec.kind === 'gpu') {
      const leads = boardSim.cardLeads(spec);
      const have = `${leads} of ${psu.pcieLeads}`;
      out.push({ ok: leads <= psu.pcieLeads, label: 'Power leads', text: leads === 0 ? 'needs none' : have });
    }
  }
  return out;
}

export const wattsOf = (specId: string): number => boardSim.getSpec(specId)?.loadW ?? 1;

export function coresOf(specId: string): number {
  const spec = boardSim.getSpec(specId);
  return spec === undefined ? 1 : coresIn(spec);
}
