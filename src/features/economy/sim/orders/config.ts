// Client orders (docs/MID_GAME.md): every number of them. The bonus shares are the ones to set for the balance; an order's jobs pay as any other job does.

export const ORDER = {
  /** The levels that get offers: from the market's to the last one before the servers. */
  levels: [5, 13],
  /** Base ticks that a pair of offers stands. */
  every: 1800,
  /** Jobs of the order that wait or run at once, for each machine that can do them, and the places in the queue that stay free for other clients. */
  ahead: 2,
  free: 3,
  /** A batch: so many jobs in a time. `load`: the part of the time that the level's usual PC needs for them. `bonus`: what it adds to the usual pay of its jobs. */
  batch: { minutes: [20, 25, 30], load: 0.35, bonus: 0.2 },
  /** A rush: each job must run within its limit (`RUSH_LIMITS`). `slow`: the part of its pay that a job over the limit still gets. */
  rush: { minutes: [30], jobs: [8, 10, 12], slow: 0.5, bonus: 0.6 },
  /** What an order that is met adds to the reputation with its type of client (0 to 100). */
  rep: 8,
  /** Ended orders that the list keeps. */
  ended: 3,
} as const;

/** A number for the usual PC of level 5 (`cpu1`), of levels 6 and 7 (`cpu2`) and from level 8 on (`cpu3`); null before the kind comes. */
type ByPc = readonly [number | null, number | null, number];

/**
 * The kinds of a batch, and the ticks from one job to the next when only this work comes. Measured on the PCs of the balance study
 * (`business/sim/testkit.ts`), no other clients.
 */
export const BATCH_PACE: Readonly<Record<string, ByPc>> = {
  scan: [62, 24, 24],
  db: [105, 45, 41],
  chase: [null, 49, 43],
  stream: [null, 47, 38],
  sort: [null, 17, 14],
  loan: [62, 31, 25],
  orbit: [null, 62, 45],
  page: [41, 25, 22],
  search: [null, 25, 22],
  upload: [null, 45, 36],
  image: [null, null, 26],
  secure: [null, null, 29],
};

/**
 * The kinds of a rush, and the ticks that a job may run. The usual PC beside its other clients is just too slow; the right module in the helper slot is fast
 * enough. The maths coprocessor halves `loan` and `orbit`. The cache module takes a tenth off `db` and `chase`, which wait for memory. The slot holds one of them.
 */
export const RUSH_LIMITS: Readonly<Record<string, ByPc>> = {
  loan: [41, 23, 20],
  orbit: [null, 51, 43],
  db: [54, 31, 24],
  chase: [null, 50, 43],
};

/** The number of a kind at a level; null when the kind is not ordered there. */
export const atLevel = (table: Readonly<Record<string, ByPc>>, kind: string, level: number): number | null => {
  const [early = null, middle = null, late = null] = table[kind] ?? [];
  if (level <= 5) {
    return early;
  }
  return level <= 7 ? middle : late;
};
