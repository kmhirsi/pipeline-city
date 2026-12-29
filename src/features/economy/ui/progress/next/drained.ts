// A machine that the player emptied, and that still runs: it earns nothing until it takes clients again (docs/UI.md "The next step"). Pure.
import { heldBy, shareOf } from './advice';
import type * as advice from './advice';

/** A machine that still ends its jobs, or that is off, is as the player wants it. */
export const drained = (a: advice.Ask): advice.Advice[] =>
  a.machines
    .filter((m) => m.powered && m.drain?.left === 0)
    .map(({ id: machine, name }) => ({ machine, name, held: heldBy(a.s, machine) }))
    .map(({ machine, name, held }) => ({
      id: `drained:${machine}`,
      weight: 'slow',
      cost: shareOf(a),
      machine,
      head: held === 0 ? `${name} is empty and takes no clients` : `${name} has no jobs, but it holds client data`,
      why:
        held === 0
          ? 'You can switch it off with no lost job. It earns again when it takes clients.'
          : `Move the data of ${held} ${held === 1 ? 'contract' : 'contracts'} before you switch it off: see Jobs, Contracts.`,
      fix: {
        label: 'Take clients again',
        act: { send: [{ type: 'setDrain', machine, on: false }] },
        undo: [{ type: 'setDrain', machine, on: true }],
        done: `${name} takes clients again`,
      },
    }));
