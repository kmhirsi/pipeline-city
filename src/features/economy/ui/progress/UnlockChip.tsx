import type { JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import { PartArt } from '../shop/PartArt';
import { priceOf } from '../shop/shopdata';
import * as levelUi from './levelui';

const priceText = (price: number): string => (price > 0 ? `$${price.toLocaleString('en-US')}` : 'Free');

/**
 * One unlocked (or coming) item: its illustration, or its kind's icon when it has no art yet, and its name. `big` (the level-up card): a large
 * picture, and the price.
 */
export function UnlockChip({ u, big }: { u: levelUi.MilestoneUnlock; big?: boolean }): JSX.Element {
  const art = levelUi.hasArt(u.kind, u.planned),
    price = big === true ? priceOf(u.id) : null;
  return (
    <span
      class={`ut ${big === true ? 'big' : ''} ${u.planned ? 'planned' : ''}`}
      title={u.planned ? `${u.name}: planned, not in the game yet` : u.name}
    >
      <span class="ut-art">
        {art ? (
          <PartArt id={u.id} size={big === true ? 104 : 48} />
        ) : (
          <Icon name={u.icon} size={big === true ? 40 : 22} />
        )}
      </span>
      <span class="ut-name">{u.name.split(' (')[0]}</span>
      {price !== null && <span class="ut-price">{priceText(price)}</span>}
    </span>
  );
}
