// The warnings of one machine, as short lines with the cause and the fix. Pure.
// It adds no rule of its own: the hint model (`triggeredHints`), the OS health checks (`snapshot.health`), the regulators and the drives say
// what is wrong. The numbers of the power and the air stay with their overlays: here they have one line each.
import { plainStatus, triggeredHints } from '@/core/ui/logic';
import type { DeviceSnap, HealthItem, Snapshot, StorageSnap, VrmSnap } from '@/worker/game/game';

export interface MachineWarning {
  /** The cause and its part: two parts with the same trouble are two lines. */
  id: string;
  level: 'warn' | 'bad';
  text: string;
  why: string;
  /** Empty when the cause says what to do. */
  fix: string;
}

/** A drive with less room than this says so. */
const DRIVE_FULL = 0.9;

const pct = (x: number): string => `${Math.round(x * 100)}%`;
const degrees = (c: number): string => `${Math.round(c)} °C`;

const PART_WORD: Partial<Record<DeviceSnap['kind'], string>> = {
  cpu: 'processor',
  ram: 'memory',
  gpu: 'graphics card',
  npu: 'neural card',
  storage: 'drive',
};
const partOf = (d: DeviceSnap): string => `The ${PART_WORD[d.kind] ?? d.name}`;

function partWarning(d: DeviceSnap): MachineWarning | null {
  if (d.burnt) {
    return {
      id: `burnt:${d.id}`,
      level: 'bad',
      text: `${partOf(d)} is burnt out`,
      why: `${d.name} got too hot for too long and is dead.`,
      fix: 'Power off and fit a new one.',
    };
  }
  const fix = 'Fit a bigger cooler, add a case fan or lower the clock.';
  if (d.unstable) {
    return {
      id: `hot:${d.id}`,
      level: 'bad',
      text: `${partOf(d)} overheats`,
      why: `It is at ${degrees(d.tempC)}. Errors restart the jobs, and it can burn out.`,
      fix,
    };
  }
  return d.throttle < 1
    ? {
        id: `hot:${d.id}`,
        level: 'warn',
        text: `${partOf(d)} runs hot`,
        why: `It is at ${degrees(d.tempC)} and slows down to ${pct(d.throttle)} of its speed.`,
        fix,
      }
    : null;
}

function regulatorWarning(v: VrmSnap, rail: 'cpu' | 'ram'): MachineWarning | null {
  if (v.burnt || (!v.unstable && v.throttle >= 1)) {
    return null;
  }
  const part = rail === 'cpu' ? 'processor' : 'memory';
  return {
    id: `vrm:${rail}`,
    level: v.unstable ? 'bad' : 'warn',
    text: `The ${part} power runs hot`,
    why: v.unstable
      ? `Its regulator is overloaded or too hot (${degrees(v.tempC)}), so the machine can crash.`
      : `Its regulator is at ${degrees(v.tempC)} and holds the ${part} back.`,
    fix: `Add a ${rail === 'cpu' ? 'VRM' : 'RAM VRM'} heatsink or lower the ${part} clock.`,
  };
}

function driveWarnings(d: StorageSnap): MachineWarning[] {
  if (d.burnt) {
    return [];
  }
  const out: MachineWarning[] = [],
    used = d.capacityBytes > 0 ? d.usedBytes / d.capacityBytes : 0;
  if (d.badGroups > 0 || d.lostBlocks > 0) {
    out.push({
      id: `worn:${d.deviceId}`,
      level: 'bad',
      text: 'A drive is worn out',
      why: `${d.name} has cells that no longer hold data.`,
      fix: 'Move what you need to a new drive.',
    });
  }
  if (used >= DRIVE_FULL) {
    out.push({
      id: `full:${d.deviceId}`,
      level: 'warn',
      text: 'A drive is almost full',
      why: `${d.name} has ${pct(used)} in use. New jobs stop at 100%.`,
      fix: 'Delete old files, or add a bigger drive.',
    });
  }
  return out;
}

/** What the health panel counts over the whole session (killed jobs, bit flips): no act of the player clears it, so it is history and not a warning. */
const HISTORY = /this session|bit flip/u;
const FEW_FRAMES = /free frames/u;

/** An OS health check that fails now: the sim's own line is the cause. */
function healthWarning(h: HealthItem): MachineWarning | null {
  if (h.level === 'ok' || HISTORY.test(h.text)) {
    return null;
  }
  const memory = FEW_FRAMES.test(h.text);
  return {
    id: `health:${memory ? 'memory' : h.text}`,
    level: h.level,
    text: memory ? 'Memory is almost full' : 'The OS has a problem',
    why: `${h.text.charAt(0).toUpperCase()}${h.text.slice(1)}.`,
    fix: memory ? 'Add memory, or run fewer programs at once.' : 'Turn the PC off and on again.',
  };
}

type Words = Omit<MachineWarning, 'id'>;

/** The hints that have no part to name. The other hint ids are covered above (a part, a drive) or are not a fault of the machine. */
const FROM_HINT: Record<string, (s: Snapshot) => Words> = {
  trip: () => ({
    level: 'bad',
    text: 'The power supply tripped',
    why: 'The parts drew more than it can give.',
    fix: 'Turn the PC off and on, then fit a bigger power supply.',
  }),
  brownout: () => ({
    level: 'warn',
    text: 'The power supply is too weak',
    why: 'The parts want more than it can give, so all of them slow down.',
    fix: 'Fit a bigger power supply or lower the clock. The Power overlay shows who draws what.',
  }),
  looseFan: () => ({
    level: 'warn',
    text: 'A fan does not turn',
    why: 'Its cable is not plugged in.',
    fix: 'Turn the PC off, then plug the fan into its header.',
  }),
  keyIgnored: () => ({
    level: 'warn',
    text: 'The PC did not read the key',
    why: 'Without an OS it looks for a program only at the start.',
    fix: 'Turn the PC off and on again.',
  }),
  osFull: () => ({
    level: 'warn',
    text: 'The OS queue is full',
    why: 'A new key waits until a job finishes.',
    fix: 'Wait, or install an OS that holds more jobs.',
  }),
  spoolFull: () => ({
    level: 'warn',
    text: 'There is no room for new jobs',
    why: 'The jobs wait on the drive until they run, and that space is full.',
    fix: 'Fit a bigger drive or a bigger OS.',
  }),
  linkDown: (s) => ({
    level: 'warn',
    text: 'The network is down',
    why: s.net.reason === null || s.net.reason === '' ? 'No jobs come in over the link.' : `Cause: ${s.net.reason}.`,
    fix: 'Open the Network overlay to see where the path stops.',
  }),
};

/** A stopped machine that no line above explains (the self-test, no power, a dead board): its state says what is wrong. */
function stateWarning(s: Snapshot): MachineWarning | null {
  const st = plainStatus(s);
  return st.tone === 'bad' ? { id: 'state', level: 'bad', text: st.word, why: st.title, fix: '' } : null;
}

const found = (w: MachineWarning | null): w is MachineWarning => w !== null;

/** The machine's warnings, the bad ones first. */
export function machineWarnings(s: Snapshot): MachineWarning[] {
  const live = s.powered
    ? [
        ...s.devices.map((d) => partWarning(d)),
        regulatorWarning(s.board.vrm, 'cpu'),
        regulatorWarning(s.board.ramVrm, 'ram'),
      ]
    : s.devices.filter((d) => d.burnt).map((d) => partWarning(d));
  const hints = triggeredHints(s).flatMap((id) => {
    const words = FROM_HINT[id]?.(s);
    return words ? [{ id, ...words }] : [];
  });
  const all = [
    ...live,
    ...hints,
    ...s.storage.flatMap((d) => driveWarnings(d)),
    ...(s.health ?? []).map((h) => healthWarning(h)),
  ].filter((w) => found(w));
  const bad = all.filter((w) => w.level === 'bad'),
    state = bad.length > 0 ? null : stateWarning(s);
  return [...(state ? [state] : []), ...bad, ...all.filter((w) => w.level === 'warn')];
}
