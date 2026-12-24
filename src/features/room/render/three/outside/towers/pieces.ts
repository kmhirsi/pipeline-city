// Each top's builder by its name (`crown.ts` calls the one `../plancrown.ts` picked): the flat tops and their plant (`tops.ts`,
// `watertank.ts`), the stepped and notched (`steps.ts`), the slanted and the two fins (`slants.ts`), the open frame (`tiara.ts`), the
// masts and the lantern (`masts.ts`), a landmark's spire of glass (`glassSpire.ts`).
import type { Crown } from '../plancrown';
import type { Crowning, Tips } from './crowntypes';
import { spire } from './glassSpire';
import { lantern, mast, twin } from './masts';
import { fins, slant } from './slants';
import { notch, stepped } from './steps';
import { tiara } from './tiara';
import { bare, blocks, cap, flat, penthouse, screen } from './tops';
import { tank } from './watertank';

export const PIECES: Record<Crown, (c: Crowning) => Tips> = {
  none: bare,
  flat,
  penthouse,
  blocks,
  screen,
  cap,
  tank,
  stepped,
  slant,
  fins,
  notch,
  tiara,
  mast,
  twin,
  lantern,
  spire,
};
