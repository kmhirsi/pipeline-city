import type { JSX } from 'preact';
import { HeldLayer } from '@/core/ui/kit/Held';
import { levelUp } from '@/core/ui/state';
import { RoomFullModal } from '@/features/site/ui/finale/RoomFull';
import { LevelUpCard } from './LevelUp';
import { MakerArrives } from '../shop/choice/MakerArrives';
// oxlint-disable-next-line import/no-unassigned-import -- the message of a second-hand part runs from the start of the game
import '../shop/choice/usedNews';

/** The level-up holds the clock over everything until the player goes on, whatever else is on the screen. */
function LevelUpModal(): JSX.Element | null {
  const up = levelUp.value;
  return up ? (
    <HeldLayer at="centre">
      <LevelUpCard key={up.level} up={up} />
    </HeldLayer>
  ) : (
    <MakerArrives />
  );
}

/** The news that hold the clock: a new level, a maker that comes with it, and the last goal of the game. */
export const HeldNews = (): JSX.Element => (
  <>
    <LevelUpModal />
    <RoomFullModal />
  </>
);
