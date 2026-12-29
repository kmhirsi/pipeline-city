// What stops a machine, or keeps it from earning: no power, no place in the room, it is off, it is not built, it has no network (docs/UI.md "The next step"). Pure.
import { fmtMoney } from '@/core/ui/logic';
import { SMALL_SWITCH_OFFER } from '@/features/site/sim/siteOffers';
import { rackName } from '@/worker/game/site/racks';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import { shareOf } from './advice';
import type * as advice from './advice';

type Advice = advice.Advice;
type Ask = advice.Ask;

const CABLE_OUT = 'plug the ethernet cable';
const NO_JACK = /\bjack\b/u;
const NO_OS = /^needs an OS|of RAM/u;

/** An offer that the player can have now: open, not refused, and paid. */
export function offerNow({ purchases }: Snapshot, id: string): Snapshot['purchases'][number] | undefined {
  return purchases.find(
    (p) => p.id === id && p.locked === undefined && p.later !== true && (p.blocked ?? '') === '' && p.affordable,
  );
}

/** The unpaid bill. The game pays it by itself, so a spare part that is sold brings the power back. */
function bill({ s }: Ask): Advice[] {
  const { bill: b, money, inventory } = s;
  if (!b || b.unpaid <= 0) {
    return [];
  }
  const left = Math.max(0, b.unpaid - money),
    spare = inventory.reduce((sum, i) => sum + (i.sellPrice ?? 0), 0),
    sells = spare >= left,
    owed = `The bill is ${fmtMoney(b.unpaid)} and you have ${fmtMoney(money)}.`;
  return [
    {
      id: 'bill',
      weight: b.cut ? 'stopped' : 'unready',
      cost: 1,
      machine: null,
      head: b.cut ? 'The power company cut your power' : 'You cannot pay the power bill',
      why: `${owed} ${sells ? 'Sell a part that you do not use.' : 'It is paid as soon as you have the money.'}`,
      fix: sells ? { label: 'Open Parts', act: { go: { to: 'parts' } } } : null,
    },
  ];
}

/** A breaker that let go: all that hangs on it is dark. */
function breakers({ s }: Ask): Advice[] {
  const { cut, circuits } = s.site.power;
  return (cut ? [] : circuits)
    .filter((c) => c.owned && !c.closed)
    .map((c) => ({
      id: `breaker:${c.id}`,
      weight: 'stopped',
      cost: 1,
      machine: null,
      head: `The breaker of the ${c.name.toLowerCase()} is off`,
      why: c.latchIn > 0 ? 'It is still hot. You can switch it on in a moment.' : 'All that hangs on it has no power.',
      fix:
        c.latchIn > 0
          ? null
          : {
              label: 'Switch it on',
              act: { send: [{ type: 'setBreaker', circuit: c.id, on: true }] },
              undo: [{ type: 'setBreaker', circuit: c.id, on: false }],
              done: 'The breaker is on',
            },
    }));
}

/** A PC or a rack that is paid for and stands nowhere: it earns nothing in Parts. */
function unplaced({ s, machines }: Ask): Advice[] {
  const things = [
    ...machines.filter((m) => m.place === null).map((m) => ({ name: m.name, thing: { machine: m.id } })),
    ...s.site.racks
      .filter((r) => r.place === null)
      .map((r) => ({ name: `The ${rackName(r.id)}`, thing: { rack: r.id } })),
  ];
  return things.map(({ name, thing }) => ({
    id: `place:${name}`,
    weight: 'unready',
    cost: shareOf({ machines }),
    machine: 'machine' in thing ? thing.machine : null,
    head: `${name} has no place yet`,
    why: 'It waits in Parts and earns nothing there. Choose where it stands.',
    fix: { label: 'Place it', act: { go: { to: 'place', thing } } },
  }));
}

/** A PC with no OS starts with the key that it runs, and ends with it: the button puts the next key in. With no key there is nothing to start it for. */
function keyFirst({ s }: Ask, { id: machine, name }: MachineSummary): Advice[] {
  const key = s.tray.find((k) => k.runnable && k.retired !== true);
  return key
    ? [
        {
          id: 'desk',
          weight: 'slow',
          cost: 0.7,
          machine,
          head: s.tray.length === 1 ? 'A key waits on the desk' : `${s.tray.length} keys wait on the desk`,
          why: `${name} is off. It starts with the key in it.`,
          fix: {
            label: 'Plug a key in',
            act: { send: [{ type: 'plugKey', keyId: key.id, machine }] },
            undo: [{ type: 'ejectKey', machine }],
            done: 'The key is in the PC',
          },
        },
      ]
    : [];
}

/** Several machines that are off and can start: one press for all. */
function allOff(list: readonly Advice[], all: number): Advice[] {
  const starts = list.filter((x) => x.id.startsWith('off:')),
    press = starts.flatMap(({ fix }) => (fix && 'send' in fix.act ? fix.act.send : []));
  if (starts.length < 2) {
    return [...list];
  }
  const one: Advice = {
    id: 'off',
    weight: 'stopped',
    cost: starts.length / all,
    machine: null,
    head: `${starts.length} machines are off`,
    why: 'They run no job until they are on.',
    fix: { label: 'Start them', act: { send: press }, undo: press, done: 'The machines start' },
  };
  return [one, ...list.filter((x) => !starts.includes(x))];
}

/** A machine that is off and can start. */
function off(a: Ask, m: MachineSummary): Advice {
  const { id: machine, name } = m,
    press = [{ type: 'powerButton', machine } as const];
  return {
    id: `off:${machine}`,
    weight: 'stopped',
    cost: shareOf(a),
    machine,
    head: `${name} is off`,
    why: 'It runs no job until it is on.',
    fix: { label: `Start ${name}`, act: { send: press }, undo: press, done: `${name} starts` },
  };
}

const visit = (a: Ask, { id, name }: MachineSummary, why: string): Advice => ({
  id: `build:${id}`,
  weight: 'unready',
  cost: shareOf(a),
  machine: id,
  head: `${name} is not ready`,
  why,
  fix: { label: `Go to ${name}`, act: { go: { to: 'machine', id } } },
});

const sentence = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;

/** A cable that the player can plug in from here, at any machine. */
export function lanOut(a: Ask, machine: number, name: string): Advice {
  return {
    id: `lan:${machine}`,
    weight: 'unready',
    cost: shareOf(a),
    machine,
    head: `${name} is not on the network`,
    why: 'Its network cable is out, so no jobs come to it.',
    fix: {
      label: 'Plug it in',
      act: { send: [{ type: 'connectCable', cable: 'lan', machine }] },
      undo: [{ type: 'disconnectCable', cable: 'lan', machine }],
      done: `${name} has its network cable`,
    },
  };
}

/** No jack is free for its cable: the small switch, once the player can have it. Nothing before that. */
export function noJack(a: Ask, m: MachineSummary): Advice[] {
  const offer = m.kind === 'pc' ? offerNow(a.s, SMALL_SWITCH_OFFER.id) : undefined;
  return offer
    ? [
        {
          id: 'no-jack',
          weight: 'unready',
          cost: shareOf(a),
          machine: m.id,
          head: `${m.name} has no free jack for its network cable`,
          why: 'A small switch on a shelf gives eight more.',
          fix: {
            label: 'Buy a small switch',
            price: offer.price,
            act: { send: [{ type: 'purchase', id: offer.id }] },
            done: 'The small switch is on the shelf',
          },
        },
      ]
    : [];
}

/** The network of a machine out of view (the alerts say it of the one in view). */
function away(a: Ask, m: MachineSummary): Advice[] {
  const { offline } = m;
  if (offline === null || a.s.net.router === null || a.s.net.isp === null) {
    return [];
  }
  if (offline.startsWith(CABLE_OUT)) {
    return [lanOut(a, m.id, m.name)];
  }
  const system = a.s.inventory.find((i) => i.kind === 'os');
  if (system && offline.startsWith('needs an OS')) {
    return [
      {
        ...visit(a, m, `The ${system.name} waits in Parts.`),
        head: `${m.name} has no OS`,
        fix: {
          label: 'Set up',
          act: { go: { to: 'setup', id: system.spec, thing: { invId: system.id }, machine: m.id } },
        },
      },
    ];
  }
  if (NO_OS.test(offline)) {
    return [
      visit(
        a,
        m,
        /RAM/u.test(offline)
          ? 'It has too little memory for the network.'
          : 'It has no OS, so it takes no jobs from the network.',
      ),
    ];
  }
  return NO_JACK.test(offline) ? noJack(a, m) : [];
}

/** The machines, but for what the alerts of the one in view say. `dark`: a trouble with the power that has its own advice. */
function machineStops(a: Ask, m: MachineSummary, dark: boolean): Advice[] {
  if (m.place === null || m.starts === true) {
    return [];
  }
  const here = m.id === a.view;
  if (m.powered) {
    return here ? [] : away(a, m);
  }
  if (dark && m.warnings.some((w) => w.kind === 'power')) {
    return [];
  }
  if (m.cannot === undefined) {
    return here && a.s.os === null && a.s.plugged === null ? keyFirst(a, m) : [off(a, m)];
  }
  return here ? [] : [visit(a, m, `It cannot start. ${sentence(m.cannot)}`)];
}

/** Everything that stands still, or that is not ready to earn. */
export function stopsOf(a: Ask): Advice[] {
  const power = [...bill(a), ...breakers(a)];
  return [
    ...power,
    ...unplaced(a),
    ...allOff(
      a.machines.flatMap((m) => machineStops(a, m, power.length > 0)),
      a.machines.length,
    ),
  ];
}
