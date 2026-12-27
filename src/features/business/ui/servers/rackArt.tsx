// The fronts of the gear as the laptop draws them, flat.

import type { JSX } from 'preact';
import type * as rackNet from '@/features/network/sim/rackNetTypes';
import { UNIT, WIDE } from './rackSize';
import type * as model from './serversModel';

const EAR = 3.6;

const row = (n: number): number[] => Array.from({ length: n }, (_, k) => k);

function Plate({ units, kind = '' }: { units: number; kind?: string }): JSX.Element {
  const high = units * UNIT - 0.6;
  return (
    <>
      <rect class={`rk-plate ${kind}`} x="0" y="0.3" width={WIDE} height={high} rx="0.5" />
      <path class="rk-ear" d={`M${EAR} 0.3v${high}M${WIDE - EAR} 0.3v${high}`} />
      {[1.8, WIDE - 1.8].flatMap((x) =>
        [2.5, units * UNIT - 2.5].map((y) => <circle key={`${x},${y}`} class="rk-screw" cx={x} cy={y} r="0.55" />),
      )}
    </>
  );
}

const BAYS = 8;
const BAY = { x: 5.4, y: 1.5, w: 9.1, h: 8.1, space: 0.45 };

/** Two rows of drive bays, then the button and the lights at the right side. */
function ServerFront({ view }: { view: model.ServerView }): JSX.Element {
  const { m, c } = view;
  let power = 'off';
  if (m.powered) {
    power = m.offline === null ? 'ok' : 'warn';
  } else if (c.lost === null) {
    power = 'standby';
  }
  const bad = new Set(c.sensors?.drives.filter((d) => d.state !== 'good').map((d) => d.slot.replace(/^\D+/u, '')));
  return (
    <>
      <Plate units={2} kind="server" />
      {row(2 * BAYS).map((k) => {
        const [x, y] = [BAY.x + (k % BAYS) * (BAY.w + BAY.space), BAY.y + Math.floor(k / BAYS) * (BAY.h + BAY.space)];
        const full = c.bays.includes(k);
        return (
          <g key={k} transform={`translate(${x} ${y})`}>
            <rect class={`rk-bay ${full ? 'full' : ''}`} width={BAY.w} height={BAY.h} rx="0.4" />
            {full ? (
              <>
                <path class="rk-grip" d="M1.3 2.2h4.6M1.3 3.9h4.6M1.3 5.6h4.6" />
                <circle class={`rk-led ${bad.has(String(k)) ? 'bad' : power}`} cx={BAY.w - 1.6} cy="2" r="0.6" />
              </>
            ) : (
              <path class="rk-slit" d={`M1.6 ${BAY.h / 2}h${BAY.w - 3.2}`} />
            )}
          </g>
        );
      })}
      <path class="rk-vent" d="M83.5 3v14M85.5 3v14M87.5 3v14M89.5 3v14M91.5 3v14" />
      <circle class={`rk-power ${power}`} cx="98.4" cy="6" r="2.1" />
      <rect class={`rk-find ${c.light ? 'on' : ''}`} x="95.6" y="12.4" width="5.6" height="2.6" rx="1.3" />
    </>
  );
}

function Port({
  x,
  y,
  p,
  w = 2.7,
}: {
  x: number;
  y: number;
  p: rackNet.SnapPort | undefined;
  w?: number;
}): JSX.Element {
  const state = p?.up === true ? 'up' : '';
  return (
    <rect
      class={`rk-port ${state} ${(p?.busy ?? 0) > 0.02 ? 'busy' : ''}`}
      x={x}
      y={y}
      width={w}
      height="2.8"
      rx="0.3"
    />
  );
}

const COPPER = 24;

/** The copper ports in two rows, one gap after each six, and the four cages. */
function SwitchFront({ sw }: { sw: rackNet.SnapSwitch | undefined }): JSX.Element {
  return (
    <>
      <Plate units={1} kind="switch" />
      <circle class={`rk-led ${sw?.on === true ? 'ok' : 'off'}`} cx="7.4" cy="5" r="0.8" />
      {row(COPPER).map((k) => (
        <Port
          key={k}
          x={12 + Math.floor(k / 2) * 4.3 + Math.floor(k / 12) * 3}
          y={1.7 + (k % 2) * 3.7}
          p={sw?.ports[k]}
        />
      ))}
      {row(4).map((k) => (
        <Port key={k} x={74 + k * 7} y={3.5} w={5.6} p={sw?.ports[COPPER + k]} />
      ))}
    </>
  );
}

function PatchFront(): JSX.Element {
  return (
    <>
      <Plate units={1} />
      <rect class="rk-strip" x="7" y="1.4" width={WIDE - 14} height="1.5" />
      {row(COPPER).map((k) => (
        <rect
          key={k}
          class="rk-hole"
          x={7.6 + k * 3.8 + Math.floor(k / 6) * 0.8}
          y="4.2"
          width="2.7"
          height="3"
          rx="0.3"
        />
      ))}
    </>
  );
}

function BatteryFront(): JSX.Element {
  return (
    <>
      <Plate units={2} kind="battery" />
      <path
        class="rk-vent"
        d={row(12)
          .map((k) => `M${9 + k * 3} 4v12`)
          .join('')}
      />
      <rect class="rk-screen" x="52" y="5" width="20" height="10" rx="0.8" />
      <path class="rk-cell" d="M55 12.5v-5M58 12.5v-5M61 12.5v-5M64 12.5v-5" />
      <circle class="rk-power standby" cx="82" cy="10" r="2.1" />
      <path
        class="rk-vent"
        d={row(4)
          .map((k) => `M${91 + k * 3} 4v12`)
          .join('')}
      />
    </>
  );
}

function BlankFront(): JSX.Element {
  return (
    <>
      <Plate units={1} />
      <path class="rk-crease" d={`M8 5h${WIDE - 16}`} />
    </>
  );
}

export function Front({ g }: { g: Pick<model.GearView, 'kind' | 'server' | 'sw'> }): JSX.Element {
  switch (g.kind) {
    case 'server': {
      return g.server ? <ServerFront view={g.server} /> : <Plate units={2} kind="server" />;
    }
    case 'switch': {
      return <SwitchFront sw={g.sw} />;
    }
    case 'patch': {
      return <PatchFront />;
    }
    case 'battery': {
      return <BatteryFront />;
    }
    case 'blank': {
      return <BlankFront />;
    }
    default: {
      return <Plate units={1} />;
    }
  }
}
