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

/** What the shop sells for the room itself. */
export const RoomArt = ({ id }: { id: string }): JSX.Element =>
  id === 'aircon1' ? <AirConditioner /> : <WallOutlet />;
