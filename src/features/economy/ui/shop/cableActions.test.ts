// The card of a cable that is in: its Unplug button, what a pull stops, and the way back in.
import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { key } from '@/core/ui/testdata';
import { Game } from '@/worker/game/game';
import { until } from '@/worker/game/kernel.testkit';
import { serverRig, ticks } from '@/worker/game/server.testkit';
import { econ, netRig } from '@/worker/game/testkit';
import { pickerFor } from './picker';

/** The card of the cable: its one button, and its warnings. */
function card(g: Game, id: string): { button: object | undefined; warns: string } {
  const m = pickerFor(`cable.${id}`, g.snapshot());
  return {
    button: m?.actions[0],
    warns: (m?.lines ?? [])
      .filter((l) => l.level === 'warn')
      .map((l) => l.text)
      .join(' '),
  };
}

/** Presses the card's button, as `PickerAction.tsx` does. */
function press(g: Game, id: string): void {
  const a = pickerFor(`cable.${id}`, g.snapshot())?.actions[0];
  if (a?.cable === undefined || a.why !== undefined) {
    throw new Error(`no button that works on ${id}`);
  }
  const r = a.id === 'unplugCable' ? g.disconnectCable(a.cable, a.off) : g.connectCable(a.cable);
  expect(r).toMatchObject({ ok: true });
}

const isIn = (g: Game, id: string): boolean | undefined => g.snapshot().cables.find((c) => c.id === id)?.connected;

describe('the card of a plugged cable', () => {
  it.each(['cpufan', 'video', 'lan'])('%s comes out of a PC that runs, and goes in again', (id) => {
    const g = netRig('ssd1');
    expect(g.powered).toBe(true);
    expect(card(g, id).button).toMatchObject({ label: 'Unplug', off: false });
    press(g, id);
    expect([isIn(g, id), g.powered]).toStrictEqual([false, true]);
    expect(card(g, id).button).toMatchObject({ label: 'Plug it in' });
    press(g, id);
    expect(isIn(g, id)).toBe(true);
  });

  it.each(['atx', 'cpu', 'pcmains'])('%s switches the PC off first, and goes in again', (id) => {
    const g = netRig('ssd1');
    expect(card(g, id).button).toMatchObject({ label: 'Switch off and unplug', off: true });
    press(g, id);
    expect([isIn(g, id), g.powered]).toStrictEqual([false, false]);
    expect(g.log.some((e) => e.kind === 'fault')).toBe(false);
    press(g, id);
    expect([isIn(g, id), g.powered]).toStrictEqual([true, false]);
    expect(card(g, id).button).toMatchObject({ label: 'Unplug', off: false });
  });

  it('names the job of a key that is lost', () => {
    const g = new Game({ seed: 1, preassembled: true, economy: econ() });
    g.plugAndBoot(must(g.trayKeyIds()[0], 'key in the tray'));
    until(g, () => g.currentPhase() === 'running');
    const { label } = must(g.snapshot().plugged, 'plugged key');
    expect(card(g, 'atx').warns).toContain(`The work on job ${label} is lost`);
    expect(card(g, 'cpufan').warns).toBe('');
  });

  it('counts the jobs, the results and the downloads that are done again', () => {
    const s = netRig('ssd1').snapshot(),
      move = {
        jobId: 1,
        label: '',
        totalMB: 1,
        doneMB: 0,
        percent: 0,
        etaTicks: 1,
        persisted: false,
        dir: 'down',
      } as const,
      spooled = [
        key({ id: 1, label: '#72 scan', stage: 'running' }),
        key({ id: 2, label: '#73 log', stage: 'running' }),
        key({ id: 3, label: '#74 log', stage: 'uploading' }),
        key({ id: 4, label: '#75 log', stage: 'queued' }),
      ],
      busy = { ...s, net: { ...s.net, spooled, transfers: [move, move] } },
      said = (id: string): string =>
        must(pickerFor(id, busy), id)
          .lines.map((l) => l.text)
          .join(' ');
    expect(said('cable.atx')).toBe(
      'To unplug it, the PC must be off. 2 jobs start again from their beginning. The result of job #74 log is worked out again. 2 downloads start again.',
    );
    expect(said('cable.lan')).toContain(
      'If you unplug it: 2 downloads start again. The result of job #74 log is worked out again.',
    );
    expect(said('cable.lan')).not.toContain('jobs start');
  });

  it('never says that no work is lost while the PC runs a job', () => {
    const s = { ...netRig('ssd1').snapshot(), phase: 'running-os' as const };
    expect(pickerFor('cable.atx', s)?.lines[0]).toMatchObject({ level: 'warn' });
  });

  it.each(['pcie', 'pcie2', 'pcie3', 'pcie4'] as const)('the lead %s has a card', (id) => {
    const s = netRig('ssd1').snapshot(),
      cables = [...s.cables.filter((c) => c.id !== id), { id, name: id, connected: true }];
    expect(pickerFor(`cable.${id}`, { ...s, cables })?.actions[0]).toMatchObject({ label: 'Switch off and unplug' });
  });
});

describe('the cords of a server', () => {
  it('the first comes out while the server runs, the last one takes it off', () => {
    const g = serverRig();
    ticks(g, 2);
    expect(card(g, 'cord:psu-bay0').button).toMatchObject({ label: 'Unplug' });
    press(g, 'cord:psu-bay0');
    ticks(g, 2);
    expect(g.powered).toBe(true);
    expect(pickerFor('cable.cord:psu-bay1', g.snapshot())?.lines[0]?.text).toContain('the server must be off');
    expect(card(g, 'cord:psu-bay1').button).toMatchObject({ label: 'Switch off and unplug' });
    press(g, 'cord:psu-bay1');
    expect([g.powered, isIn(g, 'cord:psu-bay1')]).toStrictEqual([false, false]);
  });

  it('a cord whose other supply is dead takes the server off', () => {
    const g = serverRig();
    must(
      g.board.devices.find((d) => d.slot === 'psu-bay1'),
      'second supply',
    ).burnt = true;
    ticks(g, 2);
    expect(card(g, 'cord:psu-bay0').button).toMatchObject({ label: 'Switch off and unplug' });
  });
});
