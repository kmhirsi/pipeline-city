// A server as a machine of the business: it starts, serves, and goes on with a part less (serverFeed.ts, thermalStep.ts, serverAir.ts, serverBoot.ts).
import { assert, describe, expect, it } from 'vitest';
import { machineAlerts } from '../../features/board/sim/alerts/alerts';
import type { Game } from './game';
import { bareServer, fit, fitServer, serverRig, ticks } from './server.testkit';

const device = (g: Game, slot: string): Game['board']['devices'][number] => {
  const d = g.board.devices.find((x) => x.slot === slot);
  assert.exists(d, slot);
  return d;
};
/** How hot the processor gets at full load with this many fans. */
const busyC = (fans: number): number => {
  const g = bareServer();
  fitServer(g, ['cpus1', 'heats1', 'psus1', 'ram3', ...Array.from({ length: fans }, () => 'fan80s')]);
  const loads = { cpu: 1, ram: 1, display: 0, gpu: 0, npu: 0, storage: 0, nic: 0 };
  for (let i = 0; i < 400; i++) {
    g.thermal.step(g.board, { loads, powered: true, fans: g.fanPower() });
  }
  const st = g.thermal.state(device(g, 'socket-s0').id);
  assert.exists(st);
  return st.tempC;
};
/** Why it does not start. */
const why = (g: Game): string | null => {
  const s = g.snapshot();
  return s.noPowerReason ?? s.postBlocker;
};
const alertIds = (g: Game): string[] => machineAlerts(g.snapshot()).map((a) => a.id);

describe('the start of a server', () => {
  it('says what is missing, one thing after the other', () => {
    const g = bareServer();
    const said = [why(g)];
    for (const spec of ['psus1', 'cpus1', 'heats1', 'fan80s', 'ram3']) {
      fit(g, spec);
      said.push(why(g));
    }
    expect(said).toStrictEqual([
      'no power supply in the bays',
      'no processor installed',
      'a processor has no heatsink on it',
      'no fan turns in the fan wall',
      'no working RAM installed',
      null,
    ]);
  });

  it('has the alerts of a server, not of a PC', () => {
    const g = bareServer();
    expect(alertIds(g)).toStrictEqual(['no-psu', 'no-cpu', 'no-fans', 'no-ram', 'lan-out']);
    expect(
      machineAlerts(g.snapshot())
        .map((a) => `${a.title} ${a.text} ${a.fix}`)
        .join(' '),
    ).not.toMatch(/\bPC\b/u);
  });

  it('says that the server stopped, not a PC', () => {
    const s = { ...serverRig().snapshot(), phase: 'error' as const, phaseReason: 'kernel panic' };
    expect(machineAlerts(s)[0]).toMatchObject({ title: 'The server stopped', text: 'Kernel panic.' });
  });

  it('needs a cord that is in', () => {
    const g = bareServer();
    fit(g, 'psus1');
    g.disconnectCable('cord:psu-bay0');
    expect(g.snapshot().noPowerReason).toBe('no good power supply has its cord in');
    expect(g.powerButton().ok).toBe(false);
  });

  it('boots from its drive bay and gets its link', () => {
    const g = serverRig();
    expect(g.currentPhase()).toBe('idle-os');
    expect(g.os?.spec.id).toBe('os3');
    expect(alertIds(g)).toStrictEqual([]);
  });
});

describe('the supplies of a server', () => {
  it('share the load', () => {
    const g = serverRig();
    const { totalW, budgetW, supplies } = g.thermal.power;
    expect(budgetW).toBe(1000);
    expect(supplies?.map((s) => [s.slot, s.ok, Math.abs(s.loadW - totalW / 2) < 1e-6])).toStrictEqual([
      ['psu-bay0', true, true],
      ['psu-bay1', true, true],
    ]);
  });

  it('one that dies leaves the whole load to the other, and the server goes on', () => {
    const g = serverRig();
    device(g, 'psu-bay0').burnt = true;
    ticks(g, 20);
    expect(g.powered).toBe(true);
    const { totalW, budgetW, supplies } = g.thermal.power;
    expect(budgetW).toBe(500);
    expect(supplies?.map((s) => s.loadW)).toStrictEqual([0, totalW]);
    expect(alertIds(g)).toContain('burnt');
  });

  it('a cord that is pulled takes one supply out; the last one takes the server down', () => {
    const g = serverRig();
    expect(g.disconnectCable('cord:psu-bay0').ok).toBe(true);
    ticks(g, 5);
    expect(g.powered).toBe(true);
    expect(alertIds(g)).toContain('cord-out');
    g.disconnectCable('cord:psu-bay1');
    ticks(g, 1);
    expect(g.powered).toBe(false);
    expect(g.log.some((e) => e.text.includes('no supply of the server'))).toBe(true);
  });

  it('the last one that burns takes the server down', () => {
    const g = serverRig();
    device(g, 'psu-bay0').burnt = true;
    device(g, 'psu-bay1').burnt = true;
    ticks(g, 1);
    expect(g.powered).toBe(false);
    expect(g.powerButton().ok).toBe(false);
  });

  it('come out and go in while it runs', () => {
    const g = serverRig();
    expect(g.uninstall(device(g, 'psu-bay1').id).ok).toBe(true);
    ticks(g, 3);
    expect(g.powered).toBe(true);
    fit(g, 'psus2');
    ticks(g, 3);
    expect(g.thermal.power.budgetW).toBe(1500);
    expect(g.uninstall(device(g, 'socket-s0').id).ok).toBe(false);
  });

  it('while it runs the shelf offers its supplies, fans and drives, and says why the rest must wait', () => {
    const g = serverRig(),
      specs = ['psus1', 'fan80s', 'ssd1', 'ram3', 'cpus1'];
    g.inventory.push(...specs.map((spec) => ({ id: `shelf-${spec}`, spec })));
    const { inventory } = g.snapshot(),
      of = specs.map((spec) => inventory.find((i) => i.id === `shelf-${spec}`));
    expect(of.map((i) => i?.installable)).toStrictEqual([true, true, true, false, false]);
    expect(of[3]?.reason).toMatch(/switch the server off first/u);
    g.powerButton();
    expect(g.snapshot().inventory.find((i) => i.id === 'shelf-ram3')?.installable).toBe(true);
  });
});

describe('what the model of a server reads', () => {
  it('names its board and each part by its slot, and the leads that are out', () => {
    const g = serverRig();
    expect(g.machineSummary().rack).toBeUndefined();
    g.biz.site.racks.place('half');
    g.biz.site.racks.add({ kind: 'server', machine: g.id }, { rack: 'half' });
    g.uninstall(device(g, 'fan-bay4').id);
    g.disconnectCable('cord:psu-bay1');
    const { rack } = g.machineSummary();
    expect(rack?.parts?.split(' ')).toContain('socket-s0=cpus1');
    expect(rack?.parts).not.toContain('fan-bay4');
    expect(rack?.parts).toMatch(/^board=4 /u);
    expect(rack?.loose).toStrictEqual(['psu-bay1']);
    g.disconnectCable('lan');
    expect(g.machineSummary().rack?.loose).toStrictEqual(['psu-bay1', 'lan']);
  });
});

describe('the air of a server', () => {
  it('with a dead fan the others turn faster and the processor stays under its limit', () => {
    const g = serverRig();
    device(g, 'fan-bay2').burnt = true;
    ticks(g, 200);
    expect(g.powered).toBe(true);
    expect(g.thermal.state(device(g, 'socket-s0').id)?.throttle).toBe(1);
  });

  it('with one fan of five a busy processor gets hotter than with all', () => {
    const [all, one] = [busyC(5), busyC(1)];
    expect(all).toBeLessThan(80);
    expect(one).toBeGreaterThan(all + 8);
  });
});

describe('two processors', () => {
  it('one that burns out restarts the server, and it runs on the other one', () => {
    const g = bareServer();
    fitServer(g, [
      'cpus1',
      'cpus1',
      'heats1',
      'heats1',
      'psus1',
      'psus1',
      'ram3',
      'ram3',
      'ssd1',
      'os3',
      'fan80s',
      'fan80s',
    ]);
    ticks(g, 60);
    device(g, 'socket-s0').burnt = true;
    ticks(g, 200);
    expect(g.powered).toBe(true);
    expect(g.postError).toBeNull();
    expect(g.currentPhase()).toBe('idle-os');
  });
});
