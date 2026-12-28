// The server racks and what stands in them, in plain words: their tooltips in the room (`rack.half`, `rack.full.u12`: docs/render/interact.md "The racks").
import type { MachineSummary } from '../../worker/game/typesFleet';
import type { SnapSite } from '../../worker/game/typesSite';
import { rackName } from '../../worker/game/site/racks';
import { inView } from '../../app/machinesView';
import { machineWord } from './logicMachine';

type SnapRack = SnapSite['racks'][number];
type SnapGear = SnapRack['gear'][number];

/** What each kind of gear is for. */
const GEAR: Readonly<Record<SnapGear['kind'], { title: string; plain: string }>> = {
  server: { title: 'Server', plain: 'A machine of the rack: click to go to it' },
  patch: { title: 'Patch panel', plain: 'The cables from the room end here, each at its own port' },
  switch: { title: 'Switch', plain: 'It joins the servers to the network' },
  battery: { title: 'Battery supply', plain: 'It keeps the rack on when the power fails' },
  blank: { title: 'Blanking panel', plain: 'It closes an empty unit, so that the cold air goes through the servers' },
};
/** What a click opens on the server in view (`server.lid`; docs/render/rack.md "The hands"). */
const OPENS: Readonly<Partial<Record<string, { title: string; plain: string }>>> = {
  power: { title: 'Power button', plain: 'Click to start the server, or to switch it off' },
  light: {
    title: 'Find light',
    plain: 'Click to switch it on or off: it shows which server you mean, at the front and the rear',
  },
  slide: { title: 'Handles', plain: 'Click to pull the server out on its rails, or to shut it and push it back (O)' },
  lid: { title: 'Lid', plain: 'Click to slide the server out and take the lid off (O). The server can stay on' },
  guide: { title: 'Air guide', plain: 'Click to lift it off the processors and the memory' },
  riser: { title: 'Riser', plain: 'Click to lift it up with its cards, or to put it back' },
  arm: { title: 'Cable arm', plain: 'Click to swing it aside: the supplies come out past it' },
};
/** The name of a rack as a title: "Half rack", "3rd rack". */
export function rackTitle(id: SnapRack['id']): string {
  const name = rackName(id);
  return name.charAt(0).toUpperCase() + name.slice(1);
}

const ID = /^rack\.(?<rack>half|full|rack\d+)(?:\.u(?<unit>\d+))?$/u;

/** The tooltip of a rack or of a device in it; null: no such thing in the game. */
export function describeRack(
  id: string,
  site: SnapSite | undefined,
  machines: readonly MachineSummary[],
): { title: string; plain: string } | null {
  const opens = id.startsWith('server.') ? OPENS[id.slice('server.'.length)] : undefined;
  if (opens) {
    return opens;
  }
  const { rack: which, unit } = ID.exec(id)?.groups ?? {},
    rack = site?.racks.find((r) => r.id === which);
  if (!rack) {
    return null;
  }
  if (unit === undefined) {
    const free = rack.units - rack.gear.reduce((n, g) => n + g.units, 0);
    return { title: rackTitle(rack.id), plain: `${free} of its ${rack.units} units are free` };
  }
  const gear = rack.gear.find((g) => g.unit === Number(unit)),
    m = machines.find((x) => x.id === gear?.machine);
  if (m) {
    return {
      title: m.name,
      plain: `${machineWord(m).word}: ${m.id === inView.peek() ? 'click to open it (O)' : 'click to go to it'}`,
    };
  }
  return gear ? GEAR[gear.kind] : null;
}
