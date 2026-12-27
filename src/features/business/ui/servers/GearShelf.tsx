// The new gear that the racks take, on the Servers page: a card is taken up and put in a free unit, with two clicks or one pull.

import type { JSX } from 'preact';
import { GEAR } from '@/worker/game/site/racks';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import * as fmt from '../format';
import { Front } from './rackArt';
import { UNIT, WIDE } from './rackSize';
import * as model from './serversModel';
import { held, press, take } from './serversState';

const NEW_GEAR = ['switch', 'patch', 'battery', 'blank'] as const;
type NewGear = (typeof NEW_GEAR)[number];

/** What each piece does, in a few words. */
const DOES: Readonly<Record<NewGear, string>> = {
  switch: 'A port for each server',
  patch: 'Keeps the cables tidy',
  battery: 'Power when the wall has none',
  blank: 'Closes an empty unit',
};

const isTaken = (kind: NewGear): boolean => held.value !== null && 'buy' in held.value && held.value.buy === kind;

/** What the player can do now, in one line. */
function shelfLine(s: Snapshot, machines: readonly MachineSummary[]): string {
  const h = held.value;
  if (h === null) {
    return 'Click gear in a rack to see it, or pull it to another unit.';
  }
  if (model.placesFor(s, machines, h).length > 0) {
    return 'buy' in h ? 'Now click a free unit: it goes in there.' : 'Click a free unit to move it there.';
  }
  const g =
    'id' in h
      ? model
          .rackViews(s, machines)
          .flatMap((v) => v.gear)
          .find((x) => x.id === h.id)
      : undefined;
  return g?.server?.m.powered === true
    ? `Turn ${g.name} off to move it: its cords come out.`
    : 'No free place in the racks takes this.';
}

export function GearShelf({ s, machines }: { s: Snapshot; machines: readonly MachineSummary[] }): JSX.Element {
  return (
    <section class="sv-shelf" aria-label="New gear">
      <p>{shelfLine(s, machines)}</p>
      <div>
        {NEW_GEAR.map((kind) => {
          const { name, price, units } = GEAR[kind];
          const short = !s.sandbox && s.money < price;
          return (
            <button
              type="button"
              key={kind}
              class="sv-new"
              data-cue="ui_click"
              aria-pressed={isTaken(kind)}
              disabled={short}
              title={short ? `You have ${fmt.dollars(s.money)}` : DOES[kind]}
              onClick={() => {
                take({ buy: kind });
              }}
              onPointerDown={(e) => {
                const what = { buy: kind };
                press(e, what, (at) => model.placeAt(model.placesFor(s, machines, what), at, units));
              }}
            >
              <svg viewBox={`0 0 ${WIDE} ${2 * UNIT}`} aria-hidden="true">
                <g transform={`translate(0 ${(2 - units) * (UNIT / 2)})`}>
                  <Front g={{ kind }} />
                </g>
              </svg>
              <span>{name}</span>
              <b>{s.sandbox ? 'Free' : fmt.dollars(price)}</b>
            </button>
          );
        })}
      </div>
    </section>
  );
}
