// The racks as a flat picture, unit by unit: what stands in them, and the free places for what the player holds (serversState.ts).

import type { JSX } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { GEAR, rackName } from '@/worker/game/site/racks';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import { Front } from './rackArt';
import { UNIT, WIDE } from './rackSize';
import * as model from './serversModel';
import { aim, dragging, held, letGo, press, put, take } from './serversState';

/** The post at each side with the numbers of the units, and the plates over and under them. */
const POST = 6;
const NUMBERS = 9;
const PLATE = 4;

/** The room for the names at the right side, and the size of the text: with the tall rack in the picture everything is drawn smaller, so its text is larger. */
const TEXT = { half: { names: 66, size: 4.8, number: 3.4 }, full: { names: 72, size: 8.6, number: 6.4 } } as const;
type Text = (typeof TEXT)[keyof typeof TEXT];

type View = ReturnType<typeof model.rackViews>[number];

interface Grip {
  places: readonly model.Place[];
  /** The units of what the player holds. */
  units: number;
  /** Where the bottom of a unit is, from the top of its rack. */
  yOf: (unit: number) => number;
}

const onEnter =
  (run: () => void) =>
  (e: KeyboardEvent): void => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      run();
    }
  };

/** One unit of the frame: a hole, or a place that takes what the player holds. */
function Unit({ rack, unit, grip }: { rack: View['id']; unit: number; grip: Grip }): JSX.Element {
  const to = model.placeAt(grip.places, { rack, unit }, grip.units);
  const starts = grip.places.some((p) => p.rack === rack && p.unit === unit);
  const run = (): void => {
    if (to) {
      put(to);
    }
  };
  return (
    <rect
      class={`rk-unit ${to ? 'free' : ''}`}
      data-rack={rack}
      data-unit={unit}
      x="0"
      y={grip.yOf(unit)}
      width={WIDE}
      height={UNIT}
      role={starts ? 'button' : undefined}
      tabIndex={starts ? 0 : undefined}
      aria-label={starts ? `Put it in unit ${unit} of the ${rackName(rack)}` : undefined}
      onKeyDown={onEnter(run)}
      onFocus={() => {
        aim.value = to;
      }}
      onPointerEnter={() => {
        aim.value = to;
      }}
      onPointerLeave={() => {
        aim.value = null;
      }}
      onClick={run}
    />
  );
}

const isHeld = (id: number): boolean => held.value !== null && 'id' in held.value && held.value.id === id;

function Gear({ g, grip, text, s, machines }: { g: model.GearView; grip: Grip; text: Text } & Data): JSX.Element {
  const y = grip.yOf(g.unit + g.units - 1),
    middle = (g.units * UNIT) / 2,
    lines = g.word !== '' && (g.units > 1 || text === TEXT.half);
  const what = { id: g.id };
  const pick = (): void => {
    take(what);
  };
  return (
    <g
      class={`rk-gear ${isHeld(g.id) ? 'held' : ''} ${dragging.value && isHeld(g.id) ? 'away' : ''}`}
      transform={`translate(0 ${y})`}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a drawing has no button element
      role="button"
      tabIndex={0}
      aria-pressed={isHeld(g.id)}
      aria-label={`${g.name}, ${model.placeText(g)}${g.word === '' ? '' : `: ${g.word}`}`}
      data-cue="ui_click"
      onClick={pick}
      onKeyDown={onEnter(pick)}
      onPointerDown={(e) => {
        press(e, what, (at) => model.placeAt(model.placesFor(s, machines, what), at, g.units));
      }}
    >
      <Front g={g} />
      <rect class="rk-edge" x="0" y="0.3" width={WIDE} height={g.units * UNIT - 0.6} rx="0.5" />
      <g transform={`translate(${WIDE + POST + 3} ${middle})`}>
        <text class="rk-name" font-size={text.size} y={lines ? -0.12 * text.size : 0.35 * text.size}>
          {g.name}
        </text>
        {lines && (
          <text class={`rk-word ${g.tone}`} font-size={text.size * 0.86} y={text.size * 0.92}>
            {g.word}
          </text>
        )}
      </g>
    </g>
  );
}

/** Where the gear would stand. */
function Ghost({ rack, grip }: { rack: View['id']; grip: Grip }): JSX.Element | null {
  const at = aim.value;
  if (at?.rack !== rack) {
    return null;
  }
  return (
    <rect
      class="rk-ghost"
      x="0.6"
      y={grip.yOf(at.unit + grip.units - 1) + 0.6}
      width={WIDE - 1.2}
      height={grip.units * UNIT - 1.2}
      rx="0.6"
    />
  );
}

interface Data {
  s: Snapshot;
  machines: readonly MachineSummary[];
}

function Rack({
  v,
  places,
  text,
  s,
  machines,
}: { v: View; places: readonly model.Place[]; text: Text } & Data): JSX.Element {
  const high = v.units * UNIT,
    kind = heldKind(s),
    grip: Grip = {
      places,
      units: kind === null ? 1 : GEAR[kind].units,
      yOf: (unit) => (v.units - unit) * UNIT,
    };
  const units = Array.from({ length: v.units }, (_, k) => k + 1);
  return (
    <g>
      <rect class="rk-frame" x={-POST} y={-PLATE} width={WIDE + 2 * POST} height={high + 2 * PLATE} rx="1.2" />
      <rect class="rk-hollow" x="0" y="0" width={WIDE} height={high} />
      {units.map((unit) => (
        <text
          key={unit}
          class="rk-number"
          font-size={text.number}
          x={-POST - 1.6}
          y={grip.yOf(unit) + UNIT / 2 + 0.35 * text.number}
        >
          {unit}
        </text>
      ))}
      {units.map((unit) => (
        <Unit key={unit} rack={v.id} unit={unit} grip={grip} />
      ))}
      {v.gear.map((g) => (
        <Gear key={g.id} g={g} grip={grip} text={text} s={s} machines={machines} />
      ))}
      <Ghost rack={v.id} grip={grip} />
    </g>
  );
}

/** The kind of gear that the player holds. */
function heldKind(s: Snapshot): keyof typeof GEAR | null {
  const h = held.value;
  if (h === null) {
    return null;
  }
  return 'buy' in h ? h.buy : (s.site.racks.flatMap((r) => r.gear).find((g) => g.id === h.id)?.kind ?? null);
}

export function RackPicture({ s, machines }: Data): JSX.Element {
  const views = model.rackViews(s, machines),
    places = model.placesFor(s, machines, held.value),
    tall = views.some((v) => v.kind === 'full'),
    text = TEXT[tall ? 'full' : 'half'],
    step = NUMBERS + 2 * POST + WIDE + text.names,
    top = Math.max(...views.map((v) => v.units)) * UNIT + 2 * PLATE;
  const room = useRef<HTMLDivElement>(null);
  // (a rack fills from the floor up, so a tall one opens at its bottom)
  useLayoutEffect(() => {
    room.current?.scrollTo(0, room.current.scrollHeight);
  }, [tall]);
  return (
    <div class={`rk-room ${tall ? 'tall' : ''}`} ref={room}>
      {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- a click beside the gear puts it down; the card has a button for it */}
      <svg
        class={`rk ${views.length > 1 ? 'two' : ''} ${dragging.value ? 'drag' : ''}`}
        viewBox={`0 0 ${step * views.length} ${top}`}
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a drawing has no such element
        role="group"
        aria-label="The racks"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            letGo();
          }
        }}
      >
        {views.map((v, i) => (
          <g key={v.id} transform={`translate(${i * step + NUMBERS + POST} ${top - PLATE - v.units * UNIT})`}>
            <Rack v={v} places={places} text={text} s={s} machines={machines} />
          </g>
        ))}
      </svg>
    </div>
  );
}
