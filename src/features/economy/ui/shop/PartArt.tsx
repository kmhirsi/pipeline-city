import type { JSX } from 'preact';
import * as boardSim from '@/features/board/sim/specs';
import { rem } from '@/core/ui/kit/units';
import { thumbOf, thumbsVersion } from '@/features/board/render/thumbs';
import { SECOND_PC } from '../../sim/machineOffers';
import { bodyOf } from './art/bodyOf';
import { mockStill } from './brandmock/makers';

// Inline SVG illustrations of each part, drawn from its spec: a CPU die with its pipeline per tier, RAM sticks (count
// and size) with a latency gauge, a cooler with fins/fan/tubes, a PSU wattage dial, a board with its slot counts.
// The drawings are in `art/`. Colours come from the theme classes in ui.css (`.art .ink` etc.), so light and dark both work.

const VB = { w: 120, h: 84 };

/** Illustration for a spec id or a board tier id (`board1`). Unknown ids draw nothing. */
export function PartArt({
  id,
  size = 64,
  label,
  fill,
}: {
  id: string;
  size?: number;
  label?: string;
  fill?: boolean;
}): JSX.Element | null {
  // the real thing first: the picture the board's own art renders (reading the version re-renders this when it arrives)
  void thumbsVersion.value;
  // (a whole PC shows the case it comes in)
  const url =
    (boardSim.BRAND_MOCK ? mockStill(id) : null) ??
    thumbOf(id === SECOND_PC.id ? `case${boardSim.caseFor(SECOND_PC.board)}` : id);
  // (`fill`: as wide as its box, whatever that is; else `size` design units)
  const width = fill === true ? '100%' : rem(size);
  const style = { width, aspectRatio: `${VB.w} / ${VB.h}` };
  if (url !== null && url !== '') {
    return <img class="art art-img" src={url} alt={label ?? id} draggable={false} decoding="async" style={style} />;
  }
  const body = bodyOf(id);
  if (body === null) {
    return null;
  }
  return (
    <svg class="art" style={style} viewBox={`0 0 ${VB.w} ${VB.h}`} role="img" aria-label={label ?? id}>
      {body}
    </svg>
  );
}
