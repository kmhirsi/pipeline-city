import { describe, expect, it } from 'vitest';
import { boardSnap, dev, snap } from '@/core/ui/testdata';
import { Game } from '@/worker/game/game';
import { deviceSpec } from '../board';
import { plugCables, START_KEYS, startGame } from '../buildpreset';
import { checkCompat } from '../compat';
import { firstStepOnly, machineAlerts } from './alerts';
import { heatAlerts } from './heat';
import { alertKey, newAlerts, standing } from './track';

/** Returns `value`, or fails the test with a clear message when it is missing. */
function must<T>(value: T): NonNullable<T> {
  if (value === undefined || value === null) {
    throw new Error('expected a value, got nothing');
  }
  return value;
}

/** A Build my PC game: a case, a board and `parts` (`spec` or `spec@socket`), bought free and fitted, every cable plugged. */
function rig(parts: string[], caseId = 'case1', boardId = 'board1'): Game {
  const g = new Game({ seed: 1, sandbox: true, preassembled: false, looseFit: true });
  for (const part of [caseId, boardId, ...parts]) {
    const [id, slot] = part.split('@');
    const b = g.purchase(must(id));
    if (!b.ok || !g.install(b.invId, slot).ok) {
      throw new Error(`${part} did not go in`);
    }
  }
  plugCables(g);
  return g;
}
/** Buys `id` and returns its inventory id; fails the test when the purchase is refused. */
function buy(g: Game, id: string): string {
  const r = g.purchase(id);
  if (!r.ok) {
    throw new Error(`purchase ${id}: ${r.reason}`);
  }
  return r.invId;
}

const alerts = (g: Game) => machineAlerts(g.snapshot());
const ids = (g: Game) => alerts(g).map((a) => a.id);
const full = (loose = false) =>
  new Game({ seed: 1, sandbox: true, preassembled: true, maxed: true, ...(loose ? { looseFit: true } : {}) });
const partOf = (g: Game, kind: string) => must(g.board.devices.find((d) => deviceSpec(d).kind === kind)).id;
/** What stands at an alert's place, in words the tests can name: the kind and the socket of a device, else the id. */
function placeOf(g: Game, at: string | null): string {
  const d = g.board.devices.find((x) => x.id === at);
  return d ? `${deviceSpec(d).kind} ${d.slot}` : String(at);
}
/** A machine that runs, and what is wrong with it apart from the parts it does not have. */
const run = (o: Parameters<typeof snap>[0]) =>
  machineAlerts(snap({ phase: 'running', powered: true, ...o })).filter((a) => !a.unfinished);

describe('a sound machine', () => {
  it.each(START_KEYS)('every start of Build my PC has nothing to warn about (%s)', async (key) => {
    const { game, shown } = await startGame(key);
    expect(machineAlerts(game.snapshot(), shown)).toStrictEqual([]);
  });

  it('the full rig of the sandbox game has nothing to warn about', () => {
    expect(alerts(full())).toStrictEqual([]);
  });

  it('has nothing to judge on a bare case or an empty stage', () => {
    const s = rig(['psu0']).snapshot();
    expect(machineAlerts(s, 'case')).toStrictEqual([]);
    expect(machineAlerts(s, 'nothing')).toStrictEqual([]);
  });
});

describe('an old memory stick beside a better one', () => {
  it('says how much it slows the PC, at the old stick', () => {
    const g = rig(['cpu1', 'ram1@dimm0', 'ram0@dimm1']);
    const [a, ...rest] = alerts(g).filter((x) => x.id === 'slow-stick');
    expect(rest).toStrictEqual([]);
    expect(must(a)).toMatchObject({ level: 'warn', unfinished: false, fix: 'Turn the PC off and take SDRAM 16K out.' });
    expect(must(a).text).toContain('SDRAM 16K takes 33 times as long as DDR2 32K');
    expect(placeOf(g, must(a).at)).toBe('ram dimm1');
  });

  it.each([[['ram0']], [['ram0', 'ram0']], [['ram1', 'ram1b']], [['ram1', 'ram5']]])(
    'says nothing for %j',
    (sticks) => {
      expect(ids(rig(['cpu1', ...sticks]))).not.toContain('slow-stick');
    },
  );
});

describe('a network card beside the jack of the board', () => {
  it('says that the card does nothing while the cable is in the slower jack', () => {
    const g = full(),
      nic = partOf(g, 'nic');
    expect(ids(g)).not.toContain('card-unused');
    g.disconnectCable('lan');
    expect(ids(g)).not.toContain('card-unused'); // (`lan-out` says enough)
    g.connectCable('lan', 'board');
    expect(alerts(g).find((a) => a.id === 'card-unused')).toMatchObject({ level: 'warn', at: nic, unfinished: false });
    g.disconnectCable('lan');
    g.connectCable('lan'); // no jack named: the fastest one
    expect([g.lan, ids(g).includes('card-unused')]).toStrictEqual([nic, false]);
  });
});

describe('a cable that is out', () => {
  it.each([
    { cable: 'atx', id: 'atx-out', level: 'bad', at: 'seat.atx' },
    { cable: 'cpu', id: 'cpu-power-out', level: 'bad', at: 'seat.cpu' },
    { cable: 'pcmains', id: 'mains-out', level: 'bad', at: 'psu atx-plus0' },
    { cable: 'cpufan', id: 'pump-out', level: 'bad', at: 'cpu cpu0' },
    { cable: 'vrmfan', id: 'fan-out', level: 'warn', at: 'fan vrm-sink0.fan0' },
    { cable: 'ramfan', id: 'fan-out', level: 'warn', at: 'fan ram-sink0.fan0' },
    { cable: 'sysfan', id: 'fan-out', level: 'warn', at: 'seat.sysfan' },
    { cable: 'fan:front0', id: 'fan-out', level: 'warn', at: 'fan front0' },
    { cable: 'fan:rear', id: 'fan-out', level: 'warn', at: 'fan rear' },
    { cable: 'video', id: 'video-out', level: 'warn', at: 'seat.video' },
    { cable: 'lan', id: 'lan-out', level: 'warn', at: 'seat.lan' },
  ])('$cable: $id, $level, at its place', ({ cable, id, level, at }) => {
    const g = full();
    expect(g.disconnectCable(cable).ok).toBe(true);
    const a = must(alerts(g).find((x) => x.id === id));
    expect(a).toMatchObject({ level, unfinished: true });
    expect(a.title).toMatch(/not plugged in$/u);
    expect(a.fix).not.toBe('');
    expect(placeOf(g, a.at)).toBe(at);
  });

  it('each fan has its own alert at its own fan', () => {
    const g = full();
    for (const c of ['fan:front0', 'fan:front1', 'fan:rear']) {
      g.disconnectCable(c);
    }
    const out = alerts(g).filter((a) => a.id === 'fan-out');
    expect(new Set(out.map((a) => a.at)).size).toBe(3);
  });

  it('the fan of a plain cooler is amber: only a pump stops the start', () => {
    const g = rig(['psu3', 'cpu4', 'cooler1', 'ram2', 'fan120@cooler0.fan0'], 'case2', 'board2');
    g.disconnectCable('cpufan');
    expect(alerts(g)).toContainEqual(
      expect.objectContaining({ id: 'fan-out', level: 'warn', title: 'CPU fan not plugged in' }),
    );
    expect(ids(g)).not.toContain('pump-out');
  });

  it('a fan or a cable of a part that is not fitted is no alert', () => {
    const g = full();
    for (const d of g.board.devices.filter((x) => deviceSpec(x).kind === 'fan')) {
      g.uninstall(d.id);
    }
    expect(alerts(g).filter((a) => a.id === 'fan-out')).toStrictEqual([]);
  });

  it('a card with its lead out names the card', () => {
    const g = rig(['psu4', 'cpu4', 'cooler1', 'ram2', 'gpu2@pcie0'], 'case3', 'board3'),
      lead = must(g.snapshot().cables.find((c) => c.id.startsWith('pcie'))).id;
    g.disconnectCable(lead);
    expect(alerts(g).find((a) => a.id === 'leads-out')).toMatchObject({
      level: 'bad',
      part: partOf(g, 'gpu'),
      at: `seat.${lead}`,
    });
  });
});

describe('both modes', () => {
  it('give the same alerts for the same machine: the game (strict rules) and Build my PC (any part that fits)', () => {
    const [game, build] = [full(), full(true)];
    const steps = [
      (g: Game) => g.disconnectCable('atx'),
      (g: Game) => g.disconnectCable('fan:front1'),
      (g: Game) => g.disconnectCable('sysfan'),
      (g: Game) => g.disconnectCable('video'),
      (g: Game) => g.uninstall(partOf(g, 'cooler')),
      (g: Game) => g.uninstall(partOf(g, 'psu')),
    ];
    let most = 0;
    for (const step of steps) {
      step(game);
      step(build);
      const said = alerts(game);
      expect(alerts(build)).toStrictEqual(said);
      most = Math.max(most, said.length);
    }
    expect(most).toBeGreaterThan(4);
  });
});

describe('the supply and the leads', () => {
  it('a supply a little too small is amber: the machine slows down', () => {
    const g = rig(['psu0', 'cpu2', 'cooler0', 'ram2']);
    const a = must(alerts(g).find((x) => x.id === 'psu-brownout'));
    expect(a).toMatchObject({ level: 'warn', title: 'Supply too small', part: partOf(g, 'psu') });
    expect(a.text).toMatch(/gives 40 W.*% of its speed/u);
  });

  it('a supply far too small is red: it trips', () => {
    const g = rig(['psu0', 'cpu2', 'cooler0', 'ram2', 'gpu1']);
    expect(alerts(g)[0]).toMatchObject({ id: 'psu-trip', level: 'bad', title: 'Supply trips' });
  });

  it('a card the supply has no lead for is red, and said once', () => {
    const g = rig(['psu1', 'cpu1', 'cooler0', 'ram0', 'gpu2@pcie0']);
    const a = alerts(g).filter((x) => ['pcie-leads', 'leads-out'].includes(x.id));
    expect(a).toMatchObject([{ id: 'pcie-leads', level: 'bad', title: 'Card has no power lead' }]);
  });
});

describe('what is missing', () => {
  // (a cooler does not stand without its CPU)
  it.each([
    { wants: 'cpu', at: 'cpu0', has: ['psu1', 'ram0'] },
    { wants: 'cooler', at: 'cooler0', has: ['psu1', 'cpu1', 'ram0'] },
    { wants: 'ram', at: 'dimm0', has: ['psu1', 'cpu1', 'cooler0'] },
    { wants: 'psu', at: 'psu', has: ['cpu1', 'cooler0', 'ram0'] },
  ])('no $wants: red, at the empty socket', ({ wants, at, has }) => {
    expect(alerts(rig(has)).find((a) => a.id === `no-${wants}`)).toMatchObject({ level: 'bad', part: null, at, wants });
  });

  it('shows one step at a time to a player who builds with the tutorial', () => {
    const g = rig(['psu1']);
    expect(alerts(g).filter((a) => a.unfinished).length).toBeGreaterThan(1);
    expect(firstStepOnly(alerts(g)).filter((a) => a.unfinished)).toHaveLength(1);
  });
});

describe('the heat, from the thermal model', () => {
  it('a hot CPU throttles (amber) and names the part', () => {
    // a plain heatsink and no case fans: the chip settles past its throttle point
    const g = rig(['psu1', 'cpu2', 'cooler0', 'ram1']);
    const hot = alerts(g).find((a) => a.id.startsWith('hot-'));
    expect(hot).toBeDefined();
    expect(must(hot).part).toBe(partOf(g, 'cpu'));
    expect(must(hot).text).toMatch(/at full load/u);
  });

  it('a part that would burn is red, and the run burns a copy: the real board is left as it was', () => {
    // a liquid loop with no radiator cannot give its heat away
    const g = rig(['psu4', 'cpu4w', 'cooler2', 'ram5'], 'case3', 'board3');
    const before = JSON.stringify(g.board);
    expect(alerts(g).find((x) => x.id === 'hot-burn')).toMatchObject({
      level: 'bad',
      title: 'CPU burns out',
      part: partOf(g, 'cpu'),
    });
    expect(JSON.stringify(g.board)).toBe(before);
    expect(g.board.devices.some((d) => d.burnt === true)).toBe(false);
  });

  it('the radiator that was missing clears it', () => {
    const fans = ['fan140x@top0', 'fan140x@top1', 'fan140x@front0', 'fan140x@rear'],
      g = rig(['psu4', 'cpu4w', 'cooler2', 'rad3@rad-top', 'ram5', ...fans], 'case3', 'board3');
    expect(ids(g).filter((id) => id.startsWith('hot-'))).toStrictEqual([]);
  });

  it('stands in for the static cooling check: it ignores the case fans, the model does not', () => {
    // a 80 W processor on a tower heatsink, with the case fans all round: the static check says it makes errors; the machine only slows a little
    const fans = ['front0', 'front1', 'front2', 'top0', 'top1', 'rear'].map((m) => `fan120@${m}`),
      g = rig(['psu3', 'cpu4', 'cooler1', 'ram2', ...fans], 'case2', 'board2');
    expect(checkCompat(g.board).find((i) => i.id === 'cpu-cooling')).toMatchObject({ severity: 'error' });
    expect(ids(g)).not.toContain('cpu-cooling');
    expect(ids(g)).not.toContain('hot-errors');
  });

  it('a machine with no working supply does not run, so it has no heat to judge', () => {
    const g = rig(['cpu2', 'cooler0', 'ram1']);
    expect(heatAlerts(g.board, g.fanPower())).toStrictEqual([]);
  });

  it('a pump that is out is one alert, not a CPU that burns too', () => {
    const g = full();
    g.disconnectCable('cpufan');
    expect(ids(g)).toStrictEqual(['pump-out']);
  });
});

describe('a machine that runs', () => {
  it('names a hot part with its numbers and the fix', () => {
    const [a] = run({ devices: [dev({ id: 'c', kind: 'cpu', tempC: 94.2, throttle: 0.8 })] });
    expect(a).toMatchObject({ id: 'hot-throttle', level: 'warn', part: 'c', at: 'c' });
    expect(a?.text).toMatch(/94 °C and slows down to 80% of its speed/u);
    expect(a?.fix).toMatch(/cooler/u);
  });

  it('a drive is full of files, never of the jobs that wait on it', () => {
    const [drive] = must(full().snapshot().storage),
      KIB = 1024,
      held = (spoolKiB: number) =>
        run({
          storage: [
            {
              ...must(drive),
              capacityBytes: 128 * KIB,
              usedBytes: 124 * KIB,
              fs: { ...must(drive).fs, byKind: { os: 0, spool: spoolKiB * 4, program: 0, dataset: 0, meta: 0 } },
            },
          ],
        }).map((a) => a.id);
    expect(held(28)).not.toContain('drive-full');
    expect(held(0)).toContain('drive-full');
  });

  it('puts the bad ones first', () => {
    const list = run({
      devices: [dev({ id: 'a', kind: 'cpu', throttle: 0.9 }), dev({ id: 'b', kind: 'ram', burnt: true })],
      health: [{ level: 'warn', text: 'only 3 free frames: a new program may have to wait' }],
    });
    expect(list.map((a) => a.id)).toStrictEqual(['burnt', 'hot-throttle', 'memory-full']);
  });

  it('does not count the history of the session or a check that passes', () => {
    const health = [
      { level: 'warn' as const, text: '2 jobs killed by the OS this session' },
      { level: 'warn' as const, text: '1 bit flip in memory (no ECC)' },
      { level: 'ok' as const, text: '4 of 100 frames in use' },
    ];
    expect(run({ health })).toStrictEqual([]);
  });

  it('warns about the regulator that holds the processor back', () => {
    expect(run({ board: boardSnap({ vrm: { throttle: 0.9 } }) })).toMatchObject([
      { id: 'vrm-hot-throttle', at: 'vrm' },
    ]);
  });
});

const keyOf = (g: Game, id: string) => alertKey(must(alerts(g).find((x) => x.id === id)), g.board);

describe('alertKey', () => {
  it('is the same for the same problem on the same part, whatever id the part has: a part that came out and went back is not news', () => {
    const g = rig(['psu0', 'cpu2', 'cooler0', 'ram2']);
    const was = keyOf(g, 'psu-brownout'),
      psu = partOf(g, 'psu');
    g.uninstall(psu);
    expect(g.install(buy(g, 'psu0')).ok).toBe(true);
    plugCables(g);
    expect(keyOf(g, 'psu-brownout')).toBe(was);
    expect(partOf(g, 'psu')).not.toBe(psu);
  });

  it('is one key for a supply that sags and a supply that trips: it is one problem in two degrees', () => {
    const sag = rig(['psu0', 'cpu2', 'cooler0', 'ram2']),
      trip = rig(['psu0', 'cpu2', 'cooler0', 'ram2', 'gpu1']);
    expect(keyOf(sag, 'psu-brownout')).toBe(keyOf(trip, 'psu-trip'));
  });
});

/** What the machine says about itself after the change, against what it had before it. */
const news = (before: Game, after: Game) =>
  newAlerts(alerts(after), after.board, standing(alerts(before), before.board)).map((a) => a.id);

describe('what is news after a change', () => {
  it('a problem the machine did not have is news', () => {
    const sound = rig(['psu1', 'cpu2', 'cooler0', 'ram2', 'fan92@front0']);
    const small = rig(['psu0', 'cpu2', 'cooler0', 'ram2', 'fan92@front0']);
    expect(news(sound, small)).toContain('psu-brownout');
  });

  it('a problem it had and still has is not news, with other numbers or not', () => {
    const a = rig(['psu0', 'cpu2', 'cooler0', 'ram2']),
      b = rig(['psu0', 'cpu2', 'cooler0', 'ram2', 'hdd0@sata0']);
    expect(ids(a)).toContain('psu-brownout');
    expect(news(a, a)).toStrictEqual([]);
    expect(news(a, b).filter((id) => id === 'psu-brownout')).toStrictEqual([]);
  });

  it('a problem that got worse is news: a sag that became a trip', () => {
    const sag = rig(['psu0', 'cpu2', 'cooler0', 'ram2']),
      trip = rig(['psu0', 'cpu2', 'cooler0', 'ram2', 'gpu1']);
    expect(news(sag, trip)).toContain('psu-trip');
  });

  it('a problem that only eased is not news: a trip that became a sag', () => {
    const sag = rig(['psu0', 'cpu2', 'cooler0', 'ram2']),
      trip = rig(['psu0', 'cpu2', 'cooler0', 'ram2', 'gpu1']);
    // (a machine that is off has no heat to judge: when it runs again, the heat it makes is news of its own)
    expect(news(trip, sag).filter((id) => id.startsWith('psu'))).toStrictEqual([]);
  });

  it('a missing part or a loose cable is the build in progress: never news', () => {
    const g = rig(['psu1', 'cpu2', 'cooler0', 'ram2']);
    g.uninstall(partOf(g, 'cooler'));
    g.disconnectCable('atx');
    expect(ids(g)).toStrictEqual(expect.arrayContaining(['no-cooler', 'atx-out']));
    expect(newAlerts(alerts(g), g.board, new Map())).toStrictEqual([]);
  });

  it('the worst news comes first', () => {
    const bare = rig(['psu1', 'cpu1', 'cooler0', 'ram0']),
      card = rig(['psu1', 'cpu1', 'cooler0', 'ram0', 'gpu2@pcie0']);
    const list = newAlerts(alerts(card), card.board, standing(alerts(bare), bare.board));
    expect(list[0]).toMatchObject({ id: 'pcie-leads', level: 'bad' });
  });
});
