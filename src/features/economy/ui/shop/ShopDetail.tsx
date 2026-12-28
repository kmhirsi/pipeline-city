// The right column of the shop: what the part in view is, how to buy and fit it, its 3D view and its numbers.
import type { JSX } from 'preact';
import type { Snapshot } from '@/worker/game/game';
import { comparing } from './choice/state';
import { BuyBox } from './own/BuyBox';
import { PcOffer } from './PcOffer';
import { RackOfferCard } from './RackOffer';
import { RoomOffer } from './RoomOffer';
import { hasModel } from './shopdata';
import type * as shopData from './shopdata';
import { Showcase } from './Showcase';
import { StatCard } from './StatCard';

/** What is sold whole has a card of its own: what you get, and no numbers to compare. */
function WholeCard({ kind, id }: { kind: 'pc' | 'rack' | 'room'; id: string }): JSX.Element {
  if (kind === 'pc') {
    return <PcOffer />;
  }
  return kind === 'rack' ? <RackOfferCard id={id} /> : <RoomOffer id={id} />;
}

export function ShopDetail(props: {
  s: Snapshot;
  shown: string | null;
  shownKind: shopData.ShopKind | null;
  view3d: boolean;
  setView3d: (v: boolean) => void;
}): JSX.Element | null {
  const { s, shown, shownKind: kind, view3d, setView3d } = props;
  if (comparing.value) {
    return null;
  }
  if (shown === null || shown === '') {
    return <aside class="shop-detail" />;
  }
  const close = (): void => {
      setView3d(false);
    },
    open = (): void => {
      setView3d(true);
    },
    turntable = view3d && hasModel(kind) ? <Showcase specId={shown} onClose={close} /> : null;
  return (
    <aside class="shop-detail">
      {kind === 'pc' || kind === 'rack' || kind === 'room' ? (
        <>
          <WholeCard kind={kind} id={shown} />
          {turntable}
        </>
      ) : (
        <StatCard s={s} specId={shown} onPreview={view3d ? undefined : open}>
          <BuyBox s={s} specId={shown} />
          {turntable}
        </StatCard>
      )}
    </aside>
  );
}
