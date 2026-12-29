// The advice whose fix is a part of the shop, or one of Parts. Pure.
import { shortName } from '../../shop/pickerText';
import type { Advice, Ask } from './advice';
import { fitFix } from './fitFix';
import type { Named } from './partNext';

type Problem = Pick<Advice, 'id' | 'weight' | 'cost' | 'head'> & { why?: string };

/** `why`: the cause, before what the part does. */
export const byPart = (a: Ask, x: Named, { why = '', ...at }: Problem): Advice => ({
  ...at,
  machine: x.kind === 'isp' || x.kind === 'router' ? null : a.view,
  why: `${why === '' ? '' : `${why} `}The ${shortName(x.part.name)} ${x.does}.`,
  fix: fitFix(a.s, x.part, a.view),
});
