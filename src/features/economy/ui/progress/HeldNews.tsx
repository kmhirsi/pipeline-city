import type { JSX } from 'preact';
import { HeldLayer } from '@/core/ui/kit/Held';
import { levelUp } from '@/core/ui/state';
import { RoomFullModal } from '@/features/site/ui/RoomFull';
import { LevelUpCard } from './LevelUp';
import { MakerArrives } from '../shop/choice/MakerArrives';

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
