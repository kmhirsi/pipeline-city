// Who makes a part, and what that maker stands for, in the words of the shop (docs/BRAND_CHOICE.md).
import * as brands from '@/core/render/brands';
import { getSpec, rivalOf } from '@/features/board/sim/specs';

type Words = Partial<Record<brands.BrandId, string>>;

const LINE: Words = {
  axiom: 'The standard line. One for each kind of work.',
  ocula: 'The standard cards. More lanes at each step.',
  kura: 'The standard drives. The most speed and space.',
  fujin: 'The standard line. The most cooling, with a pump to watch.',
  suzume: 'Small and many. Few watts, but each job takes longer.',
  kame: 'Made to last. Simple, and no more than you need.',
  hanabi: 'The fastest at one job. Hot and hungry.',
  tsugi: 'Second-hand, tested. Cheap now, but it wears out.',
  kitsune: 'The standard boards. Each one feeds a stronger processor.',
  hiroba: 'Room to grow. Two graphics cards share the jobs, and so do two AI cards.',
};

const TAKE: Words = {
  axiom: 'you want one part that does each kind of work well.',
  ocula: 'you want the most lanes, and you have the power for them.',
  kura: 'you want the quickest drive, or the lowest price.',
  fujin: 'your processor is hot, and the case has a place for the radiator.',
  suzume: 'jobs wait in line, or your power, regulator or cooling is near its limit.',
  kame: 'you do not want to think about it again.',
  hanabi: 'jobs come back late, and you have power and cooling to spare.',
  tsugi: 'you need it today, and you will have a better one soon.',
  kitsune: 'you want the strongest processor, or more memory and drives.',
  hiroba: 'you sell graphics or AI jobs. On other boards only the first card works.',
};

export const makerLine = (id: brands.BrandId): string => LINE[id] ?? '';
export const takeLine = (id: brands.BrandId): string => TAKE[id] ?? '';

const hasMaker = (kind: string): kind is keyof typeof brands.MAKER => Object.hasOwn(brands.MAKER, kind);

/** Kinds that are no device: their ids say what they are. */
const SHELLS: readonly [RegExp, brands.BrandId][] = [
  [/^board\d+$/u, brands.MAKER.board],
  [/^case\d+$/u, brands.MAKER.case],
  [/^router\d+$/u, brands.MAKER.router],
];

/** The maker of a part, or null for what has none (software, a plan, a whole machine). */
export function makerOf(specId: string): brands.BrandId | null {
  const spec = getSpec(specId);
  if (spec === undefined) {
    return rivalOf(specId) ?? SHELLS.find(([id]) => id.test(specId))?.[1] ?? null;
  }
  return spec.maker ?? (hasMaker(spec.kind) ? brands.MAKER[spec.kind] : null);
}
