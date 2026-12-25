// What the monitor shows, as a pure function of the snapshot: one screen for each state of the machine (docs/render/live.md "The monitor's
// screen"). The room, Build my PC and the showcase draw the same model (`painter.ts`).
import type { GpuSnap } from '@/worker/game/types';
import type { Snapshot } from '@/worker/protocol';
import { frameModel, holdFrame } from '../framemodel';
import type * as frameTypes from '../framemodel';
import { monitorView, standbyLook } from '../monitor';
import type * as monitorTypes from '../monitor';
import { firmwareModel, stepped } from './firmware';
import { osDesk } from './osdesk';
import type * as deskTypes from './osdesk';
import type { FirmwareModel } from './types';

export type ScreenModel =
  /** No power at the monitor: black glass. */
  | { kind: 'dark' }
  /** The machine is off (`waiting` false), or on with no picture yet (the cold-boot wait). */
  | { kind: 'standby'; waiting: boolean }
  /** The machine is on and the picture is lost; `hint` says why when the screen can know it. */
  | { kind: 'no-signal'; hint: string }
  | FirmwareModel
  /** The OS loads: its mark, its name, the boot's progress. */
  | { kind: 'os-boot'; tier: number; name: string; progress: number }
  | deskTypes.OsDesk;

/** What the screen remembers between snapshots. */
export interface ScreenMemo {
  started: deskTypes.Started;
  hold: frameTypes.FrameHold;
}
export const newMemo = (): ScreenMemo => ({ started: new Map(), hold: { seq: 0, at: -Infinity } });

/** The phases an OS has the screen in. */
const OS_PHASES: ReadonlySet<Snapshot['phase']> = new Set<Snapshot['phase']>([
  'booting-os',
  'idle-os',
  'running-os',
  'ingesting',
  'flashing',
]);
/** The phases with a progress bar. */
const LOADS: ReadonlySet<Snapshot['phase']> = new Set<Snapshot['phase']>(['posting', 'mounting', 'loading']);

export const isGraphics = (s: Snapshot): boolean =>
  s.devices.some((d) => d.kind === 'display' && d.spec === 'display1');

const inputOf = (s: Snapshot): monitorTypes.MonitorInput => ({
  hasDisplay: s.devices.some((d) => d.kind === 'display'),
  powered: s.powered,
  monitorLive: s.monitorLive,
  monitorPowered: s.monitorPowered,
  phase: s.phase,
  postFailed: s.postFailed,
  display: s.display,
});

/** The card whose picture the graphics display's cable carries. */
const cardOf = (s: Snapshot): GpuSnap | undefined =>
  isGraphics(s) && s.monitorLive && s.powered ? s.gpus?.find((g) => g.slot === s.videoPort) : undefined;

/** The OS's screen, or null while no OS has it. The card's picture stays up a few ticks after its last launch (`holdFrame`). */
function osScreen(s: Snapshot, memo: ScreenMemo): ScreenModel | null {
  const card = cardOf(s),
    held = holdFrame(memo.hold, card, s.baseTick),
    { os } = s;
  memo.hold = held.hold;
  if (!os || !s.powered || !s.monitorLive || !OS_PHASES.has(s.phase)) {
    memo.started.clear();
    return null;
  }
  return s.phase === 'booting-os'
    ? { kind: 'os-boot', tier: os.tier, name: os.name.toUpperCase(), progress: stepped(s.bootProgress) }
    : osDesk(s, os, { started: memo.started, picture: held.show ? frameModel(card) : null });
}

/** The screen for the snapshot `s`, or null without a monitor. `memo` is the caller's, one for each screen. */
export function screenModel(s: Snapshot, memo: ScreenMemo): ScreenModel | null {
  const m = inputOf(s);
  if (!m.hasDisplay) {
    return null;
  }
  if (!s.monitorPowered) {
    return { kind: 'dark' };
  }
  const os = osScreen(s, memo);
  if (os) {
    return os;
  }
  const v = monitorView(m);
  if (v.noSignal) {
    const plugged = s.cables.some((c) => c.id === 'video' && c.connected);
    return { kind: 'no-signal', hint: plugged ? '' : 'CHECK THE VIDEO CABLE' };
  }
  const blank = standbyLook(m, v, false);
  return blank === null
    ? firmwareModel(v.text, LOADS.has(s.phase) ? s.bootProgress : null)
    : { kind: 'standby', waiting: blank === 'wait' };
}
