// Dollars: the sim counts them to the cent, the player reads whole ones unless the amount is small.

/** An amount to the cent. */
export const cents = (dollars: number): number => Math.round(dollars * 100) / 100;

/** From here up the cents do not matter to the player. */
const WHOLE_FROM = 10;

/** An amount as the player reads it: `$4.35`, `$4`, `$1,234`. Rounded down from $10 up, so that nobody reads a price he cannot pay yet as his cash. */
export function usd(dollars: number): string {
  const size = cents(Math.abs(dollars)),
    text = size >= WHOLE_FROM || Number.isInteger(size) ? Math.floor(size).toLocaleString('en-US') : size.toFixed(2);
  return `${dollars < 0 && size > 0 ? '-' : ''}$${text}`;
}
