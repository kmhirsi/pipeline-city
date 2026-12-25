// The Performance overlay in the game.
import type { JSX } from 'preact';
import { performanceLens } from '@/app/hover';
import { dragging } from '@/app/interaction';
import { covered } from '../status/statusView';
import { GAME_SCENE } from './gameScene';
import type { PerfFeed } from './perfFeed';
import { PerfHud } from './PerfHud';

/** (while the player carries a part or a plug the pills go: they would hide the socket) */
export const GamePerf = ({ feed }: { feed: PerfFeed }): JSX.Element => (
  <PerfHud scene={GAME_SCENE} feed={feed} on={performanceLens.value && !covered()} away={dragging.value !== null} />
);
