// What a monitor shows with no live picture of its own (`propMonitor.ts`): black, standby, or the machine's text; and the showcase's desks.
import { firmwareModel } from '../desk/screen/firmware';
import { ScreenPainter } from '../desk/screen/painter';
import type { OsDesk } from '../desk/screen/osdesk';
import type { ScreenModel } from '../desk/screen/screenmodel';
import type { MonitorKind, ScreenImage } from '../desk/screen/types';

export interface Screen {
  installed: boolean;
  powered: boolean;
  live: boolean;
  text: string;
}

/** The screen's model for the state `s`. */
function plainModel(s: Screen): ScreenModel {
  if (s.live) {
    return firmwareModel(s.text, null);
  }
  return s.powered ? { kind: 'standby', waiting: false } : { kind: 'dark' };
}

/** The picture's width where no graphics setting says it (a showcase, the first frames). */
const PLAIN_PX = 1280;

/** A desk with work on it, for the showcase: what this monitor is for. */
const DEMO: OsDesk = {
  kind: 'os',
  tier: 1,
  name: 'RESIDENT OS 1.0',
  status: 'RUNNING',
  head: '#12 sort',
  sub: 'RUNNING 00:42',
  running: [{ label: '#12 sort', time: '00:42' }],
  waiting: [
    { label: '#13 crc', state: 'NEXT', done: false },
    { label: '#14 hash', state: '+1', done: false },
  ],
  prompt: null,
  facts: [
    { label: 'QUEUE', text: '3/4', tone: 'plain' },
    { label: 'MEMORY', text: '38%', tone: 'plain' },
    { label: 'CPU', text: '41°C', tone: 'plain' },
  ],
  memory: { sys: 0.1, used: 0.28 },
  cores: [],
  beat: 7,
  picture: null,
};

/** The showcase's picture for a monitor: the terminal with the first OS, the graphics one with the OS that shares the time out. */
export function demoImage(kind: MonitorKind): ScreenImage | null {
  const lanes = [12, 13, 14].map((n) => ({ label: `#${n}`, time: '00:42' })),
    desk: OsDesk =
      kind === 'text'
        ? DEMO
        : {
            ...DEMO,
            tier: 3,
            name: 'PREEMPTIVE OS 3.0',
            head: '3 JOBS',
            sub: '#12   #13   #14',
            running: lanes,
            waiting: [],
          };
  return new ScreenPainter().show(desk, kind, PLAIN_PX);
}

/** Draws the plain picture, once for each state. */
export class PlainScreen {
  private readonly painter = new ScreenPainter();
  image(s: Screen, kind: MonitorKind): ScreenImage | null {
    return this.painter.show(plainModel(s), kind, PLAIN_PX);
  }
}
