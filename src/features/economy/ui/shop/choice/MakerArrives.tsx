/* oxlint-disable import/max-dependencies -- one card: the mark, the words, the picture and the layer that holds the clock */
// The card of a maker that comes to the shop: what it stands for, its first part, and when to take one of its parts. It holds the clock, as the level-up before it.
import type { JSX } from 'preact';
import { useRef } from 'preact/hooks';
import * as brands from '@/core/render/brands';
import { HeldLayer, HeldTag } from '@/core/ui/kit/Held';
import { useHeldFocus } from '@/core/ui/kit/heldFocus';
import { openShopAt } from '@/core/ui/state';
import { itemInfo } from '../../../sim/levelsTable';
import { PartArt } from '../PartArt';
import { MakerMark } from './MakerMark';
import { makerLine, takeLine } from './makers';
import { arriving, nextNewcomer } from './newcomers';
import type * as newcomersTypes from './newcomers';

function MakerCard({ maker, part }: newcomersTypes.Newcomer): JSX.Element {
  const box = useRef<HTMLDivElement>(null),
    { word } = brands.BRANDS[maker],
    info = itemInfo(part);
  useHeldFocus(box, nextNewcomer);
  return (
    <div
      ref={box}
      class="held-card lvl-card ch-new k-plate lit"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a dialog element brings its own box styles and stays shut without showModal
      role="dialog"
      aria-modal="true"
      aria-label={`New maker: ${word}`}
    >
      <HeldTag until="you press Continue" />
      <div class="lvl-eyebrow">New maker in the shop</div>
      <MakerMark id={maker} h={52} word />
      <p class="line">{makerLine(maker)}</p>
      <PartArt id={part} size={220} />
      <p>
        Its first part: <b>{info.kind === 'board' ? `${info.name} board` : info.name}</b>
      </p>
      <p>Take one of its parts when {takeLine(maker)} The standard parts stay on sale.</p>
      <div class="lvl-actions">
        <button
          type="button"
          class="k-btn"
          onClick={() => {
            nextNewcomer();
            openShopAt(part);
          }}
        >
          See it in the shop
        </button>
        <button type="button" class="k-btn primary" onClick={nextNewcomer}>
          Continue
        </button>
      </div>
    </div>
  );
}

export function MakerArrives(): JSX.Element | null {
  const [first] = arriving.value;
  return first === undefined ? null : (
    <HeldLayer at="centre">
      <MakerCard key={first.maker} maker={first.maker} part={first.part} />
    </HeldLayer>
  );
}
