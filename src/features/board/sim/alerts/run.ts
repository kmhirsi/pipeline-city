// What a machine that runs has to say: its supply, its drives, its OS and its link. The hints' toasts (`core/ui/logicHints.ts`) read the same tests. Pure.
import type { HealthItem, Snapshot, StorageSnap } from '@/worker/game/types';
import { usd } from '@/core/sim/usd';
import { SMALL_SWITCH_OFFER } from '@/features/site/sim/siteOffers';
import { fansOut } from './setup';
import { atServer, boardOf, cablesNow, filesShare, ONE_DRIVE_OS, roomFor, STARTS } from './facts';
import { jackAlerts } from './jack';
import { serverRunAlerts } from './serverRun';
import type { Alert } from './types';
import { usedAlerts } from './used';
import { alertOf, percent, sentence } from './words';

type RunFault = 'trip' | 'brownout' | 'looseFan' | 'keyIgnored' | 'osFull' | 'spoolFull' | 'linkDown' | 'noJack';

/** Why a PC that is switched off, or that starts, has no link: that is no fault. */
const NO_FAULT: ReadonlySet<string> = new Set(['the machine is off', STARTS]);

/** One test for each thing that goes wrong in a run. */
export const RUN_FAULTS: Record<RunFault, (s: Snapshot) => boolean> = {
  trip: (s) => s.power.tripped,
  brownout: (s) => !s.power.tripped && s.power.psuFactor < 1 && !s.power.off,
  looseFan: (s) => s.powered && fansOut(boardOf(s), cablesNow(s)).length > 0,
  keyIgnored: (s) => s.keyIgnored,
  /** The OS has no free queue slot and keys wait (a plugged key stays stage "tray" then). */
  osFull: (s) => s.os !== null && s.os.queue.length >= s.os.queueSlots && s.tray.length > 0,
  spoolFull: (s) =>
    (s.os?.spoolFull ?? s.os?.spool?.full) === true && (s.net.state === 'link-up' || s.net.state === 'saturated'),
  /** The link was up once and is down now (not just the boot that every power-on goes through). */
  linkDown: (s) => s.net.state === 'down' && s.net.usbFallback.state !== 'off' && !NO_FAULT.has(s.net.reason ?? ''),
  /** Its cable is out of the machine, and no jack of the router or of a switch is free for the other end. */
  noJack: (s) => s.net.state === 'no-cable' && cablesNow(s)['lan'] === true,
};

/** How a PC with no jack gets one: with the small switch, or with the jack of another cable while the level locks the switch. */
function smallSwitch({ purchases }: Snapshot): string {
  const lock = purchases.find((p) => p.id === SMALL_SWITCH_OFFER.id)?.locked;
  return lock ? 'Pull a cable that you do not need out of the router.' : 'Buy a small switch for a shelf.';
}

const ROOM_FIX: Record<ReturnType<typeof roomFor>, string> = {
  os: 'Fit a bigger OS.',
  storage: 'Add a second drive: the OS uses its free room for jobs.',
  cpu: 'Fit a faster processor, or send some clients to another PC.',
};

type Words = Pick<Alert, 'id' | 'level' | 'title' | 'text' | 'fix'>;

/** The faults that are alerts of their own (a loose fan is one of the setup's: `setup.ts`). */
const WORDS: Partial<Record<RunFault, (s: Snapshot) => Words>> = {
  trip: () => ({
    id: 'psu-tripped',
    level: 'bad',
    title: 'Supply tripped',
    text: 'The parts drew more than the power supply can give, and it shut off.',
    fix: 'Turn the PC off and on, then fit a bigger power supply.',
  }),
  brownout: (s) => ({
    id: 'psu-brownout',
    level: 'warn',
    title: 'Supply too small',
    text: `The parts want more than the power supply can give, so all of them run at ${percent(s.power.psuFactor)} of their speed.`,
    fix: 'Fit a bigger power supply, or lower the clock.',
  }),
  keyIgnored: () => ({
    id: 'key-ignored',
    level: 'warn',
    title: 'The PC did not read the key',
    text: 'Without an OS it looks for a program only at the start.',
    fix: 'Turn the PC off and on again.',
  }),
  osFull: () => ({
    id: 'os-full',
    level: 'warn',
    title: 'The OS queue is full',
    text: 'A new key waits until a job finishes.',
    fix: 'Wait, or install an OS that holds more jobs.',
  }),
  spoolFull: (s) => ({
    id: 'spool-full',
    level: 'warn',
    title: 'There is no room for new jobs',
    text:
      s.os?.tier === ONE_DRIVE_OS
        ? `${s.os.name} keeps jobs on its own drive only, and that space is full.`
        : 'The jobs wait on the drive until they run, and that space is full.',
    fix: ROOM_FIX[roomFor(s)],
  }),
  linkDown: (s) => ({
    id: 'link-down',
    level: 'warn',
    title: 'The network is down',
    text: s.net.reason === null || s.net.reason === '' ? 'No jobs come in over the link.' : `Cause: ${s.net.reason}.`,
    fix: 'Open the Network overlay to see where the path stops.',
  }),
  noJack: (s) => ({
    id: 'no-jack',
    level: 'warn',
    title: 'No free jack for the network cable',
    text: `${sentence(s.net.reason ?? '')}.`,
    fix: atServer(s) ? 'Put a switch in the rack.' : smallSwitch(s),
  }),
};

/** A drive whose files take more than this says so. */
const DRIVE_FULL = 0.9;

function driveAlerts(d: StorageSnap): Alert[] {
  if (d.burnt) {
    return [];
  }
  const out: Alert[] = [],
    used = filesShare(d),
    // (a set reads around bad cells, and a drive of a server that wears out has its own alert)
    minded = d.members !== undefined || d.bay?.state === 'worn',
    on = { part: d.deviceId, at: d.deviceId };
  if ((d.badGroups > 0 && !minded) || d.lostBlocks > 0) {
    out.push(
      alertOf({
        ...on,
        id: 'drive-worn',
        level: 'bad',
        title: 'Drive is worn out',
        text: `${d.name} has cells that no longer hold data.`,
        fix: 'Move what you need to a new drive.',
      }),
    );
  }
  if (used >= DRIVE_FULL) {
    out.push(
      alertOf({
        ...on,
        id: 'drive-full',
        level: 'warn',
        title: 'Drive is almost full',
        text: `Files take ${percent(used)} of ${d.name}. Little room is left for jobs.`,
        fix: 'Add another drive.',
      }),
    );
  }
  return out;
}

/** What the health panel counts over the whole session (killed jobs, bit flips): no act of the player clears it, so it is history and not an alert. */
const HISTORY = /this session|bit flip/u;
const FEW_FRAMES = /free frames/u;

/** An OS health check that fails now: the sim's own line is the cause. */
function healthAlert(h: HealthItem): Alert | null {
  if (h.level === 'ok' || HISTORY.test(h.text)) {
    return null;
  }
  const memory = FEW_FRAMES.test(h.text);
  return alertOf({
    id: memory ? 'memory-full' : `health:${h.text}`,
    level: h.level,
    title: memory ? 'Memory is almost full' : 'The OS has a problem',
    text: `${sentence(h.text)}.`,
    fix: memory ? 'Add memory, or run fewer programs at once.' : 'Turn the PC off and on again.',
  });
}

const isFault = (key: string): key is RunFault => Object.hasOwn(RUN_FAULTS, key);

/** What goes wrong in the run, with the drives and the OS. The supply's alerts stand at the supply. */
export function runAlerts(s: Snapshot): Alert[] {
  const psu = s.devices.find((d) => d.kind === 'psu')?.id ?? null;
  const faults = Object.keys(WORDS).flatMap((key) => {
    const words = isFault(key) && RUN_FAULTS[key](s) ? WORDS[key]?.(s) : undefined;
    return words ? [alertOf({ ...words, ...(words.id.startsWith('psu') ? { part: psu, at: psu } : {}) })] : [];
  });
  return [
    ...faults.filter((a) => a.id !== 'link-down' || s.powered),
    ...jackAlerts(s),
    ...s.storage.flatMap((d) => driveAlerts(d)),
    ...serverRunAlerts(s),
    ...usedAlerts(s),
    ...(s.health ?? []).flatMap((h) => healthAlert(h) ?? []),
  ];
}

/** A machine that stopped for a reason no other alert gives: the wall is cut for a bill, or a fault with no words of its own. */
export function stopAlert(s: Snapshot): Alert | null {
  if (s.bill?.cut === true) {
    return alertOf({
      id: 'power-cut',
      level: 'bad',
      title: 'No power from the wall',
      text: `The power company cut the wall: the ${usd(s.bill.unpaid)} bill is unpaid.`,
      fix: 'Earn the money: the bill is paid once you have it.',
    });
  }
  const why = s.phase === 'error' ? s.phaseReason : s.noPowerReason,
    // (the words of `darkReason`, features/site)
    of = /^the breaker of (?<circuits>.+) is off/u.exec(why ?? '')?.groups?.['circuits'];
  if (of !== undefined) {
    return alertOf({
      id: 'breaker',
      level: 'bad',
      title: of.includes(' and ') ? `The breakers of ${of} are off` : `The breaker of ${of} is off`,
      text: 'All that hangs on it has no power.',
      fix: 'Take load away, then switch it on in Room power.',
    });
  }
  return why === null || why === ''
    ? null
    : alertOf({
        id: 'stopped',
        level: 'bad',
        title: s.phase === 'error' ? 'The PC stopped' : 'No power',
        text: `${sentence(why)}.`,
        fix: 'Turn the PC off, fix the cause, then turn it on again.',
      });
}
