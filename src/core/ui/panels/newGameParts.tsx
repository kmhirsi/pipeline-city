import type { VNode } from 'preact';
import { Icon } from '../kit/Icons';
import { KeyHints } from '../kit/Pipeline';

// The parts of the NEW GAME window (NewGame.tsx): the mode cards, the option row and the foot. They are render functions, not components:
// the tests call `NewGameScreen` and read the buttons from the tree it returns.

type Mode = 'campaign' | 'sandbox';
export const MODES: Mode[] = ['campaign', 'sandbox'];
/** The group of the Start button. */
export const WB = 2;

type IconId = Parameters<typeof Icon>[0]['name'];

/** A mode card: its mark, its name, what it is in a line, and three facts. */
interface ModeCard {
  icon: IconId;
  title: string;
  line: string;
  facts: readonly (readonly [IconId, string])[];
}
const CARDS: Record<Mode, ModeCard> = {
  campaign: {
    icon: 'star',
    title: 'Campaign',
    line: 'Begin with a bare board and earn every part.',
    facts: [
      ['dollar', '$600 and a starter crate'],
      ['list', 'Clients bring jobs. Jobs pay for parts.'],
      ['up', 'Each level opens new parts and new work'],
    ],
  },
  sandbox: {
    icon: 'layers',
    title: 'Sandbox',
    line: 'Every part is open and money has no limit.',
    facts: [
      ['box', 'Every part from the first minute'],
      ['wrench', 'Build, test and compare machines'],
      ['gauge', 'Slots, watts and heat still count'],
    ],
  },
};

/** The option under the cards: its name and what it does in a line. */
const OPTION: Record<Mode, { label: string; help: string }> = {
  campaign: { label: 'Tutorial', help: 'Shows each step of the first build. You can stop it at any time.' },
  sandbox: { label: 'Begin with', help: 'Assembled is a machine that works. Bare board is an empty one.' },
};

const HINTS: Parameters<typeof KeyHints>[0]['items'] = [
  [['←', '→'], 'Choose'],
  [['↑', '↓'], 'Move'],
  [['Enter'], 'Play'],
];

/** The choices of a group: the game type (0), the tutorial or the sandbox start (1). */
export function optionsFor(g: number, mode: Mode): string[] {
  if (g === 0) {
    return ['Campaign', 'Sandbox'];
  }
  return mode === 'campaign' ? ['On', 'Off'] : ['Assembled', 'Bare board'];
}

/** What the cards and the option row read and set. */
interface Picker {
  mode: Mode;
  selected: (g: number) => number;
  pick: (g: number, i: number) => void;
}

/** A mode card: one radio of the game type. */
export function modeCard({ mode, pick }: Picker, m: Mode, i: number): VNode {
  const card = CARDS[m];
  const on = mode === m;
  return (
    <button
      type="button"
      key={m}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a styled card in a radio group: an input has no content
      role="radio"
      aria-checked={on}
      aria-labelledby={`ng-name-${m}`}
      aria-describedby={`ng-line-${m}`}
      data-group={0}
      data-i={i}
      data-mode={m}
      class={`ng-card ${on ? 'on' : ''}`}
      data-cue="ui_value_change"
      onClick={() => {
        pick(0, i);
      }}
    >
      <span class="ng-art" aria-hidden="true">
        <Icon name={card.icon} size={64} />
      </span>
      <span class="ng-check" aria-hidden="true">
        <Icon name="check" size={13} />
      </span>
      <span class="ng-name" id={`ng-name-${m}`}>
        {card.title}
      </span>
      <span class="ng-line" id={`ng-line-${m}`}>
        {card.line}
      </span>
      <span class="ng-facts">
        {card.facts.map(([icon, fact]) => (
          <span class="ng-fact" key={fact}>
            <Icon name={icon} size={15} />
            {fact}
          </span>
        ))}
      </span>
    </button>
  );
}

/** The option under the cards: the tutorial of a campaign, or what a sandbox starts with. */
export function optionRow({ mode, selected, pick }: Picker): VNode {
  const { label, help } = OPTION[mode];
  return (
    <div class="ng-opt">
      <span class="ng-opt-text">
        <span class="ng-opt-label">{label}</span>
        <span class="ng-opt-help">{help}</span>
      </span>
      <span class="k-seg" role="radiogroup" aria-label={label}>
        {optionsFor(1, mode).map((o, i) => (
          <button
            type="button"
            key={o}
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a styled button in a radio group: an input has no text content
            role="radio"
            aria-checked={selected(1) === i}
            data-group={1}
            data-i={i}
            class={selected(1) === i ? 'on' : ''}
            data-cue="ui_value_change"
            onClick={() => {
              pick(1, i);
            }}
          >
            {o}
          </button>
        ))}
      </span>
    </div>
  );
}

/** What the foot shows and does. */
interface FootView {
  label: string;
  warn: string | null;
  destructive: boolean;
  onBack: () => void;
  onStart: () => void;
}

/** The foot: the keys, what the start replaces, Back and Start. */
export function foot({ label, warn, destructive, onBack, onStart }: FootView): VNode {
  return (
    <footer class="k-foot ng-foot">
      <KeyHints items={HINTS} />
      {warn !== null && warn !== '' && (
        <p class="ng-replaces">
          <Icon name="warn" size={14} />
          {warn}
        </p>
      )}
      <button type="button" class="k-btn ng-cancel" data-cue="ui_back" onClick={onBack}>
        Back
      </button>
      {/* A start that replaces a save or discards a game is red. `pl-row hero` is the hook of the browser tests. */}
      <button
        type="button"
        class={`pl-row hero ng-start k-btn primary ${destructive ? 'bad' : ''}`}
        data-group={WB}
        data-key="Enter"
        data-cue="ui_confirm"
        onClick={onStart}
      >
        {label}
      </button>
    </footer>
  );
}
