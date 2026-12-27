// The programs of what a rack builds while it stands in the room (docs/render/rack.md "The cost"): the inside of a server before its lid comes off, a card or a
// stick with its dies before it takes the plain one's place. They link in the background (docs/render/load.md), so no picture waits for them.
import { ProgramGate } from '@/core/render/three/linkwait';
import type * as nearTypes from '../rack/near';
import { linkAhead } from './links';

type Draw = Parameters<typeof linkAhead>[0];

export class RackPrograms {
  private readonly gates = new Set<ProgramGate>();

  /** `cheap`: gives what is new the materials that the preset draws. */
  constructor(
    private readonly draw: Draw,
    private readonly cheap: () => void,
  ) {}

  readonly prepare: nearTypes.Prepare = (roots) => {
    const { draw, cheap, gates } = this,
      gate = new ProgramGate(
        () => {
          cheap();
          return [];
        },
        function* more(add): Generator<void> {
          add(yield* linkAhead(draw, roots));
        },
      );
    gates.add(gate);
    return () => !gates.has(gate);
  };

  /** One picture: the oldest first. */
  step(): void {
    const [gate] = this.gates;
    if (gate?.ready() === true) {
      this.gates.delete(gate);
    }
  }
}
