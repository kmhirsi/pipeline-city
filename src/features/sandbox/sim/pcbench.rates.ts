// The reference rates of the "Build my PC" benchmark (`pcbench.ts`). Pure data, no DOM.

/**
 * Rate of the reference machine per task (work per second; the drive test in bytes per second), measured by `measureTask` on `referenceRig(task.rig)`.
 * `pcbench.test.ts` checks every task scores about 1000 there: when the sim's balance moves it names the rate to put here.
 */
export const REFERENCE_RATE: Record<string, number> = {
  // everyday
  log: 1.77143,
  calc: 1.77778,
  checksum: 1.22,
  fib: 4.925,
  reverse: 3.37705,
  gcd: 6,
  popcount: 10.6349,
  sort: 7.87342,
  matmul: 13.2105,
  crc: 19.1266,
  // memory
  scan: 1.86139,
  chase: 1.15134,
  stream: 8.31338,
  stencil: 12.1754,
  transpose: 8.24375,
  sieve: 27.6903,
  db: 1.88924,
  hashtab: 4.15318,
  // calculation
  loan: 20.5571,
  wave: 27.2391,
  orbit: 54.2991,
  // network
  page: 5.65385,
  api: 2.51389,
  dns: 6.65517,
  form: 15.2874,
  search: 9.39167,
  upload: 4.45455,
  image: 9.54599,
  video: 6.52263,
  // trust
  secure: 8.21429,
  verify: 5.30435,
  measure: 5.78125,
  encrypt: 18.1667,
  vault: 6.84615,
  rotate: 6.7907,
  attest: 7.69231,
  // accelerators
  vadd: 1444.76,
  saxpy: 1535.58,
  thresh: 1412.8,
  blur3: 2051.24,
  poly: 1567.5,
  mandel: 2922.04,
  sphere: 1701.42,
  perceptron: 24.5617,
  npu: 24.549,
  deep: 27.3074,
  // high-performance
  'hpc-reduce': 64.303,
  'hpc-matmul': 94.5851,
  'hpc-nbody': 125.11,
  'hpc-montecarlo': 45.8425,
  'hpc-sort': 86.5061,
  'hpc-bfs': 32.4277,
  'hpc-fft': 41.4138,
  // the drive test (bytes per second)
  disk: 20_605.2,
};
