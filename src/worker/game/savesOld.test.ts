// Real saves of each version of the format, written by the game of that time (a bot played it for some thousand ticks, seed 11), and the same saves damaged.
import { assert, describe, expect, it } from 'vitest';
import { Operator } from '@/features/economy/sim/operator';
import { Game } from './game';
import { parseSave, SAVE_VERSION } from './save';
import type * as saves from './save';
import { isObj } from './saveGuards';

type Raw = Record<string, unknown>;

/** The text of each save, by its version. */
const TEXTS = Object.entries(
  import.meta.glob<string>('./fixtures/save-v*.json', { eager: true, query: '?raw', import: 'default' }),
).map(([path, text]) => ({ version: Number(/v(?<n>\d+)/u.exec(path)?.[1]), text }));

const read = (text: string): Raw => {
  const x: unknown = JSON.parse(text);
  assert(isObj(x));
  return x;
};
const load = (text: string): saves.Save => parseSave(read(text));
/** What a game writes, as it comes back from the storage. */
const written = (g: Game): saves.Save => load(JSON.stringify(g.toSave()));

/** The game plays on, with the bot at the desk. */
function plays(g: Game, ticks: number): void {
  const op = new Operator(g, 1);
  for (let t = 0; t < ticks; t++) {
    g.advanceBaseTick();
    op.step();
  }
}

/** What goes wrong with this save, or null: it plays, or it is refused with a reason. */
function trouble(text: string): string | null {
  let good: saves.Save;
  try {
    good = load(text);
  } catch (error) {
    const why = String(error);
    return /^\w*Error: save: /u.test(why) ? null : `refused without a reason: ${why}`;
  }
  try {
    plays(Game.fromSave(good), 20);
    return null;
  } catch (error) {
    return `loads and then breaks: ${String(error)}`;
  }
}

/** Every way to damage one field, and what comes of it. */
function troubles(text: string): string[] {
  const keys = Object.keys(read(text)).filter((k) => k !== 'version');
  return keys.flatMap((key) =>
    [undefined, null, 'x', -1, [], {}].flatMap((wrong) => {
      const why = trouble(JSON.stringify({ ...read(text), [key]: wrong }));
      return why === null ? [] : [`${key} = ${JSON.stringify(wrong)}: ${why}`];
    }),
  );
}

describe('the old saves', () => {
  it('has one of each version before this one', () => {
    expect(TEXTS.map((t) => t.version)).toStrictEqual(Array.from({ length: SAVE_VERSION - 1 }, (_, i) => i + 1));
  });
});

describe.each(TEXTS)('a save of version $version', ({ version, text }) => {
  it('loads, plays on and earns, and is a save of today from then on', () => {
    const raw = read(text),
      g = Game.fromSave(load(text));
    expect(raw['version']).toBe(version);
    expect([g.baseTick, g.completed]).toStrictEqual([raw['baseTick'], raw['completed']]);
    // (version 7 has real prices: what is over the money of a new game shrank with them, saveMoney.test.ts)
    expect(g.money).toBeGreaterThanOrEqual(Math.min(600, Number(raw['money'])));
    plays(g, 1200);
    expect(g.completed).toBeGreaterThan(Number(raw['completed']));
    const now = written(g),
      again = written(Game.fromSave(now));
    // (the OS drive builds its spool again at the start: its written blocks are not kept)
    expect({ ...again, disks: [] }).toStrictEqual({ ...now, disks: [] });
  });

  it('is refused when its text is cut, wherever that is', () => {
    for (let part = 0.05; part < 1; part += 0.05) {
      const cut = text.slice(0, Math.floor(text.length * part));
      expect(() => load(cut)).toThrow(Error);
    }
  });

  it('with one field gone or wrong is refused with a reason, or it plays', () => {
    expect(troubles(text)).toStrictEqual([]);
  });
});
