import type { JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import { PartArt } from '../shop/PartArt';
import * as levelUi from './levelui';

/** One unlocked (or coming) item: its illustration, or its kind's icon when it has no art yet, and its name. */
export function UnlockChip({ u, small }: { u: levelUi.MilestoneUnlock; small?: boolean }): JSX.Element {
  const art = levelUi.hasArt(u.id, u.kind, u.planned);
  return (
    <span
      class={`ut ${small === true ? 'small' : ''} ${u.planned ? 'planned' : ''}`}
      title={u.planned ? `${u.name}: planned, not in the game yet` : u.name}
    >
      <span class="ut-art">
        {art ? (
          <PartArt id={u.id} size={small === true ? 30 : 48} />
        ) : (
          <Icon name={u.icon} size={small === true ? 14 : 22} />
        )}
      </span>
      <span class="ut-name">{u.name.split(' (')[0]}</span>
    </span>
  );
}
