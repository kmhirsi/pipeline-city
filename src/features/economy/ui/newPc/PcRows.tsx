// The parts of the new PC, a row for each: its name, what it costs, and with Change all that can stand there in its place.
import type { JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import { fmtMoney } from '@/core/ui/logic';
import { PartArt } from '../shop/PartArt';
import type * as model from './pcRows';
import * as sheet from './sheet';
import * as view from './sheetView';

const Cost = ({ price, owned }: { price: number; owned: boolean }): JSX.Element => (
  <span class={`np-cost ${owned ? 'own' : ''}`}>{owned ? 'you have it' : fmtMoney(price)}</span>
);

function Option({ option }: { option: model.PcOption }): JSX.Element {
  const { art, name, price, owned, picked, why } = option,
    none = art === null;
  return (
    <button
      type="button"
      class={`np-option ${picked ? 'on' : ''}`}
      data-cue="ui_click"
      aria-pressed={picked}
      disabled={why !== null}
      onClick={() => {
        sheet.change(option);
      }}
    >
      {art === null ? <span /> : <PartArt id={art} size={34} />}
      <span class="np-name">
        {name}
        {why !== null && (
          <i>
            <Icon name="lock" size={11} /> {why}
          </i>
        )}
      </span>
      {none ? <span /> : <Cost price={price} owned={owned} />}
    </button>
  );
}

function Row({ row }: { row: model.PcRow }): JSX.Element {
  const { id, label, art, name, price, owned } = row,
    open = view.openRow.value === id;
  return (
    <li class={open ? 'open' : ''}>
      <button
        type="button"
        class="np-row"
        data-cue="ui_click"
        aria-expanded={open}
        aria-label={`${label}: ${name}. Change it`}
        onClick={() => {
          view.openRow.value = open ? null : id;
        }}
      >
        {art === null ? <span /> : <PartArt id={art} size={46} />}
        <span class="np-name">
          <i>{label}</i>
          {name}
        </span>
        {art === null ? <span /> : <Cost price={price} owned={owned} />}
        <span class="np-change">{open ? 'Close' : 'Change'}</span>
      </button>
      {open && (
        <div class="np-options">
          {view.options.value.map((o) => (
            <Option key={o.key} option={o} />
          ))}
        </div>
      )}
    </li>
  );
}

export const PcRows = (): JSX.Element => (
  <ul class="np-rows">
    {view.rows.value.map((row) => (
      <Row key={row.id} row={row} />
    ))}
  </ul>
);
