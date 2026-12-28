import type { JSX } from 'preact';
import type { RackOffer } from '../../../sim/machineOffers';

/** A 2U server from the front: its drive caddies, and its light. */
const serverFront = (at: { x: number; y: number; w: number; h: number }): JSX.Element => {
  const n = 8,
    step = (at.w - 10) / n;
  return (
    <g key={at.y}>
      <rect x={at.x} y={at.y} width={at.w} height={at.h} rx={1.5} class="plate edge" />
      {Array.from({ length: n }, (_, i) => (
        <rect key={i} x={at.x + 3 + i * step} y={at.y + 2} width={step - 1.2} height={at.h - 4} rx={0.6} class="ink" />
      ))}
      <circle cx={at.x + at.w - 4} cy={at.y + at.h / 2} r={1.1} class="led-on" />
    </g>
  );
};

/** A rack from the front, with a row of jacks at the top and `servers` at the foot. */
function Rack({ x, w, top, servers }: { x: number; w: number; top: number; servers: number }): JSX.Element {
  const foot = 78;
  return (
    <>
      <rect x={x} y={top} width={w} height={foot - top} rx={2} class="plate accent-edge" />
      <rect x={x + 4} y={top + 4} width={w - 8} height={foot - top - 8} class="ink2" />
      {[0, 1].map((r) => (
        <g key={r}>
          <rect x={x + 5} y={top + 5 + r * 5} width={w - 10} height={4} rx={0.6} class="plate edge" />
          {Array.from({ length: 6 }, (_, i) => (
            <rect
              key={i}
              x={x + 8 + (i * (w - 18)) / 6}
              y={top + 6 + r * 5}
              width={(w - 18) / 6 - 2}
              height={2}
              class="jack"
            />
          ))}
        </g>
      ))}
      {Array.from({ length: servers }, (_, i) => serverFront({ x: x + 5, y: foot - 14 - i * 10, w: w - 10, h: 9 }))}
    </>
  );
}

/** What an offer brings: the rack, or one server for it (the deep one is drawn with its long side). */
export function RackArt({ offer }: { offer: RackOffer }): JSX.Element {
  if (offer.brings.rack) {
    return offer.rack === 'half' ? (
      <Rack x={24} w={72} top={28} servers={offer.brings.chassis === undefined ? 0 : 1} />
    ) : (
      <Rack x={36} w={48} top={6} servers={0} />
    );
  }
  const deep = offer.rack === 'full' ? 22 : 12;
  return (
    <>
      <path
        d={`M12 ${48 - deep / 2} ${12 + deep} ${40 - deep} H${108 - deep / 3} L108 ${48 - deep / 2} Z`}
        class="plate edge"
      />
      {serverFront({ x: 12, y: 48 - deep / 2, w: 96, h: 20 })}
    </>
  );
}
