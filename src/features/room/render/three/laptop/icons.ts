// The icons of the laptop's four tiles (`screen.ts`): line drawings 120 units square, in the pen's own stroke and fill.
type Ctx = CanvasRenderingContext2D;

function line(c: Ctx, pts: readonly (readonly [number, number])[], shut = false): void {
  c.beginPath();
  for (const [x, y] of pts) {
    c.lineTo(x, y);
  }
  if (shut) {
    c.closePath();
  }
  c.stroke();
}

/** A megaphone and its sound. */
function marketing(c: Ctx): void {
  const mouth = [
    [6, 48],
    [30, 48],
    [78, 18],
    [78, 102],
    [30, 72],
    [6, 72],
  ] as const;
  line(c, mouth, true);
  line(c, [
    [24, 74],
    [34, 108],
    [50, 108],
    [44, 82],
  ]);
  for (const r of [18, 38]) {
    c.beginPath();
    c.arc(82, 60, r, -0.75, 0.75);
    c.stroke();
  }
}

/** Bars and the line that climbs over them. */
function market(c: Ctx): void {
  for (const [x, h] of [
    [6, 28],
    [40, 44],
    [74, 62],
  ] as const) {
    c.strokeRect(x, 112 - h, 22, h);
  }
  line(c, [
    [6, 62],
    [40, 34],
    [66, 44],
    [112, 6],
  ]);
  line(c, [
    [88, 6],
    [112, 6],
    [112, 30],
  ]);
}

/** A ledger: a page with its columns. */
function accounts(c: Ctx): void {
  c.strokeRect(12, 6, 92, 108);
  for (const y of [36, 60, 84]) {
    line(c, [
      [30, y],
      [54, y],
    ]);
    line(c, [
      [72, y],
      [86, y],
    ]);
  }
}

/** Two servers in their rack. */
function servers(c: Ctx): void {
  for (const y of [14, 66]) {
    c.strokeRect(6, y, 108, 40);
    line(c, [
      [56, y + 20],
      [94, y + 20],
    ]);
    c.beginPath();
    c.arc(28, y + 20, 5, 0, 7);
    c.fill();
  }
}

export const TILE_ICONS = { marketing, market, accounts, servers } as const;
