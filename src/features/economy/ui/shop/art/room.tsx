import type { JSX } from 'preact';

const SLOTS = [30, 54];

/** The room's own kind of outlet (a six-sided recess, three round holes) on a wall, with the breaker it hangs on. */
function WallOutlet(): JSX.Element {
  return (
    <>
      <rect x={14} y={12} width={42} height={60} rx={4} class="plate edge" />
      {SLOTS.map((y) => (
        <g key={y}>
          <path d={`M19.5 ${y}l5-8.5h21l5 8.5l-5 8.5h-21z`} class="ink2" />
          {[27, 43].map((x) => (
            <circle key={x} cx={x} cy={y - 1.5} r={1.9} class="screw" />
          ))}
          <circle cx={35} cy={y + 2.8} r={1.9} class="screw" />
        </g>
      ))}
      <circle cx={35} cy={42} r={1.5} class="screw" />
      <path d="M56 42H72" class="blade" />
      <rect x={72} y={18} width={32} height={48} rx={3} class="plate accent-edge" />
      <rect x={80} y={26} width={16} height={22} rx={2} class="ink2" />
      <rect x={82} y={28} width={12} height={9} rx={1.5} class="ink" />
      <text x={88} y={60} text-anchor="middle" font-size="10" class="gauge-txt">
        10 A
      </text>
    </>
  );
}

/** The indoor part of a split unit: a long box, its flap, and the cold air under it. */
function AirConditioner(): JSX.Element {
  return (
    <>
      <rect x={8} y={16} width={104} height={32} rx={6} class="plate edge" />
      <rect x={14} y={20} width={92} height={4} rx={2} class="vent" />
      <rect x={14} y={39} width={92} height={5} rx={2.5} class="ink2" />
      <text x={97} y={35} text-anchor="middle" font-size="8.5" class="gauge-txt">
        25°
      </text>
      <circle cx={19} cy={32} r={1.6} class="led-on" />
      {[26, 48, 70, 92].map((x) => (
        <path key={x} d={`M${x} 53c4 5-4 9 0 14s-1 6-2 8`} class="blade" />
      ))}
    </>
  );
}

/** The inverter unit: slimmer, a dark band with its big display, two flaps, and air that goes further. */
function Inverter(): JSX.Element {
  return (
    <>
      <rect x={6} y={15} width={108} height={29} rx={9} class="plate accent-edge" />
      <rect x={11} y={19} width={98} height={14} rx={4} class="vent" />
      <text x={92} y={30} text-anchor="middle" font-size="11" class="gauge-txt">
        25°
      </text>
      <circle cx={18} cy={26} r={1.6} class="led-on" />
      <rect x={11} y={36} width={98} height={3} rx={1.5} class="ink2" />
      <rect x={15} y={41} width={90} height={3} rx={1.5} class="ink2" />
      {[20, 40, 60, 80, 100].map((x) => (
        <path key={x} d={`M${x} 50c5 5-5 10 0 15s-1 7-2 10`} class="blade" />
      ))}
    </>
  );
}

const PORTS = Array.from({ length: 8 }, (_, k) => 14 + k * 11.8);

/** The small switch: a flat box, eight jacks in a row, a light over each one in use, and the cable to the router. */
function SmallSwitch(): JSX.Element {
  return (
    <>
      <rect x={6} y={26} width={108} height={34} rx={4} class="plate edge" />
      {PORTS.map((x, k) => (
        <g key={x}>
          <rect x={x} y={40} width={9} height={11} rx={1} class="ink2" />
          <rect x={x + 2.5} y={38} width={4} height={3} class="ink2" />
          {k < 5 && <circle cx={x + 4.5} cy={33} r={1.4} class="led-on" />}
        </g>
      ))}
      <path d="M18.5 47V66q0 8 8 8H60" class="blade" />
    </>
  );
}

const ART: Record<string, () => JSX.Element> = {
  switch8: SmallSwitch,
  circuit20: WallOutlet,
  aircon1: AirConditioner,
  aircon2: Inverter,
};

/** What the shop sells for the room itself. */
export function RoomArt({ id }: { id: string }): JSX.Element {
  const Art = ART[id] ?? WallOutlet;
  return <Art />;
}
