// The marks on the servers of the racks that are not in view: what is wrong with each, in one mark at its place in the rack. (The one in view has its own marks, on
// its parts; a PC has its plate: `status/OtherPcs.tsx`.)
import type { MachineSummary, MachineWarning } from '@/worker/game/typesFleet';
import type { Alert } from '../../sim/alerts/types';

/** What stops a server, or killed a part of it. */
const BAD: ReadonlySet<MachineWarning['kind']> = new Set(['power', 'post', 'fault', 'burnt']);
const PRE = 'server-';

/** One sentence each, none twice. */
function wordsOf({ warnings, rack, powered }: MachineSummary): string[] {
  const { length: loose } = rack?.loose?.filter((x) => x !== 'lan') ?? [],
    cords = loose === 0 ? [] : [loose === 1 ? 'a power cord is out' : 'no power cord is in'],
    // (one that the player still builds gets its network cable last)
    net = powered && rack?.loose?.includes('lan') === true ? ['the network cable is out'] : [];
  return [...new Set([...warnings.map((w) => w.text), ...cords, ...net])].map(
    (t) => `${t.slice(0, 1).toUpperCase()}${t.slice(1)}.`,
  );
}

export const rackAlerts = (machines: readonly MachineSummary[], inView: number): Alert[] =>
  machines.flatMap((m) => {
    const words = m.id === inView || !m.rack ? [] : wordsOf(m);
    return m.rack && words.length > 0
      ? [
          {
            id: `${PRE}${m.id}`,
            level: m.warnings.some((w) => BAD.has(w.kind)) ? 'bad' : 'warn',
            title: m.name,
            text: words.join(' '),
            fix: 'Click to go to it.',
            part: null,
            at: `rack.${m.rack.id}.u${m.rack.unit}`,
            unfinished: false,
            wants: null,
          } as const,
        ]
      : [];
  });

/** The server that such a mark is about. */
export const serverOf = ({ id }: Alert): number => Number(id.slice(PRE.length));
