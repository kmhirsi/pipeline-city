// The power button of a PC tag: "Boot" while the machine is off, else the power icon in the ring of its progress.
import type { JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import type { PcStatus } from './pcStatus';
import type { TurnOff } from './useTurnOff';

/** The ring: a full turn is 100 long. With no known end, an arc that turns (it stops with the game's clock). */
function Ring({ part }: { part: number | null }) {
  return (
    <svg class={`st-ring ${part === null ? 'turn sim-anim' : ''}`} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle class="st-ring-bed" cx="24" cy="24" r="21" />
      <circle
        class="st-ring-arc"
        cx="24"
        cy="24"
        r="21"
        pathLength={100}
        stroke-dasharray={`${Math.round((part ?? 0.3) * 100)} 100`}
        transform="rotate(-90 24 24)"
      />
    </svg>
  );
}

interface PowerRingProps {
  pc: PcStatus;
  turnOff: TurnOff;
}

export function PowerRing({ pc, turnOff }: PowerRingProps): JSX.Element {
  if (pc.boot) {
    // (what would stop the start: the press still works, but it does not call the player)
    const stop = pc.warnings.find(({ level, unfinished }) => level === 'bad' && unfinished);
    return (
      <button
        type="button"
        class={`st-boot ${stop ? 'early' : ''}`}
        title={stop ? `${pc.name} does not start yet: ${stop.title}` : `Start ${pc.name}`}
        onClick={turnOff.press}
      >
        <Icon name="power" size={18} />
        Boot
      </button>
    );
  }
  const act = pc.powered ? `Turn ${pc.name} off` : `Start ${pc.name}`;
  return (
    <button
      type="button"
      class="st-power"
      aria-label={turnOff.asks ? `${act}? Press again` : act}
      title={act}
      onClick={turnOff.press}
      // (a finger "leaves" when it lifts: only the mouse cancels this way)
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') {
          turnOff.cancel();
        }
      }}
      onBlur={turnOff.cancel}
    >
      <Ring part={turnOff.asks ? 1 : pc.ring} />
      <Icon name="power" size={20} />
    </button>
  );
}
