// The line and the button of a cable's card: plug it in, or pull it out. A cable that the machine runs on takes the machine off first, and the card says which work
// that costs.

import type { Snapshot } from '@/worker/game/game';
import { atServer } from '@/features/board/sim/alerts/facts';
import { bayOf, hotPluggable } from '@/features/board/sim/cableList';
import { filled } from './pickerBase';
import type { PickerAction, PickerLine } from './pickerTypes';

type Cable = Snapshot['cables'][number];

/** Does the machine that runs have to stop for this cable (`stopsFor` in the sim)? A server runs on while another supply carries it. */
export function needsOff(s: Snapshot, id: string): boolean {
  if (!s.powered) {
    return false;
  }
  const bay = bayOf(id);
  return bay === null
    ? id === 'pcmains' || !hotPluggable(id)
    : !s.devices.some((d) => d.kind === 'psu' && d.slot !== bay && !d.burnt && d.powerW > 0);
}

/** What happens to `jobs`: the one by its name, more by their number. */
const redo = (jobs: readonly { label: string }[], one: (label: string) => string, more: string): string[] => {
  const [first] = jobs;
  return first === undefined ? [] : [jobs.length === 1 ? one(first.label) : `${jobs.length} ${more}`];
};

/** The downloads that start again when the link goes. */
const downloadsLost = ({ net }: Snapshot): string[] =>
  redo(
    net.transfers.filter((t) => t.dir === 'down'),
    () => '1 download starts again.',
    'downloads start again.',
  );

const resultsLost = (jobs: readonly { label: string }[]): string[] =>
  redo(jobs, (label) => `The result of job ${label} is worked out again.`, 'results are worked out again.');

const BUSY: ReadonlySet<Snapshot['phase']> = new Set(['loading', 'running', 'writing', 'running-os']);

/** The jobs that a power-off stops. With an OS they are on the drive, and only what is in the memory is done again. */
function jobsLost({ os, net, plugged, phase }: Snapshot): string[] {
  if (!os) {
    return BUSY.has(phase) && plugged && !plugged.done
      ? [`The work on job ${plugged.label} is lost: it starts again at the next boot.`]
      : [];
  }
  const jobs = [...net.spooled, ...(plugged ? [plugged] : [])];
  return [
    ...redo(
      jobs.filter((k) => k.stage === 'running'),
      (label) => `Job ${label} starts again from its beginning.`,
      'jobs start again from their beginning.',
    ),
    ...resultsLost(jobs.filter((k) => k.stage === 'result' || k.stage === 'uploading' || k.stage === 'flashing')),
    ...(plugged?.stage === 'ingesting' ? ['The copy from the USB key starts again.'] : []),
  ];
}

/** Everything that a power-off costs now. */
function workLost(s: Snapshot): string[] {
  const lost = [...jobsLost(s), ...downloadsLost(s)];
  // (between two steps of the kernel no job has the state "running")
  return lost.length === 0 && BUSY.has(s.phase) ? ['The job that runs starts again.'] : lost;
}

/** What a pull of the network cable costs now. */
export function pullLoses(s: Snapshot): PickerLine[] {
  const lost = [...downloadsLost(s), ...resultsLost(s.net.spooled.filter((k) => k.stage === 'uploading'))];
  return lost.length === 0 ? [] : [{ level: 'warn', text: `If you unplug it: ${lost.join(' ')}` }];
}

/** The state of a cable, and what it takes to pull it out. */
export function cableLine(s: Snapshot, c: Cable): PickerLine {
  if (!c.connected) {
    return { level: 'warn', text: c.blocked ?? 'Not plugged in. Drag its end to the socket.' };
  }
  if (!needsOff(s, c.id)) {
    return { level: 'ok', text: 'Connected. Drag its plug to pull it out.' };
  }
  const lost = workLost(s),
    off = `To unplug it, the ${atServer(s) ? 'server' : 'PC'} must be off.`;
  return lost.length === 0
    ? { level: 'info', text: `${off} No work is lost now.` }
    : { level: 'warn', text: `${off} ${lost.join(' ')}` };
}

/** A loose cable goes in with one press and a plugged one comes out, as a drag of the plug does it. */
export function cableActions(s: Snapshot, c: Cable | undefined): PickerAction[] {
  if (c === undefined) {
    return [];
  }
  if (c.connected) {
    const off = needsOff(s, c.id);
    return [{ id: 'unplugCable', cable: c.id, off, label: off ? 'Switch off and unplug' : 'Unplug', primary: true }];
  }
  if (filled(c.blocked)) {
    return [];
  }
  const why = s.powered && !hotPluggable(c.id) ? 'Power the machine off first' : undefined;
  return [{ id: 'plugCable', cable: c.id, label: 'Plug it in', primary: true, why }];
}
