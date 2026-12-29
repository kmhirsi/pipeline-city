// A solved air on its way from the worker to the page (`flow.worker.ts`, `flows.ts`). A message keeps the data of an object and drops its class: the page
// gives the classes back. Pure TS.
import { AirSim } from './build';
import { AirGrid } from './grid';
import { AirField } from './solve';

/** The big arrays of a solved air: they go by transfer. */
export function packed({ grid, field, exits }: AirSim): ArrayBufferLike[] {
  return [
    ...[...grid.open, ...grid.face, grid.ground, grid.boxStart, grid.boxList, exits].map((a) => a.buffer),
    ...field.buffers(),
  ];
}

/** The air of a message, with its classes. */
export function unpacked(sent: AirSim): AirSim {
  Object.setPrototypeOf(sent.grid, AirGrid.prototype);
  Object.setPrototypeOf(sent.field, AirField.prototype);
  Object.setPrototypeOf(sent, AirSim.prototype);
  return sent;
}
