// The programs of what a rack builds while it stands in the room (docs/render/rack.md "The cost"): the inside of a server before its lid comes off, a card or a
// stick with its dies before it takes the plain one's place. They link in the background (docs/render/load.md), so no picture waits for them.
import { booted } from '@/app/boot';
import { ProgramGate } from '@/core/render/three/linkwait';
import type * as nearTypes from '../rack/near';
import { linkAhead } from './links';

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
      );
    gates.add(gate);
    return () => !gates.has(gate);
  };

  /** Has all that was built its programs? */
  get idle(): boolean {
    return this.gates.size === 0;
  }

  /** One picture: the oldest first, or all of them behind the loading picture. */
  step(): void {
    const [first] = this.gates;
    for (const gate of booted.peek() && first ? [first] : [...this.gates]) {
      if (gate.ready()) {
        this.gates.delete(gate);
      }
    }
  }
}
