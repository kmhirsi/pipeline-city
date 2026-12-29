// Does a set of parts make a PC (GAME.md "The second PC")? It puts them on a board of its own, so it says the same as the hands of the player do later. Pure.
import * as boardSim from '../../../board/sim';
import * as builds from '../../../board/sim/buildspecs';
import { heatAlerts } from '../../../board/sim/alerts/heat';
import { BLOCK_BYTES } from '@/core/sim/memmap';
import * as osSim from '../../../os/sim';

/** The parts of a PC. One without a slot goes to the first place that takes it. */
export interface PcWish extends Omit<builds.BuildLayout, 'parts'> {
  parts: readonly { spec: string; slot?: string }[];
}

export type Fitted = { ok: true; layout: builds.BuildLayout; board: boardSim.Board } | { ok: false; reason: string };

/** One thing that is wrong with a PC. `stops`: it cannot start or cannot serve. */
export interface Trouble {
  id: string;
  text: string;
  stops: boolean;
}

const caseName = (tier: number): string => boardSim.CASE_TIERS[tier]?.name ?? 'case';
const boardName = (tier: number): string => boardSim.BOARD_TIERS[tier]?.name ?? 'board';

/** A cooler sits on its processor, a fan on its heatsink, and a supply asks what all the others draw. */
const ORDER = ['cpu', '', 'fan', 'psu'];
const stage = (spec: string): number => {
  const at = ORDER.indexOf(boardSim.getSpec(spec)?.kind ?? '');
  return at === -1 ? 1 : at;
};

/** Why a part does not go in, short enough for a row of the sheet. */
const shortReason = (spec: string, reason: string): string =>
  boardSim.getSpec(spec)?.kind === 'psu' && / gives .* need /u.test(reason)
    ? 'the parts need a bigger power supply'
    : reason.replaceAll(/ \([^()]*\)/gu, '');

export function fitPc({ caseTier, boardTier, parts, os = 0 }: PcWish): Fitted {
  if (boardSim.isServer({ tier: boardTier }) || !boardSim.caseTakes(caseTier, boardTier)) {
    return { ok: false, reason: `the ${caseName(caseTier)} is too small for the ${boardName(boardTier)} board` };
  }
  const board = boardSim.createBoard(boardTier, caseTier);
  for (const { spec, slot } of parts.toSorted((a, b) => stage(a.spec) - stage(b.spec))) {
    if (slot === undefined || !boardSim.install(board, spec, slot).ok) {
      const r = boardSim.install(board, spec);
      if (!r.ok) {
        return { ok: false, reason: shortReason(spec, r.reason) };
      }
    }
  }
  return { ok: true, layout: builds.layoutOf({ caseTier, boardTier, devices: board.devices, os }), board };
}

/** What the player reads for each problem of the part tables (`checkCompat`). */
const COMPAT: Readonly<Record<string, string>> = {
  'vrm-burn': 'the processor needs a better board',
  'vrm-overload': 'the processor needs a better board',
  'cpu-cooling': 'the processor needs a better cooler',
  'ram-vrm-burn': 'this much memory needs a better board',
  'ram-vrm-overload': 'this much memory needs a better board',
  'psu-trip': 'the parts need a bigger power supply',
  'psu-brownout': 'the parts need a bigger power supply',
  'pcie-leads': 'the card needs a power supply with more leads',
};

/** A PC without one of these does not start, or serves nobody. */
const NEEDED = [
  ['cpu', 'a processor'],
  ['cooler', 'a cooler'],
  ['ram', 'memory'],
  ['psu', 'a power supply'],
  ['storage', 'a drive'],
] as const;

const stop = (id: string, text: string): Trouble => ({ id, text, stops: true });

function osTrouble(board: boardSim.Board, os: osSim.OsSpec): Trouble[] {
  const bytes = boardSim
      .findDevices(board, 'ram')
      .reduce((sum, d) => sum + boardSim.specOfDevice(d, 'ram').sizeBytes, 0),
    [cpu] = boardSim.findDevices(board, 'cpu'),
    drives = boardSim.findDevices(board, 'storage').map((d) => boardSim.specOfDevice(d, 'storage')),
    room = os.diskBytes + osSim.SPOOL_BLOCKS_PER_JOB * BLOCK_BYTES;
  return [
    ...(bytes < os.minRamBytes ? [stop('os-ram', `${os.name} needs ${os.minRamBytes / 1024}K of memory`)] : []),
    ...(os.needsMmu === true && cpu && boardSim.specOfDevice(cpu, 'cpu').mmu === undefined
      ? [stop('os-cpu', `${os.name} needs a better processor`)]
      : []),
    ...(drives.length > 0 && !drives.some((d) => d.mirror !== true && d.capacityBytes >= room)
      ? [stop('os-drive', `${os.name} needs another drive`)]
      : []),
  ];
}

/** All that is wrong with a PC, but for its heat. */
export function troubleOf(board: boardSim.Board, osTier = 0): Trouble[] {
  const os = osSim.OS_SPECS.find((o) => o.tier === osTier),
    has = (kind: boardSim.DeviceKind): boolean => boardSim.findDevices(board, kind).length > 0,
    jack = (boardSim.BOARD_TIERS[board.tier]?.features.ethernetMbps ?? 0) > 0 || has('nic');
  return [
    ...NEEDED.filter(([kind]) => !has(kind)).map(([kind, name]) => stop(`no-${kind}`, `it needs ${name}`)),
    ...(os ? osTrouble(board, os) : [stop('no-os', 'it needs an OS')]),
    ...(jack ? [] : [stop('no-jack', `the ${boardName(board.tier)} board has no network jack`)]),
    ...boardSim
      .compatProblems(board)
      .filter((p) => p.id !== 'psu-missing' && !(p.id === 'cpu-cooling' && p.severity === 'warn'))
      .map((p) => ({ id: p.id, text: COMPAT[p.id] ?? p.message, stops: false })),
  ];
}

/** What gets too hot in it at full load. It takes some milliseconds: for one PC, not for a list. */
export const heatOf = (board: boardSim.Board): string[] =>
  heatAlerts(board, boardSim.fanPowerOf(board, boardSim.allCables(board))).map((a) => a.title);
