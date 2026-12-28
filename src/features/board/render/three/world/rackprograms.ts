// The programs of what a rack builds while it stands in the room (docs/render/rack.md "The cost"): the inside of a server before its lid comes off, a card or a
// stick with its dies before it takes the plain one's place. They link in the background (docs/render/load.md), so no picture waits for them.
import { ProgramGate } from '@/core/render/three/linkwait';
import { spareTime } from '@/core/render/three/spare';
import type * as nearTypes from '../rack/near';
import { linkAhead } from './links';

/** What a picture may take to start them (ms). */
const LINK_MS = 4;

type Draw = Parameters<typeof linkAhead>[0];

export class RackPrograms {
  private readonly gates = new Set<ProgramGate>();

  constructor(private readonly draw: Draw) {}

  readonly prepare: nearTypes.Prepare = (roots) => {
    const { draw, gates } = this,
      gate = new ProgramGate(
        () => [],
        function* more(add): Generator<void> {
          add(yield* linkAhead(draw, roots));
        },
        LINK_MS,
      );
    gates.add(gate);
    return () => !gates.has(gate);
  };

  /** One picture: the oldest first. */
  step(): void {
    const [first] = this.gates;
    if (first && spareTime() && first.ready()) {
      this.gates.delete(first);
    }
  }
}
