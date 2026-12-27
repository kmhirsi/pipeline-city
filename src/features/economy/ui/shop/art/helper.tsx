import type { JSX } from 'preact';

/** The helper modules: a card on an mezzanine plug. The cache module carries four long memory chips and a small tag chip, the coprocessor one big square chip. */
export function HelperModule({ cache }: { cache: boolean }): JSX.Element {
  return (
    <>
      <rect x={14} y={16} width={92} height={46} rx={3} class="plate edge" />
      {Array.from({ length: 16 }, (_, i) => (
        <rect key={i} x={20 + i * 5.1} y={62} width={3.2} height={7} rx={0.6} class="pin" />
      ))}
      {cache ? (
        <>
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x={20 + i * 15} y={24} width={11} height={30} rx={1.4} class="ink" />
          ))}
          <rect x={82} y={24} width={17} height={14} rx={1.4} class="ink2" />
          <rect x={82} y={42} width={17} height={12} rx={1.4} class="ink" />
        </>
      ) : (
        <>
          <rect x={42} y={20} width={36} height={36} rx={2.4} class="ink" />
          <rect x={51} y={29} width={18} height={18} rx={1.6} class="fin" />
          <circle cx={46} cy={24} r={1.4} class="ink-on" />
          {[0, 1, 2].map((i) => (
            <rect key={i} x={22} y={24 + i * 10} width={10} height={6} rx={1} class="chipd" />
          ))}
          <rect x={88} y={26} width={9} height={22} rx={1.4} class="jack" />
        </>
      )}
    </>
  );
}
