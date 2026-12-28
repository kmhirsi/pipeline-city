// The runs behind the identity tests: a scripted player on several games, and a digest of all that the game says (its save and its snapshots).
// Not a test file. A digest moves when anything the player or a save can see moves.

import { must } from '../../core/sim/must';
import * as rules from '../../features/economy/sim/economy';
import { levelDef } from '../../features/economy/sim/levels';
import { handleMessage, newHost } from '../host';
import type { FromSim, ToSim } from '../protocol';
import { Game } from './game';
import { netRig } from './testkit';

const C1 = 2_654_435_761;
const C2 = 1_597_334_677;
/** Held here: a test file's worker looks a global up slowly, and the hash takes one of these for each character. */
const { imul } = Math;

/** A 64-bit hash of all the values it was given, in order. */
class Digest {
  private a = 0xde_ad_be_ef;
  private b = 0x41_c6_ce_57;

  add(value: unknown): void {
    const text = JSON.stringify(value);
    let { a, b } = this;
    for (let i = 0; i < text.length; i++) {
      // oxlint-disable-next-line unicorn/prefer-code-point -- a hash of the units, not of the characters
      const c = text.charCodeAt(i);
      a = imul(a ^ c, C1);
      a ^= a >>> 15;
      b = imul(b ^ c, C2);
      b ^= b >>> 13;
    }
    this.a = a;
    this.b = b;
  }

  text(): string {
    return (this.a >>> 0).toString(16).padStart(8, '0') + (this.b >>> 0).toString(16).padStart(8, '0');
  }
}

const digestOf = (value: unknown): string => {
  const d = new Digest();
  d.add(value);
  return d.text();
};

/** What a player does before the tick `t`; it gives back the game to go on with (another one once a save is loaded). */
type Player = (g: Game, t: number) => Game;

const SNAP_EVERY = 10;

/** Runs `ticks` ticks and gives one line for each `every` of them: tick, money, jobs done, the digest of the save and of all snapshots so far. */
function trace(start: Game, opts: { ticks: number; every: number; play: Player }): string {
  let g = start;
  const snaps = new Digest();
  const lines: string[] = [];
  for (let t = 1; t <= opts.ticks; t++) {
    g = opts.play(g, t);
    g.advanceBaseTick();
    if (t % SNAP_EVERY === 0) {
      snaps.add(g.snapshot());
    }
    if (t % opts.every === 0) {
      lines.push(`${t} $${g.money} jobs ${g.completed} save ${digestOf(g.toSave())} snaps ${snaps.text()}`);
    }
  }
  return `\n${lines.join('\n')}\n`;
}

const reload = (g: Game, economy?: Partial<rules.EconomyConfig>): Game => {
  const file = JSON.stringify(g.toSave());
  // oxlint-disable-next-line unicorn/prefer-structured-clone -- the app stores a save as JSON: structuredClone keeps what JSON drops
  return Game.fromSave(JSON.parse(file), economy);
};

const started = (g: Game): Game => {
  g.powerButton();
  return g;
};

/** Buys a part and fits it at once if it can (the refusals are part of the run). */
function fit(g: Game, id: string): void {
  const b = g.purchase(id);
  if (b.ok && b.invId !== '') {
    g.swapInstall(b.invId);
  }
}

const plugOldest = (g: Game): void => {
  if (g.plugged && !g.powered) {
    g.powerButton();
  }
  const [key] = g.trayKeyIds();
  if (!g.plugged && key !== undefined) {
    g.plugAndBoot(key);
  }
};

const CAMPAIGN = { startMoney: rules.CAMPAIGN_START_MONEY, powerRatePerWh: rules.CAMPAIGN_POWER_RATE };

/** A campaign from the assembled starter machine with no OS: keys by hand, a few parts, a save loaded in the middle. */
export function keysRun(seed: number, ticks: number): string {
  const economy = { ...CAMPAIGN, baseDemandPerTick: rules.ECONOMY.baseDemandPerTick * 2 };
  return trace(new Game({ seed, preassembled: true, economy }), {
    ticks,
    every: ticks / 4,
    play: (g, t) => {
      plugOldest(g);
      if (t === Math.floor(ticks / 5)) {
        fit(g, 'ram0');
        fit(g, 'cooler1');
      }
      if (t % 97 === 0) {
        const [spare] = g.inventoryItems();
        g.sell(spare?.id ?? 'none');
      }
      return t === Math.floor(ticks / 2) + 3 ? reload(g, economy) : g;
    },
  });
}

/** Swaps the first OS for the second one, which can hold data for clients. */
function secondOs(g: Game): void {
  g.powerButton();
  g.uninstallOs();
  fit(g, 'ram2');
  fit(g, 'os2');
  g.powerButton();
}

interface NetEvent {
  /** Comes at this share of the run, and so many ticks after that. */
  share: number;
  after?: number;
  act: (g: Game) => void;
}

const NET_EVENTS: readonly NetEvent[] = [
  {
    share: 0.1,
    act: (g) => {
      g.setCpuClock(9);
      fit(g, 'nic1');
    },
  },
  {
    share: 0.2,
    act: (g) => {
      g.powerButton();
      g.powerButton();
    },
  },
  {
    share: 0.3,
    act: (g) => {
      g.disconnectCable('lan');
    },
  },
  {
    share: 0.3,
    after: 400,
    act: (g) => {
      g.connectCable('lan');
    },
  },
  {
    // a bill nobody can pay: the wall is cut
    share: 0.56,
    act: (g) => {
      g.money = 0;
      g.wattTicks += 1e9;
    },
  },
  {
    share: 0.7,
    act: (g) => {
      g.money += 1e7;
    },
  },
  {
    share: 0.7,
    after: 5,
    act: (g) => {
      g.powerButton();
    },
  },
];

/** A campaign at `level` with an OS and the network up: contracts, a loose cable, a hard power-off, an unpaid bill, a load in the middle. */
export function netRun(seed: number, opts: { ticks: number; level: number; cpu: string }): string {
  const { ticks, level, cpu } = opts;
  const economy: Partial<rules.EconomyConfig> = {
    powerRatePerWh: rules.CAMPAIGN_POWER_RATE,
    baseDemandPerTick: rules.ECONOMY.baseDemandPerTick,
    levelGating: false,
    caseGating: false,
  };
  const start = netRig('nvme2', {
    seed,
    isp: 'isp2',
    router: 'router2',
    cpu,
    keys: [{ template: 'cli.log' }],
    economy,
  });
  secondOs(start);
  start.clientBase = levelDef(level).threshold;
  start.lvl = level;
  return trace(start, {
    ticks,
    every: ticks / 8,
    play: (g, t) => {
      for (const o of g.contractOffers) {
        g.acceptContract(o.id);
      }
      if (g.usbFallback()) {
        plugOldest(g);
      }
      for (const e of NET_EVENTS) {
        if (t === Math.floor(ticks * e.share) + (e.after ?? 0)) {
          e.act(g);
        }
      }
      return t === Math.floor(ticks * 0.5) + 7 ? started(reload(g, economy)) : g;
    },
  });
}

/** A sandbox with the biggest machine: every class of job, a pinned level, a load in the middle. */
export function sandboxRun(seed: number, ticks: number): string {
  const g = new Game({ seed, sandbox: true, preassembled: true, maxed: true });
  g.powerButton();
  g.setLevel(14);
  return trace(g, {
    ticks,
    every: ticks / 4,
    play: (now, t) => {
      if (t === Math.floor(ticks / 4)) {
        now.spawnKey('gpu');
        now.spawnKey('cli.scan', 2);
        now.setJobClasses(['hpc']);
      }
      if (t % 40 === 0) {
        plugOldest(now);
      }
      return t === Math.floor(ticks / 2) + 3 ? started(reload(now)) : now;
    },
  });
}

/** What the host says to the page, without the wrapping of a message: the snapshots, the saves and the errors. */
function said(m: FromSim): unknown {
  if (m.type === 'snapshot') {
    return m.snapshot;
  }
  if (m.type === 'saved') {
    return m.save;
  }
  return m.type === 'error' ? m.message : m.type;
}

/** The first minutes of a new player through the worker's messages. */
export function hostRun(seed: number): string {
  const host = newHost();
  const d = new Digest();
  const send = (m: ToSim): void => {
    for (const r of handleMessage(host, m)) {
      d.add(said(r));
    }
  };
  const run = (n: number): void => {
    for (let i = 0; i < n; i++) {
      must(host.game, 'the game').advanceBaseTick();
    }
    send({ type: 'viewCore', core: 0 });
  };
  send({ type: 'init', seed });
  must(host.business, 'the business').memoryViews = Infinity; // (the bytes of the memory count too)
  for (const invId of ['inv1', 'inv5', 'inv2', 'inv3', 'inv4', 'inv9']) {
    send({ type: 'install', invId });
  }
  for (const cable of ['atx', 'cpu', 'cpufan', 'video', 'pcmains', 'fan:front0', 'fan:front1']) {
    send({ type: 'connectCable', cable });
  }
  send({ type: 'plugKey', keyId: 1 });
  run(120);
  send({ type: 'step', cycles: 50 });
  send({ type: 'stepTick' });
  run(200);
  send({ type: 'purchase', id: 'ram0' });
  send({ type: 'purchase', id: 'cooler1' });
  send({ type: 'plugKey', keyId: 2 });
  run(150);
  send({ type: 'declineKey', keyId: 3 });
  send({ type: 'spawnKey', template: 'cli' });
  send({ type: 'requestSave' });
  run(50);
  return `$${must(host.game, 'the game').money} ${d.text()}`;
}
