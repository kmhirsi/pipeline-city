// The small switch on a shelf in plain words: its tooltip in the room (`switch.a`).
import type { Snapshot } from '../../worker/protocol';

const mbps = (x: number): string => `${Math.round(x).toLocaleString('en-US')} Mbit/s`;

/** Its name, and what it does now; null: no such thing in the game. */
export function describeSwitch(id: string, net: Snapshot['rackNet']): { title: string; plain: string } | null {
  const sw = id.startsWith('switch.') ? net?.switches.find((x) => x.shelf === id.slice('switch.'.length)) : undefined;
  if (!sw) {
    return null;
  }
  const title = 'Small switch';
  if (!sw.on) {
    return { title, plain: 'It has no power, so the PCs on it have no network' };
  }
  if (sw.links === 0) {
    return { title, plain: 'It has no cable to the router: every jack of the router is in use' };
  }
  const used = sw.ports.filter((p, k) => k === 0 || p.machine !== undefined || p.switch !== undefined).length,
    to = sw.above === null ? 'the router' : 'the next switch',
    now = mbps(Math.max(sw.down, sw.up) * sw.mbps);
  return {
    title,
    plain: sw.full
      ? `Its cable to ${to} is full: ${mbps(sw.mbps)} for all that hangs on it`
      : `${used} of its ${sw.ports.length} ports are in use: ${now} of ${mbps(sw.mbps)} go to ${to}`,
  };
}
