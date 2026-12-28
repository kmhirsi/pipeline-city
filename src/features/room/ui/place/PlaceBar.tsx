// While a PC or a rack is in the hand (docs/ROOM_PLACES.md "In the hand"): its name, the wall that the eye looks at, and that wall's places as a small map. A press
// puts it there, as a press on the lit place in the room does. The keys: Tab and Enter, and Escape to let go.
import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type * as choice from '@/app/placeChoices';
import { freeOf, SIDES } from '@/app/placeChoices';
import * as hand from '@/app/placeHand';
import { machinesView } from '@/app/machinesView';
import { lastError } from '@/app/store';
import { Icon } from '@/core/ui/kit/Icons';
import { askSell } from '@/features/economy/ui/whole/sellState';
import { columnsOf, sidesOf } from './placeBarModel';
import type * as model from './placeBarModel';
import { PlaceTag } from './PlaceTag';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the bar
import './place.css';

/** Puts it down, or says why not. */
function put(place: choice.Choice['id'] | null): void {
  const why = hand.putAt(place);
  if (why !== null) {
    lastError.value = why;
  }
}

function PlaceCell({ cell: { choice: c, word } }: { cell: model.Cell }): JSX.Element {
  const free = c.why === null,
    over = hand.placeOver.value === c.id,
    say = (): void => {
      hand.placeOver.value = c.id;
    };
  return (
    <button
      type="button"
      class={`spot-cell ${free ? 'free' : ''} ${c.here ? 'here' : ''} ${over ? 'over' : ''}`}
      data-place={c.id}
      data-cue={free ? 'ui_confirm' : 'ui_error'}
      aria-disabled={!free}
      aria-label={free ? `${c.name}. ${c.power}` : `${c.name}: ${c.why ?? ''}`}
      onPointerEnter={say}
      onFocus={say}
      onClick={() => {
        put(c.id);
      }}
    >
      <b>{word}</b>
      <span>{c.here ? 'here now' : (c.by ?? (free ? 'free' : 'too small'))}</span>
    </button>
  );
}

/** What the place under the pointer says, or what to do. */
function Line({ choices }: { choices: readonly choice.Choice[] }): JSX.Element {
  const c = choices.find((x) => x.id === hand.placeOver.value);
  if (!c) {
    return (
      <p class="spot-line mute">
        {freeOf(choices).length === 0
          ? 'Every place that takes it is in use. Sell a PC or a rack, or move one to Parts.'
          : 'Press a lit place, or drag it there.'}
      </p>
    );
  }
  return c.why === null ? (
    <p class="spot-line">
      <b>{c.name}</b> {c.power}. <span class="mute">{c.notes}</span>
    </p>
  ) : (
    <p class="spot-line bad">
      <b>{c.name}</b> {c.why}
    </p>
  );
}

function Sides({ choices }: { choices: readonly choice.Choice[] }): JSX.Element {
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings its own box styles
    <span class="k-seg spot-sides" role="group" aria-label="Which side of the room">
      {sidesOf(choices, SIDES).map(({ id, name, free }) => (
        <button
          type="button"
          key={id}
          class={hand.placeSide.value === id ? 'on' : ''}
          data-side={id}
          data-cue="ui_tab_switch"
          aria-pressed={hand.placeSide.value === id}
          title={`${name}: ${free} free`}
          onClick={() => {
            hand.placeOver.value = null;
            hand.placeSide.value = id;
          }}
        >
          {name} <em>{free}</em>
        </button>
      ))}
    </span>
  );
}

/** Escape lets go of it, before any other thing takes the key. */
function useEscape(): void {
  useEffect(() => {
    const down = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        hand.putBack();
      }
    };
    globalThis.addEventListener('keydown', down, true);
    return () => {
      globalThis.removeEventListener('keydown', down, true);
    };
  }, []);
}

/** The ways out without a place: back to Parts, or as it was. */
function Ways({ from, thing }: Pick<choice.InHand, 'from' | 'thing'>): JSX.Element {
  return (
    <>
      {!('machine' in thing && thing.machine === machinesView.value.machines[0]?.id) && (
        <button
          type="button"
          class="k-btn sm"
          data-cue="ui_click"
          title="Sell it whole, or sell it and keep its parts"
          onClick={() => {
            askSell(thing);
          }}
        >
          Sell it
        </button>
      )}
      {from !== null && (
        <button
          type="button"
          class="k-btn sm"
          data-parts=""
          data-cue="ui_click"
          title="It leaves the room, with all that is in it"
          onClick={() => {
            put(null);
          }}
        >
          Back to Parts
        </button>
      )}
      <button type="button" class="k-link" data-cue="ui_panel_close" title="Let go of it (Esc)" onClick={hand.putBack}>
        {from === null ? 'Keep it in Parts' : 'Leave it here'}
      </button>
    </>
  );
}

function Bar({ of }: { of: choice.InHand }): JSX.Element {
  const choices = hand.placeChoices.value,
    side = hand.placeSide.value,
    mapRef = useRef<HTMLDivElement>(null);
  useEscape();
  // (the first free place has the keyboard: Enter puts it there. Not under a drag, which has the pointer)
  useEffect(() => {
    if (!hand.placeDrag.peek()) {
      mapRef.current?.querySelector<HTMLElement>('.spot-cell.free:not(.here)')?.focus({ preventScroll: true });
    }
  }, [side]);
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a dialog element brings its own box and focus rules, and the room behind stays in use
    <section class="spot-bar k-plate" role="dialog" aria-label={`A place for ${of.name}`}>
      <header class="spot-head">
        <Icon name={of.what.kind === 'pc' ? 'pc' : 'rack'} size={18} />
        <h2 class="k-title">
          {of.name}
          <span class="mute">{freeOf(choices).length === 0 ? ' no free place' : ' choose its place'}</span>
        </h2>
        <Sides choices={choices} />
        <Ways from={of.from} thing={of.thing} />
      </header>
      <div class="spot-map" ref={mapRef}>
        {columnsOf(choices, side).map(({ bay, cells }) => (
          <div class="spot-col" key={cells[0]?.choice.id}>
            {bay !== null && <span class="spot-bay">{bay}</span>}
            {cells.map((cell) => (
              <PlaceCell key={cell.choice.id} cell={cell} />
            ))}
          </div>
        ))}
      </div>
      <Line choices={choices} />
    </section>
  );
}

export function PlaceBar(): JSX.Element | null {
  const of = hand.placeHand.value;
  return (
    of && (
      <>
        <Bar of={of} />
        <PlaceTag />
      </>
    )
  );
}
