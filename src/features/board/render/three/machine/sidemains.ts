// The mains cord of a PC that does not stand on the desk (`pcmains.ts`): it comes out of what holds it for good (`cordside.ts`), plugged in at the far end; what the
// player moves is its C13 plug, which goes into the supply's inlet in the case's rear wall. Loose, the plug lies beside the case.
import { Group } from 'three';
import { tag } from '@/core/render/three/pick';
import { CASE } from '../../layout/layout';
import { mainsPlug, PLUG_TAIL } from '../psu3d';
import { hangPts } from '../wires3d';
import { sideRise } from './cordside';
import { nth } from './keys';
import { addRig } from './rigs';
import type { MachineParts, Outside, Seat, V3 } from './types';

/** How the cord hangs from there to the inlet, high on the rear wall: one round arc, short of the aloe beside the bench's PC. */
const HANG = { natural: true, handle: 0.8, slack: 1.01, stiff: 1, n: 24 };

/** The PC's cord and its plug. `psu`, `visual`: the supply and its look; `inlet`: the face of its inlet. */
export function sideMains(
  m: MachineParts,
  o: Outside,
  { psu, visual, inlet }: { psu: string; visual: string; inlet: V3 },
): void {
  const { side, cord, room } = o;
  if (!side || !o.has('pcmains')) {
    return;
  }
  const mine = side.cords.pcmains,
    g = tag(new Group().add(sideRise(m, mine, { id: 'pcmains', look: cord })), 'cable.pcmains'),
    from = mine.end,
    seat: Seat = { at: inlet, axis: [-1, 0, 0] },
    { r: lead } = cord;
  addRig(
    m,
    {
      id: 'pcmains',
      name: 'the power inlet',
      target: psu,
      look: cord,
      env: room,
      fixed: [from],
      model: () => ({
        root: mainsPlug(m.plan, visual),
        strands: [{ at: [CASE.x - PLUG_TAIL, inlet[1], inlet[2]], dir: seat.axis }],
      }),
      fits: visual,
      seat,
      canSeat: true,
      engage: 380,
      seated: (ex) => [hangPts(from, nth(ex, 0), { ...HANG, lead, look: cord, env: room })],
      deck: o.deck,
      n: HANG.n,
      stiff: HANG.stiff,
      lead,
      power: { before: mine.way },
      tail: mine.tail,
    },
    { g, seated: o.on('pcmains') },
  );
  m.wires.add(g);
}
