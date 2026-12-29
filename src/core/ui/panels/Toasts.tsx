import { useEffect } from 'preact/hooks';
import { focusMachine } from '@/app/machinesView';
import { lastError } from '@/app/store';
import { friendlyError } from '../logic';
import { Icon } from '../kit/Icons';
import { dismissToast, hintRoute, openShopAt, roomPowerOpen } from '../state';
import { playCue } from '@/app/audio/engine';
import { logOpen, logTab } from './logState';
import { visibleToasts } from './toastsShown';
import type { JSX, VNode } from 'preact';

/** A notice stays this long (ms), and a long one longer: the player can read it. */
const NOTICE_MS = 6000,
  LONG_CHARS = 100,
  CHAR_MS = 60;

const clearError = (): void => {
  lastError.value = null;
};

/** Plays the error cue and clears the notice after a while. Returns the clean-up. */
function showError(err: string): () => void {
  playCue('ui_error');
  const t = setTimeout(clearError, NOTICE_MS + CHAR_MS * Math.max(0, err.length - LONG_CHARS));
  return () => {
    clearTimeout(t);
  };
}

/**
 * A refused action (the sim's reason for it), in plain words. Dismissing or timing out clears `lastError`, so the same
 * refusal shows again the next time it happens.
 */
export function Notice(): VNode | null {
  const err = lastError.value;
  useEffect(() => (err === null || err === '' ? undefined : showError(err)), [err]);
  if (err === null || err === '') {
    return null;
  }
  return (
    <div class="card notice" role="alert" data-cue="ui_error">
      <span>{friendlyError(err)}</span>
      <button type="button" class="link" aria-label="Dismiss" onClick={clearError}>
        x
      </button>
    </div>
  );
}

/** The toast speaks of a machine out of view, of the power of the room, of the job log or of a part to buy: this shows it. */
function ShowIt({ toast, show, shop }: { toast: string; show: () => void; shop: boolean }) {
  return (
    <button
      type="button"
      class="toast-go"
      data-cue="ui_click"
      onClick={() => {
        show();
        dismissToast(toast);
      }}
    >
      {shop ? 'Open the shop' : 'Show it'}
    </button>
  );
}

function wayTo({ machine, room, jobs, deals, shop }: ReturnType<typeof visibleToasts>[number]): (() => void) | null {
  if (room === true) {
    return () => {
      roomPowerOpen.value = true;
    };
  }
  if (jobs === true) {
    return () => {
      if (deals === true) {
        logTab.value = 'deals';
      }
      logOpen.value = true;
    };
  }
  if (shop !== undefined) {
    return () => {
      openShopAt(shop);
    };
  }
  return machine === undefined
    ? null
    : () => {
        focusMachine(machine);
      };
}

function Go({ toast }: { toast: Parameters<typeof wayTo>[0] }): JSX.Element | null {
  const show = wayTo(toast) ?? hintRoute.value(toast.id);
  return show && <ShowIt toast={toast.id} show={show} shop={toast.shop !== undefined} />;
}

/** Hint toasts: one at a time. No new hints are raised while a tutorial card is up (see state.ts). */
export function Toasts(): JSX.Element | null {
  const list = visibleToasts();
  if (list.length === 0) {
    return null;
  }
  return (
    <div class="toasts" aria-live="polite">
      {list.map((t) => (
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an output element brings no box of its own: the card keeps its element
        <div class="card toast" key={t.id} role="status">
          <Icon name={t.good ? 'check' : 'warn'} size={13} />
          <span>{t.text}</span>
          <Go toast={t} />
          <button
            type="button"
            class="icon"
            data-cue="ui_click"
            onClick={() => {
              dismissToast(t.id);
            }}
            aria-label="Dismiss hint"
            title="Dismiss"
          >
            <Icon name="close" size={11} />
          </button>
        </div>
      ))}
    </div>
  );
}
