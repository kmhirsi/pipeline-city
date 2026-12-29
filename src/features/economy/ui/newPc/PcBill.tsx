// What the new PC costs and whether it works, with the one button that buys it.
import type { JSX } from 'preact';
import { snapshot } from '@/app/store';
import { Icon } from '@/core/ui/kit/Icons';
import { fmtMoney } from '@/core/ui/logic';
import type { CopyPlan } from '../../sim/copyPlan';
import { PowerShort } from '../copy/PowerShort';
import { PartArt } from '../shop/PartArt';
import * as sheet from './sheet';
import * as view from './sheetView';

/** One thing that is right, or what is wrong. */
const Check = ({ good, wrong }: { good: string; wrong: string | undefined }): JSX.Element => (
  <li class={wrong === undefined ? 'good' : 'bad'}>
    <Icon name={wrong === undefined ? 'check' : 'warn'} size={14} />
    {wrong ?? good}
  </li>
);

const capital = (text: string): string => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
const first = ([text]: readonly string[]): string | undefined => (text === undefined ? undefined : capital(text));

function Checks(): JSX.Element {
  const { faults, stops, heat } = view.health.value,
    [stop] = stops;
  return (
    <ul class="np-checks">
      <Check good="All parts work together" wrong={first(faults)} />
      <Check good="It starts and serves clients" wrong={stop === undefined ? undefined : `To build: ${stop}`} />
      {stop === undefined && <Check good="It stays cool at full work" wrong={heat[0]} />}
    </ul>
  );
}

const Line = ({ name, money, main = false }: { name: string; money: number; main?: boolean }): JSX.Element => (
  <p class={main ? 'main' : ''}>
    {name} <b>{fmtMoney(money)}</b>
  </p>
);

function Money({ plan: { lines, base, total } }: { plan: CopyPlan }): JSX.Element {
  const used = lines.reduce((sum, l) => sum + l.fromParts, 0),
    left = (snapshot.value?.money ?? 0) - total;
  return (
    <div class="np-money">
      <Line name="Parts" money={lines.reduce((sum, l) => sum + l.price, 0)} />
      {used > 0 && <p class="mute">{used === 1 ? '1 part comes' : `${used} parts come`} from your Parts</p>}
      <Line name="Delivery" money={base} />
      <Line name="Total" money={total} main />
      {left >= 0 && <Line name="You have left" money={left} />}
    </div>
  );
}

/** The player can build it himself; a PC that lacks a part he must. */
function ByHand(): JSX.Element {
  return (
    <label class="np-hand">
      <input
        type="checkbox"
        data-cue="ui_toggle"
        checked={view.byHand.value}
        disabled={view.mustBuild.value}
        onChange={(e) => {
          sheet.setByHand(e.currentTarget.checked);
        }}
      />
      <span>
        I build it myself
        <i>The parts come in Parts, with a step guide.</i>
      </span>
    </label>
  );
}

export function PcBill({ plan }: { plan: CopyPlan }): JSX.Element {
  const { why, total } = plan;
  return (
    <div class="np-bill">
      <div class="np-facts">
        <PartArt id={`case${view.layout.value.caseTier}`} size={84} />
        <Checks />
        <Money plan={plan} />
        <PowerShort id="pc2" />
        <ByHand />
      </div>
      {why !== null && (
        <p class="np-why">
          <Icon name="lock" size={14} /> Not now: {why}.
        </p>
      )}
      <button type="button" class="k-btn primary" data-cue="ui_confirm" disabled={why !== null} onClick={sheet.buyIt}>
        Buy for {fmtMoney(total)}, then place it
      </button>
    </div>
  );
}
