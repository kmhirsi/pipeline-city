// What is not fitted or not plugged: the faults that stop the start (`bootFaults`), the fans, the screen and the network. Pure.
import { cardLeadIds, cableBlocked } from '../cables';
import { cablesOf, isFanCable, mountName } from '../cableList';
import { bootFaults, leadsOut } from '../bootcheck';
import { deviceSpec, fansOn, findDevices, fittedRadiator, isServer, mountFan } from '../board';
import { installedPsu } from '../boardPower';
import type { Board, BootFaultId, Cables, DeviceKind, InstalledDevice } from '../index';
import { caseMounts } from '../specs';
import { cordAlerts, serverFault, wornOut } from './server';
import type { Alert } from './types';
import { alertOf, KIND_NAME, sentence } from './words';

type CableSpec = ReturnType<typeof cablesOf>[number];

const idOf = (board: Board, kind: DeviceKind): string | null => findDevices(board, kind)[0]?.id ?? null;

type Fault = (board: Board) => Partial<Alert> & Pick<Alert, 'title' | 'text' | 'fix'>;

/** A part that is missing: its empty socket has the mark. */
const missing =
  (wants: DeviceKind, at: string, words: Pick<Alert, 'title' | 'text' | 'fix'>): Fault =>
  () => ({ ...words, at, wants, unfinished: true });

/** A cable of a part that is out: its socket has the mark. */
const unplugged =
  (cable: string, kind: DeviceKind, words: Pick<Alert, 'title' | 'text' | 'fix'>): Fault =>
  (board) => ({ ...words, part: idOf(board, kind), at: `seat.${cable}`, unfinished: true });

/** The words of each fault that stops the start. A burnt part has its own alert (`burntAlerts`), and the cards' leads one for each card (`leadAlerts`). */
const FAULTS: Partial<Record<BootFaultId, Fault>> = {
  'board-dead': () => ({
    title: 'Board is dead',
    text: "The motherboard's voltage regulators burnt out. Nothing powers on.",
    fix: 'Turn the PC off and fit a new motherboard. Your parts move over.',
    at: 'vrm',
  }),
  'no-psu': missing('psu', 'psu', {
    title: 'No power supply',
    text: 'Without a power supply the PC does not start.',
    fix: 'Fit a power supply.',
  }),
  'atx-out': unplugged('atx', 'psu', {
    title: '24-pin power not plugged in',
    text: 'The motherboard gets no power, so the PC does not start.',
    fix: 'Plug the 24-pin cable into the motherboard.',
  }),
  // (the wall is the room's: the supply has the mark)
  'mains-out': (board) => ({
    title: 'Power cord not plugged in',
    text: 'The power supply gets nothing from the wall, so the PC does not start.',
    fix: 'Plug the power cord into the wall.',
    part: idOf(board, 'psu'),
    at: idOf(board, 'psu'),
    cable: 'pcmains',
    unfinished: true,
  }),
  'no-cpu': missing('cpu', 'cpu0', {
    title: 'No processor',
    text: 'Without a processor the PC does not start.',
    fix: 'Fit a processor in its socket.',
  }),
  'no-cooler': missing('cooler', 'cooler0', {
    title: 'No CPU cooler',
    text: 'Without a cooler on the CPU the PC does not start.',
    fix: 'Fit a cooler on the CPU.',
  }),
  // (the pump sits on the processor; the cooler's own box goes up to its radiator)
  'pump-out': (board) => ({
    title: 'Pump not plugged in',
    text: 'The liquid does not move, so the PC does not start.',
    fix: 'Plug the pump cable into the CPU_FAN header.',
    part: idOf(board, 'cooler'),
    at: idOf(board, 'cpu') ?? 'seat.cpufan',
    cable: 'cpufan',
    unfinished: true,
  }),
  'cpu-power-out': unplugged('cpu', 'psu', {
    title: '8-pin CPU power not plugged in',
    text: 'The CPU gets no power, so the PC does not start.',
    fix: 'Plug the 8-pin CPU cable into the motherboard.',
  }),
  'no-ram': missing('ram', 'dimm0', {
    title: 'No memory',
    text: 'Without memory that works the PC does not start.',
    fix: 'Fit a memory stick.',
  }),
};

/** A card that waits for power leads the supply has: one alert, at the first socket that is empty. (Leads the supply does not have: `pcie-leads`, `supply.ts`.) */
function leadAlerts(board: Board, cables: Cables): Alert[] {
  const out = new Set<string>(leadsOut(board, cables).filter((id) => cableBlocked(board, id) === null));
  return board.devices.flatMap((d) => {
    const leads = d.burnt === true ? [] : cardLeadIds(board, d),
      loose = leads.filter((id) => out.has(id)),
      name = KIND_NAME[deviceSpec(d).kind] ?? 'Card';
    return loose[0] === undefined
      ? []
      : [
          alertOf({
            id: 'leads-out',
            level: 'bad',
            title: `${name} power not plugged in`,
            text: `${loose.length} of its ${leads.length} power lead${leads.length === 1 ? '' : 's'} ${loose.length === 1 ? 'is' : 'are'} out. The card gets no power, so the PC does not start.`,
            fix: 'Plug a PCIe power lead into each socket of the card.',
            part: d.id,
            at: `seat.${loose[0]}`,
            unfinished: true,
          }),
        ];
  });
}

/** What stops the start, in the order the machine finds it. The cable of a part that is not fitted is no fault: the missing part is. */
export function bootAlerts(board: Board, cables: Cables): Alert[] {
  const hasPsu = installedPsu(board) !== null;
  return bootFaults(board, cables).flatMap((f) => {
    if (f.id === 'leads-out') {
      return leadAlerts(board, cables);
    }
    const words = f.id === 'cpu-power-out' && !hasPsu ? undefined : FAULTS[f.id];
    const said = isServer(board) ? serverFault(board, f.id) : words?.(board);
    return said ? [alertOf({ id: f.id, level: 'bad', ...said })] : [];
  });
}

/** Any fan on the case's mounts: without one the hub has nothing to feed. */
const hubFeeds = (board: Board): boolean => caseMounts(board.caseTier).some((m) => mountFan(board, m) !== undefined);

/** The fan cables that are out and have a fan to feed. A pump's cable is not one: without it the PC does not start (`bootFaults`). */
export function fansOut(board: Board, cables: Cables): CableSpec[] {
  const [cooler] = findDevices(board, 'cooler');
  return cablesOf(board).filter((c) => {
    if (!isFanCable(c.id) || cables[c.id] === true || cableBlocked(board, c.id) !== null) {
      return false;
    }
    if (c.id === 'cpufan') {
      return cooler !== undefined && fansOn(board, cooler.slot).length > 0 && !isPump(cooler);
    }
    return c.id !== 'sysfan' || hubFeeds(board);
  });
}

function isPump(cooler: InstalledDevice): boolean {
  const s = deviceSpec(cooler);
  return s.kind === 'cooler' && s.loop !== undefined;
}

/** The words of the fans on the board's own headers: the kind of part that carries the fan, its name, what it cools and its header. */
const HEADER_FANS: Record<string, { host: DeviceKind; name: string; hot: string; header: string }> = {
  cpufan: { host: 'cooler', name: 'CPU fan', hot: 'the CPU runs hot', header: 'CPU_FAN' },
  vrmfan: { host: 'vrm-sink', name: 'VRM fan', hot: "the CPU's voltage regulator runs hot", header: 'VRM_FAN' },
  ramfan: { host: 'ram-sink', name: 'RAM VRM fan', hot: "the memory's voltage regulator runs hot", header: 'RAM_FAN' },
};

function fanAlert(board: Board, cable: CableSpec): Alert {
  const base = { id: 'fan-out', level: 'warn', unfinished: true, cable: cable.id } as const,
    own = HEADER_FANS[cable.id];
  if (own) {
    const [host] = findDevices(board, own.host),
      part = (host && fansOn(board, host.slot)[0]?.id) ?? host?.id ?? null;
    return alertOf({
      ...base,
      title: `${own.name} not plugged in`,
      text: `The fan does not turn, so ${own.hot}.`,
      fix: `Plug its cable into the ${own.header} header.`,
      part,
      at: part,
    });
  }
  if (cable.id === 'sysfan') {
    return alertOf({
      ...base,
      title: 'Fan hub not plugged in',
      text: 'The hub feeds every case fan, so none of them turns.',
      fix: 'Plug the hub cable into the SYS_FAN header.',
      at: 'seat.sysfan',
    });
  }
  const mount = cable.id.slice('fan:'.length),
    part = mountFan(board, mount)?.id ?? null,
    onRadiator = fittedRadiator(board)?.mounts.includes(mount) === true;
  return alertOf({
    ...base,
    title: `${onRadiator ? 'Radiator' : 'Case'} fan not plugged in`,
    text: `The ${mountName(mount)} does not turn, so ${onRadiator ? 'the radiator cools less' : 'the case gets less air'}.`,
    fix: 'Plug its cable into the fan hub.',
    part,
    at: part,
  });
}

/** What runs badly because a cable is out: the fans, the screen and the network. `router`: there is a router to plug into. */
export function cableAlerts(board: Board, cables: Cables, router: boolean): Alert[] {
  const server = isServer(board),
    out = server ? cordAlerts(board, cables) : fansOut(board, cables).map((c) => fanAlert(board, c));
  if (!server && cables['video'] !== true && idOf(board, 'cpu') !== null) {
    out.push(
      alertOf({
        id: 'video-out',
        level: 'warn',
        title: 'Video cable not plugged in',
        text: 'The monitor shows no picture.',
        fix: 'Plug the video cable into the back of the PC.',
        at: 'seat.video',
        unfinished: true,
      }),
    );
  }
  if (router && cables['lan'] !== true) {
    out.push(
      alertOf({
        id: 'lan-out',
        level: 'warn',
        title: 'Network cable not plugged in',
        text: `The router waits for the ${server ? 'server' : 'PC'}, so no jobs come over the network.`,
        fix: `Plug the network cable into the back of the ${server ? 'server' : 'PC'}.`,
        at: 'seat.lan',
        unfinished: true,
      }),
    );
  }
  return out;
}

/** The parts that burnt out: dead until the player fits new ones. */
export function burntAlerts(board: Board): Alert[] {
  return board.devices
    .filter((d) => d.burnt === true)
    .map((d) => {
      if (d.worn !== undefined) {
        return wornOut(d);
      }
      const s = deviceSpec(d);
      return alertOf({
        id: 'burnt',
        level: 'bad',
        title: `${KIND_NAME[s.kind] ?? (s.kind === 'psu' ? 'Power supply' : sentence(s.name))} is burnt out`,
        text: `${s.name} got too hot for too long and is dead.`,
        fix: 'Turn the PC off and fit a new one.',
        part: d.id,
        at: d.id,
      });
    });
}
