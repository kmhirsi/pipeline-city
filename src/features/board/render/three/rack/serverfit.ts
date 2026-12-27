// What a server is built with besides its chassis (docs/render/rack.md "Inside a server").
import type { CpuSpec } from '@/features/board/sim/specs';
import type * as closeupTypes from '../showcase/closeup';
import type * as cardspotTypes from './cardspot';
import type * as nearTypes from './near';
import type * as tiersTypes from './tiers';

/** Its cards by the riser's slot, its processors, the tiers of the rest, and what bakes its dies. */
export interface ServerFit {
  /** Where its ears stand in the rack's frame (mm). */
  rail?: number;
  cards?: readonly (cardspotTypes.ServerCard | null)[];
  /** The processors by socket, null for an empty one (`Server.wear` changes them). */
  cpus?: readonly (CpuSpec | null)[];
  /** Which tier of each other part is in each place (`tiers.ts`). */
  parts?: tiersTypes.ServerParts | undefined;
  /** The art of the dies: with it the cards, the sticks and the drives show their insides from near, as in the PC. */
  near?: closeupTypes.NearHost;
  /** Links the programs of what is built, before it draws (`near.ts`). */
  prepare?: nearTypes.Prepare;
}
