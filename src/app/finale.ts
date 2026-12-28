// The ending of the game's first version, for the page and the 3D world: the last goal is reached. `show`: the camera pulls back over the room while the game runs, and the
// page's panels are away. `card`: the player's story is on the screen. Null: no ending runs. `features/site/ui/finale/finaleState.ts` starts and ends it; the world
// (`world/finaleview.ts`) says when the camera has arrived.
import { signal } from '@preact/signals';

export const finale = signal<'show' | 'card' | null>(null);
