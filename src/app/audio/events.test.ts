// Ticket #53: every log note plays its cue (events.ts). Covers: the ordered rules (first match wins); the
// new-notes tracker (first snapshot, reset, tick going back); and a guard that scans the sim's log-note call
// sites. A new or reworded note fails the guard until its row is added here with its cue (ADR-0002).
// The guard reads source text only (like src/architecture.test.ts).
// @ts-expect-error -- no @types/node in this project: the import is untyped (tests only)
import * as fsMod from 'node:fs';
// @ts-expect-error -- no @types/node in this project: the import is untyped (tests only)
import * as urlMod from 'node:url';
import { assert, describe, expect, it } from 'vitest';
import { MIX } from './mixTokens';
import { cueForNote, createNoteTracker } from './events';
import type { GameEvent } from '../../worker/game/types';

interface DirEntry {
  name: string;
  isDirectory: () => boolean;
}

interface NodeFs {
  readFileSync: (path: string, encoding: 'utf8') => string;
  readdirSync: (path: string, options: { withFileTypes: true }) => DirEntry[];
}

interface NodeUrl {
  fileURLToPath: (url: URL) => string;
}
const isNodeUrl = (mod: unknown): mod is NodeUrl => typeof mod === 'object' && mod !== null && 'fileURLToPath' in mod;
const isNodeFs = (mod: unknown): mod is NodeFs => typeof mod === 'object' && mod !== null && 'readFileSync' in mod;
assert(isNodeUrl(urlMod), 'node:url loads');
assert(isNodeFs(fsMod), 'node:fs loads');
const nodeUrl = urlMod;

const note = (tick: number, kind: string, text: string): GameEvent => ({ tick, kind, text });

describe('cueForNote: the ordered rules, first match wins', () => {
  it('the rule table has 35 rules', () => {
    expect(MIX.logRules).toHaveLength(35);
  });

  it.each([
    ['install', 'Cache will be swapped in as soon as the job is done', 'swap_queued'],
    ['install', 'a queued swap was dropped: it no longer fits', 'swap_cancelled'],
    ['install', 'queued install cancelled', 'swap_cancelled'],
    ['install', 'Cache came off: its spot is gone', 'uninstall'],
    ['install', 'Cache removed', 'uninstall'],
    ['install', 'Board installed', 'install'],
    ['install', 'Webcam placed next to the monitor', 'install'],
    ['install', 'Paged OS 2.0 installed on Drive', 'os_install'],
    ['install', 'Paged OS 2.0 removed', 'os_remove'],
    ['install', 'Disk formatted', 'os_install'],
    ['cable', 'Ethernet cable came unplugged', null],
    ['cable', 'Ethernet cable disconnected', null],
    ['cable', 'USB cable connected', null],
    ['power', 'powered on', 'power_on'],
    ['power', 'the power company reconnected the wall (press power to start)', 'wall_on'],
    ['power', 'powered off', 'power_off'],
    ['key', 'key 3 refused: needs CPU', 'key_refused'],
    ['key', 'key 3 pulled before the job finished', 'key_refused'],
    ['key', 'key 3 plugged in', null],
    ['key', 'your first client told two friends: new keys are on the desk', 'new_clients'],
    ['job', 'key 3 holds its result: 42', 'job_fulfilled'],
    ['payout', 'key 3 paid: $120 (late)', 'payout_late'],
    ['payout', 'key 3 paid: $120', 'payout'],
    ['drop', 'tray full: a client gave up', 'client_drop'],
    ['expire', 'a client took back job 4 (video): the machine cannot run it', 'job_expired'],
    ['decline', 'declined job 5', 'job_declined'],
    ['ecc', 'ECC corrected a flipped bit at 0x1f', 'ecc'],
    ['fault', 'the machine crashed and rebooted', 'fault_crash'],
    ['fault', 'the VRM burnt out: board dead: replace the board', 'fault_hard'],
    ['fault', 'POST failed: no memory', 'fault_soft'],
    ['purchase', 'sold Cache for $40', 'sell'],
    ['purchase', 'bought Cache for $40', 'purchase'],
    ['bill', 'paid the power bill: $12', 'bill_paid'],
    ['bill', 'power bill: $12 for 3.4 Wh', 'bill_issued'],
    ['contract', 'Acme: Backup accepted on drive A', 'contract_accepted'],
    ['contract', 'Acme: Backup ended', 'contract_ended'],
    ['net', 'the USB keys left behind are retired: they no longer hold reputation', null],
    ['sandbox', 'tray cleared (3 keys)', null],
  ])('%s "%s" plays %s', (kind, text, cue) => {
    expect(cueForNote({ kind, text })).toBe(cue);
  });

  it('a removal that also says "installed" is an uninstall (removed comes first)', () => {
    expect(cueForNote({ kind: 'install', text: 'Cache removed, Board installed' })).toBe('uninstall');
  });

  it('a late payout is payout_late only when the note ends in "(late)"', () => {
    expect(cueForNote({ kind: 'payout', text: 'key 3 paid: (late) $120' })).toBe('payout');
  });

  it('a link-up note plays no cue (null); the other net notes play none too: the screen shows them', () => {
    expect(cueForNote({ kind: 'net', text: 'link up: 100 Mbit down, 20 up (limited by the modem)' })).toBeNull();
    expect(cueForNote({ kind: 'net', text: 'download #07 failed: the machine did not answer' })).toBeNull();
  });

  it('a level note plays nothing: the level kind has no cue yet (ticket "level-up stinger")', () => {
    expect(cueForNote({ kind: 'level', text: 'Level 2: Desk' })).toBeNull();
  });

  it('a kind with no rule plays nothing', () => {
    expect(cueForNote({ kind: 'nonsense', text: 'anything' })).toBeNull();
  });
});

describe('createNoteTracker: only unseen notes play', () => {
  it('the first snapshot marks the log and returns nothing, even with notes in it', () => {
    const t = createNoteTracker();
    expect(t.fresh([note(1, 'payout', 'key 1 paid: $120'), note(2, 'install', 'Board installed')])).toStrictEqual([]);
  });

  it('a later snapshot returns only the notes added since the last one', () => {
    const t = createNoteTracker();
    const a = note(1, 'payout', 'key 1 paid: $120');
    const b = note(2, 'install', 'Board installed');
    t.fresh([a]);
    expect(t.fresh([a, b])).toStrictEqual([b]);
    expect(t.fresh([a, b])).toStrictEqual([]);
  });

  it('a burst of three notes at one tick: only the unseen ones are returned, in log order', () => {
    const t = createNoteTracker();
    const a = note(5, 'install', 'Board installed');
    const b = note(5, 'cable', 'USB cable connected');
    const c = note(5, 'payout', 'key 3 paid: $120');
    t.fresh([a]);
    expect(t.fresh([a, b, c])).toStrictEqual([b, c]);
  });

  it('reset: the next snapshot marks the log and plays nothing; later new notes play', () => {
    const t = createNoteTracker();
    const a = note(1, 'payout', 'key 1 paid: $120');
    const b = note(2, 'install', 'Board installed');
    const c = note(3, 'cable', 'USB cable connected');
    t.fresh([a]);
    t.reset();
    expect(t.fresh([a, b])).toStrictEqual([]);
    expect(t.fresh([a, b, c])).toStrictEqual([c]);
  });

  it('a tick that moves backwards (a loaded save) marks the log and plays nothing', () => {
    const t = createNoteTracker();
    const old = note(10, 'payout', 'key 1 paid: $120');
    const loaded = note(3, 'install', 'Board installed');
    const next = note(4, 'cable', 'USB cable connected');
    t.fresh([old]);
    expect(t.fresh([loaded])).toStrictEqual([]);
    expect(t.fresh([loaded, next])).toStrictEqual([next]);
  });
});

// ---- Guard: every log-note call site in the sim has a cue (ADR-0002) ----

const fs = fsMod;
const SRC: string = nodeUrl.fileURLToPath(new URL('../../', import.meta.url)); // src/

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = `${dir}${e.name}`;
    if (e.isDirectory()) {
      walk(`${p}/`, out);
    } else if (e.name.endsWith('.ts') && !e.name.endsWith('.test.ts')) {
      out.push(p);
    }
  }
  return out;
}

/** Index of the closing quote of the string or template that starts at `i`. */
function endOf(src: string, i: number, q: string): number {
  for (let k = i + 1; k < src.length; k++) {
    if (src[k] === '\\') {
      k++;
    } else if (src[k] === q) {
      return k;
    }
  }
  return src.length;
}

/**
 * The `.note(` calls of one file. A call whose first argument is a string literal is a log note: its kind, and
 * its text argument with each `${...}` cut to `{}` and the quotes dropped. Any other first argument is `other`.
 */
function callSites(src: string): { notes: { kind: string; text: string }[]; other: number } {
  const notes: { kind: string; text: string }[] = [];
  let other = 0;
  for (const m of src.matchAll(/\.note\(/gu)) {
    let i = m.index + m[0].length;
    while (/\s/u.test(src[i] ?? '')) {
      i++;
    }
    const quote = src[i];
    assert.exists(quote);
    if (quote !== '"' && quote !== "'") {
      other++;
      continue;
    }
    const kindEnd = endOf(src, i, quote);
    const kind = src.slice(i + 1, kindEnd);
    i = src.indexOf(',', kindEnd) + 1;
    while (/\s/u.test(src[i] ?? '')) {
      i++;
    }
    let depth = 0;
    let j = i;
    for (; j < src.length; j++) {
      const c = src[j];
      assert.exists(c);
      if (c === '"' || c === "'") {
        j = endOf(src, j, c);
      } else if (c === '`') {
        j = endOf(src, j, '`');
      } else if ('([{'.includes(c)) {
        depth++;
      } else if (')]}'.includes(c)) {
        if (depth === 0) {
          break;
        }
        depth--;
      } else if (c === ',' && depth === 0) {
        break;
      }
    }
    // String literals lose their quotes (either style: the formatter picks one), template parts become `{}`, and a wrapped argument reads as one line.
    const text = src
      .slice(i, j)
      .replaceAll(/\$\{[^}]*\}/gu, '{}')
      .replaceAll(/(?<quote>["'])(?<body>(?:\\.|(?!\k<quote>)[^\\])*)\k<quote>/gu, '$<body>')
      .replaceAll('`', '')
      .replaceAll(/\s+/gu, ' ')
      .replace(/,\s*$/u, '')
      .trim();
    notes.push({ kind, text });
  }
  return { notes, other };
}

// Scans the sim folders under src/features and src/worker. Keys are paths like `board/sim/game/machine.ts`.
function scanSim() {
  const files = [...walk(`${SRC}features/`), ...walk(`${SRC}worker/`)].filter((p) =>
    /[/\\](?:sim|worker)[/\\]/u.test(p),
  );
  const sites: { file: string; kind: string; text: string }[] = [];
  const other: Record<string, number> = {};
  for (const p of files) {
    const file = p
      .slice(SRC.length)
      .split('\\')
      .join('/')
      .replace(/^features\//u, '');
    const r = callSites(fs.readFileSync(p, 'utf8'));
    for (const n of r.notes) {
      sites.push({ file, ...n });
    }
    if (r.other) {
      other[file] = r.other;
    }
  }
  return { sites, other };
}

/**
 * [file, kind, text (as scanned), a representative sentence the sim writes, the cue it plays].
 * Add a row for each new note. A reworded note changes its text, so the row must change too.
 */
// oxlint-disable eslint/no-template-curly-in-string -- the rows quote the sim's log text as written: `${}` and `{}` mark a value slot, not a JS template
const LOG_NOTES: [string, string, string, string, string | null][] = [
  // board/game/machine.ts
  [
    'board/sim/game/machine.ts',
    'fault',
    'hard power-off: the job on key {} is lost (it restarts at the next boot)',
    'hard power-off: the job on key 2 is lost (it restarts at the next boot)',
    'fault_hard',
  ],
  ['board/sim/game/machine.ts', 'power', 'powered off', 'powered off', 'power_off'],
  ['board/sim/game/machine.ts', 'power', 'powered on', 'powered on', 'power_on'],
  [
    'board/sim/game/machine.ts',
    'power',
    'stays off when the power is back',
    'Server 1 stays off when the power is back',
    null,
  ],
  // board/game/machineBoot.ts (split from machine.ts)
  ['board/sim/game/machineBoot.ts', 'fault', 'POST failed: {}', 'POST failed: no memory', 'fault_soft'],
  // board/game/machineTick.ts (split from machine.ts)
  [
    'board/sim/game/machineTick.ts',
    'fault',
    'the VRM burnt out: board dead: replace the board',
    'the VRM burnt out: board dead: replace the board',
    'fault_hard',
  ],
  [
    'board/sim/game/machineTick.ts',
    'fault',
    '{}: the machine crashed and rebooted',
    'CPU: the machine crashed and rebooted',
    'fault_crash',
  ],
  [
    'board/sim/game/machineTick.ts',
    'fault',
    '{}: the machine halted',
    'illegal instruction 0x0 at pc=0x1000: the machine halted',
    'fault_soft',
  ],
  // board/game/serverFeed.ts
  [
    'board/sim/game/serverCare.ts',
    'fault',
    'the {} wore out and is dead',
    'the fan in fan bay 3 wore out and is dead',
    'fault_soft',
  ],
  [
    'board/sim/game/serverCare.ts',
    'fault',
    'the {} starts to wear out: change it when you can',
    'the fan in fan bay 3 starts to wear out: change it when you can',
    'fault_soft',
  ],
  ['board/sim/game/serverCare.ts', 'sandbox', 'the {}: {}', 'the fan in fan bay 3: dead', null],
  [
    'board/sim/game/serverFeed.ts',
    'fault',
    'hard power-off: no supply of the server has power',
    'hard power-off: no supply of the server has power',
    'fault_hard',
  ],
  // board/game/partsInstall.ts (split from parts.ts)
  [
    'board/sim/game/partsInstall.ts',
    'install',
    '{} installed: the board and every part moved in',
    'Tower case installed: the board and every part moved in',
    'install',
  ],
  ['board/sim/game/partsInstall.ts', 'install', '{} installed', 'Board installed', 'install'],
  ['board/sim/game/partsInstall.ts', 'install', '{} installed in {}', 'RAM installed in slot 2', 'install'],
  // board/game/partsSwap.ts (split from parts.ts)
  [
    'board/sim/game/partsSwap.ts',
    'install',
    '{} will be swapped in as soon as the job is done',
    'CPU will be swapped in as soon as the job is done',
    'swap_queued',
  ],
  [
    'board/sim/game/partsSwap.ts',
    'install',
    'cancelled === 1 ? queued install cancelled : {} queued installs cancelled',
    'queued install cancelled',
    'swap_cancelled',
  ],
  [
    'board/sim/game/partsSwap.ts',
    'install',
    'a queued swap was dropped: it no longer fits',
    'a queued swap was dropped: it no longer fits',
    'swap_cancelled',
  ],
  [
    'board/sim/game/partsSwap.ts',
    'fault',
    '{} could not be fitted: {}',
    'Cache could not be fitted: no slot',
    'fault_soft',
  ],
  [
    'economy/sim/copyMachine.ts',
    'install',
    '{} is built like {}{} parts did not go in',
    'PC 2 is built like PC 1',
    null,
  ],
  [
    'board/sim/game/usedCare.ts',
    'fault',
    'the {} is worn out: it runs at half speed',
    'the Tiny-5F2 is worn out: it runs at half speed',
    'fault_soft',
  ],
  ['board/sim/game/partsSwap.ts', 'fault', 'r.reason', 'no room for that part', 'fault_soft'],
  [
    'board/sim/game/partsSwap.ts',
    'fault',
    'the new part is in, but {} cannot start: {}',
    'the new part is in, but PC 1 cannot start: no processor',
    'fault_soft',
  ],
  // board/game/partsPlace.ts (split from parts.ts)
  [
    'board/sim/game/partsPlace.ts',
    'install',
    '{} installed on the shelf above the monitor',
    'Home router installed on the shelf above the monitor',
    'install',
  ],
  ['board/sim/game/partsPlace.ts', 'install', '{} removed', 'Cache removed', 'uninstall'],
  ['board/sim/game/partsPlace.ts', 'install', '{} removed with the {}', 'Cache removed with the CPU', 'uninstall'],
  ['board/sim/game/partsPlace.ts', 'install', '{} removed', 'Cache removed', 'uninstall'],
  // board/game/partsCables.ts (split from parts.ts)
  ['board/sim/game/partsCables.ts', 'cable', '{} connected', 'USB cable connected', null],
  [
    'board/sim/game/partsCables.ts',
    'cable',
    'Ethernet cable connected to {}',
    'Ethernet cable connected to the board jack',
    null,
  ],
  ['board/sim/game/partsCables.ts', 'cable', 'Ethernet cable disconnected', 'Ethernet cable disconnected', null],
  ['board/sim/game/partsCables.ts', 'cable', '{} disconnected', 'USB cable disconnected', null],
  [
    'board/sim/game/partsCables.ts',
    'fault',
    'the power cord was pulled: the machine lost power',
    'the power cord was pulled: the machine lost power',
    'fault_hard',
  ],
  // board/game/parts.ts
  [
    'board/sim/game/parts.ts',
    'install',
    '{} came off: its spot is gone',
    'Cache came off: its spot is gone',
    'uninstall',
  ],
  ['board/sim/game/parts.ts', 'cable', 'Ethernet cable came unplugged', 'Ethernet cable came unplugged', null],
  ['board/sim/game/parts.ts', 'cable', 'Video cable came unplugged', 'Video cable came unplugged', null],
  ['board/sim/game/parts.ts', 'cable', '{} came unplugged', 'USB cable came unplugged', null],
  // business: the end of a campaign, no sound yet
  ['business/sim/businessGame.ts', 'business', 'text', 'the campaign for Web is over', null],
  // the racks (worker/game/site)
  // storage: the drive sets of a server
  ['storage/sim/driveSets.ts', 'install', '{} installed on {} drives', 'Mirror 1 installed on 2 drives', 'install'],
  [
    'storage/sim/driveSets.ts',
    'install',
    '{} removed: its drives are single again',
    'Mirror 1 removed: its drives are single again',
    'uninstall',
  ],
  [
    'storage/sim/volumes.ts',
    'install',
    '{}: the spare in {} takes the place of {}',
    'Mirror 1: the spare in drive bay 6 takes the place of drive bay 2',
    null,
  ],
  [
    'storage/sim/volumes.ts',
    'fault',
    '{} lost a drive: it runs on, but the next one that goes takes the data with it',
    'Mirror 1 lost a drive: it runs on, but the next one that goes takes the data with it',
    'fault_soft',
  ],
  [
    'storage/sim/volumes.ts',
    'fault',
    '{} lost more drives than it can: its data is gone',
    'Mirror 1 lost more drives than it can: its data is gone',
    'fault_soft',
  ],
  [
    'storage/sim/volumes.ts',
    'install',
    '{} puts its data on the new drive',
    'Mirror 1 puts its data on the new drive',
    null,
  ],
  [
    'storage/sim/volumes.ts',
    'install',
    '{} is whole: the new drive is installed',
    'Mirror 1 is whole: the new drive is installed',
    'install',
  ],
  ['worker/game/site/rackGame.ts', 'purchase', 'bought {} {}', 'bought battery supply for $650', 'purchase'],
  ['worker/game/site/rackGame.ts', 'purchase', 'sold {} for ${}', 'sold battery supply for $520', 'sell'],
  ['worker/game/site/placeGame.ts', 'place', '{} is {}', 'PC 2 is in Parts', null],
  ['worker/game/site/placeGame.ts', 'place', 'the {} is {}', 'the half rack is in Parts', null],
  // economy
  ['economy/sim/bill.ts', 'bill', 'power bill: {} for {} kWh', 'power bill: $0.61 for 2.0 kWh', 'bill_issued'],
  ['economy/sim/bill.ts', 'bill', 'paid the power bill: {}', 'paid the power bill: $0.61', 'bill_paid'],
  [
    'economy/sim/bill.ts',
    'power',
    'the power company reconnected the wall (press power to start)',
    'the power company reconnected the wall (press power to start)',
    'wall_on',
  ],
  [
    'economy/sim/bill.ts',
    'fault',
    'the power company cut the wall: the {} bill is unpaid',
    'the power company cut the wall: the $0.61 bill is unpaid',
    'fault_hard',
  ],
  [
    'economy/sim/clients.ts',
    'drop',
    'net ? offer list full: a client gave up : tray full: a client gave up',
    'tray full: a client gave up',
    'client_drop',
  ],
  [
    'economy/sim/clients.ts',
    'expire',
    'a client took back job {} ({}): the machine cannot run it',
    'a client took back job 4 (video): the machine cannot run it',
    'job_expired',
  ],
  ['economy/sim/clients.ts', 'level', 'Level {}: {}', 'Level 2: Desk', null],
  ['economy/sim/acceptRules.ts', 'net', 'a rule went off: {}', 'a rule went off: Acme: too many reads missed', null],
  ['economy/sim/cloudMove.ts', 'net', '{}: the data is on {} now', 'Acme: the data is on PC 2 now', null],
  ['economy/sim/cloudMove.ts', 'net', '{}: the data moves to {}', 'Acme: the data moves to PC 2', null],
  [
    'economy/sim/cloudMove.ts',
    'net',
    '{}: the move stopped, its new drive is gone',
    'Acme: the move stopped, its new drive is gone',
    null,
  ],
  [
    'economy/sim/cloudMove.ts',
    'net',
    '{}: the move stopped, the data stays on {}',
    'Acme: the move stopped, the data stays on drive A',
    null,
  ],
  [
    'economy/sim/cloudOffer.ts',
    'contract',
    '{}: {} accepted on {}',
    'Acme: Backup accepted on drive A',
    'contract_accepted',
  ],
  ['economy/sim/cloudTick.ts', 'contract', '{}: {} {}', 'Acme: Backup ended', 'contract_ended'],
  ['economy/sim/orders/orders.ts', 'contract', '{}: order accepted', 'Acme: order accepted', 'contract_accepted'],
  ['economy/sim/orders/orders.ts', 'contract', '{}: {}', 'Acme: order met: $90 bonus', 'contract_ended'],
  ['economy/sim/keysPlug.ts', 'key', 'key {} refused: needs {}', 'key 3 refused: needs CPU', 'key_refused'],
  [
    'economy/sim/keysPlug.ts',
    'fault',
    'key {}: the job crashed, the client does not pay',
    'key 3: the job crashed, the client does not pay',
    'fault_soft',
  ],
  ['economy/sim/keysPlug.ts', 'key', 'key {} plugged in', 'key 3 plugged in', null],
  [
    'economy/sim/keysPlug.ts',
    'key',
    'key {} pulled before the job finished',
    'key 3 pulled before the job finished',
    'key_refused',
  ],
  [
    'economy/sim/keysPlug.ts',
    'key',
    'your first client told two friends: new keys are on the desk',
    'your first client told two friends: new keys are on the desk',
    'new_clients',
  ],
  ['economy/sim/keysPlug.ts', 'payout', 'key {} {}: {}{}', 'key 3 paid: $5.60 (late)', 'payout_late'],
  ['economy/sim/keysDecline.ts', 'decline', 'declined job {}{}', 'declined job 5', 'job_declined'],
  ['economy/sim/keysLog.ts', 'job', 'key {} holds its result: {}', 'key 3 holds its result: 42', 'job_fulfilled'],
  ['economy/sim/shop.ts', 'purchase', 'bought {} {}', 'bought Cache for $40', 'purchase'],
  [
    'economy/sim/deals.ts',
    'purchase',
    'kind === buy ? {} went back to the shop : {} came back from the shop',
    'DDR4 128K went back to the shop',
    'purchase',
  ],
  ['economy/sim/shop.ts', 'purchase', 'sold {} for {}', 'sold Cache for $40', 'sell'],
  ['economy/sim/whole.ts', 'purchase', 'sold {} for ${}{}', 'sold PC 2 for $900, without its parts', 'sell'],
  [
    'economy/sim/roomOffers.ts',
    'purchase',
    'the shop took the old {} back for ${}',
    'the shop took the old air conditioner back for $20000',
    'sell',
  ],
  // memory, network, os, sandbox
  ['memory/sim/faults.ts', 'ecc', 'ECC corrected a flipped bit at 0x{}', 'ECC corrected a flipped bit at 0x1f', 'ecc'],
  [
    'memory/sim/faults.ts',
    'fault',
    'a bit flipped in memory at 0x{}: no ECC',
    'a bit flipped in memory at 0x1f: no ECC',
    'fault_soft',
  ],
  [
    'memory/sim/faults.ts',
    'fault',
    'memory fault: {} {} at 0x{} and was killed by the OS',
    'memory fault: sort touched memory it has no right to at 0x1f and was killed by the OS',
    'fault_soft',
  ],
  [
    'memory/sim/faults.ts',
    'fault',
    'timeout: {} ran far past its expected time and was killed by the OS',
    'timeout: a job ran far past its expected time and was killed by the OS',
    'fault_soft',
  ],
  [
    'network/sim/netlink.ts',
    'net',
    'the USB keys left behind are retired: they no longer hold reputation',
    'the USB keys left behind are retired: they no longer hold reputation',
    null,
  ],
  [
    'network/sim/netxfer.ts',
    'net',
    'link up: {} Mbit down, {} up (limited by {})',
    'link up: 100 Mbit down, 20 up (limited by the modem)',
    null,
  ],
  [
    'network/sim/downloads.ts',
    'net',
    'download #{} failed: {}, it goes back to the offers',
    'download #07 failed: the machine did not answer, it goes back to the offers',
    null,
  ],
  [
    'network/sim/sharing.ts',
    'net',
    '{} is on the network: the router shares all clients now',
    'PC 2 is on the network: the router shares all clients now',
    null,
  ],
  [
    'network/sim/balancerTick.ts',
    'net',
    'the load balancer leaves {} out: it does not answer',
    'the load balancer leaves Server 2 out: it does not answer',
    null,
  ],
  [
    'network/sim/balancerTick.ts',
    'net',
    'the load balancer sends clients to {} again',
    'the load balancer sends clients to Server 2 again',
    null,
  ],
  [
    'network/sim/balancerTick.ts',
    'net',
    'the load balancer gives the waiting jobs of {} to other machines: {}',
    'the load balancer gives the waiting jobs of Server 2 to other machines: 3',
    null,
  ],
  [
    'network/sim/drain.ts',
    'net',
    '{} takes no new clients{}',
    'PC 2 takes no new clients, 3 of its waiting jobs go to other machines',
    null,
  ],
  ['network/sim/drain.ts', 'net', '{} takes clients again', 'PC 2 takes clients again', null],
  [
    'network/sim/balancerGame.ts',
    'net',
    'the load balancer runs on {} now',
    'the load balancer runs on Server 1 now',
    null,
  ],
  [
    'network/sim/uplinkMeter.ts',
    'net',
    'the uplink of the {} is full: clients wait for it',
    'the uplink of the switch in the half rack is full: clients wait for it',
    null,
  ],
  ['network/sim/uplink.ts', 'purchase', 'bought {} {}', 'bought second uplink cable for $25', 'purchase'],
  ['network/sim/portTable.ts', 'net', '{} clients go to {} now', 'web clients go to PC 2 now', null],
  ['os/sim/os.ts', 'install', '{} installed on {}', 'Paged OS 2.0 installed on Drive', 'os_install'],
  ['os/sim/os.ts', 'install', '{} formatted', 'Disk formatted', 'os_install'],
  ['os/sim/os.ts', 'install', '{} removed', 'Paged OS 2.0 removed', 'os_remove'],
  ['sandbox/sim/sandbox.ts', 'sandbox', 'spawned key {} ({} x{})', 'spawned key 7 (sort x2)', null],
  ['sandbox/sim/sandbox.ts', 'sandbox', 'rules level set to {} ({})', 'rules level set to 3 (Level 3)', null],
  [
    'sandbox/sim/sandbox.ts',
    'sandbox',
    'this.sandboxOff.size > 0 ? arrivals off: {} : every job class arrives again',
    'every job class arrives again',
    null,
  ],
  [
    'sandbox/sim/sandbox.ts',
    'sandbox',
    'this.sandboxKindsOff.size > 0 ? {} kinds of job off : every kind of job arrives again',
    'every kind of job arrives again',
    null,
  ],
  ['sandbox/sim/sandbox.ts', 'sandbox', 'tray cleared ({} keys)', 'tray cleared (3 keys)', null],
  [
    'sandbox/sim/sandbox.ts',
    'sandbox',
    'repaired everything ({} burnt parts{})',
    'repaired everything (2 burnt parts)',
    null,
  ],
  ['sandbox/sim/sandbox.ts', 'sandbox', 'reputation set to {}', 'reputation set to 0.50', null],
  // site
  [
    'site/sim/siteCommands.ts',
    'power',
    'switched the {} {} at its breaker',
    'switched the room circuit on at its breaker',
    null,
  ],
  [
    'site/sim/siteTick.ts',
    'fault',
    'the breaker of the {} tripped: {} on {}',
    'the breaker of the room circuit tripped: 2614 W on 2300 W',
    'fault_hard',
  ],
  [
    'site/sim/siteTick.ts',
    'fault',
    'the battery supply of the {} {}: what hangs on it is off',
    'the battery supply of the half rack is empty: what hangs on it is off',
    'fault_hard',
  ],
  [
    'site/sim/siteTick.ts',
    'power',
    'the last goal is reached: your room does great work',
    'the last goal is reached: your room does great work',
    null,
  ],
  [
    'site/sim/siteTick.ts',
    'power',
    'the battery supply of the {} carries {}: its circuit is dark',
    'the battery supply of the half rack carries 420 W: its circuit is dark',
    null,
  ],
  [
    'site/sim/siteTick.ts',
    'power',
    'the wire of the {} is warm: {}, and it is made for {} all day',
    'the wire of the room circuit is warm: 2073 W, and it is made for 1840 W all day',
    null,
  ],
];

/** Call sites whose first argument is not a kind literal: another signature, not log notes. */
// oxlint-enable eslint/no-template-curly-in-string
const NOT_AUDIO: Record<string, number> = { 'helper/sim/modcache.ts': 2, 'npu/sim/port.ts': 2, 'tpm/sim/tpm.ts': 2 };

const rowKey = (file: string, kind: string, text: string): string => `${file} | ${kind} | ${text}`;

describe('guard: every log note has a cue (ADR-0002)', () => {
  const scan = scanSim();

  it('every log-note call site in the sim has a row; a new or reworded note fails', () => {
    const scanned = scan.sites.map((s) => rowKey(s.file, s.kind, s.text)).toSorted();
    const listed = LOG_NOTES.map(([f, k, t]) => rowKey(f, k, t)).toSorted();
    expect(scanned).toStrictEqual(listed);
  });

  it('call sites with another signature are listed as not audio', () => {
    expect(scan.other).toStrictEqual(NOT_AUDIO);
  });

  // oxlint-disable-next-line eslint/max-params -- each row of the table has five columns: file, kind, text, sample, cue
  it.each(LOG_NOTES)('%s %s "%s" plays its cue (%s)', (_file, kind, _text, sample, cue) => {
    expect(cueForNote({ kind, text: sample })).toBe(cue);
  });
});
