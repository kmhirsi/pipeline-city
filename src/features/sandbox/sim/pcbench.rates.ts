// The reference rates of the "Build my PC" benchmark (`pcbench.ts`). Pure data, no DOM.

/**
 * Rate of the reference machine per task (work per second; the drive test in bytes per second), measured by `measureTask` on `referenceRig(task.rig)`.
 * `pcbench.test.ts` checks every task scores about 1000 there: when the sim's balance moves it names the rate to put here.
 */
export const REFERENCE_RATE: Record<string, number> = {
  // everyday
  log: 2.13793,
  calc: 2.2069,
  checksum: 1.45238,
  fib: 6.7931,
  reverse: 4.38298,
  gcd: 7.44444,
  popcount: 12.4074,
  sort: 7.58537,
  matmul: 14.5507,
  crc: 18.4268,
  // memory
  scan: 1.95833,
  chase: 1.17843,
  stream: 8.68015,
  stencil: 13.1772,
  transpose: 8.7351,
  sieve: 27.1646,
  db: 1.88043,
  hashtab: 4.17733,
  // calculation
  loan: 19.7123,
  wave: 26.3789,
  orbit: 53.5484,
  // network
  page: 4.92737,
  api: 2.44595,
  dns: 6.65517,
  form: 14.7778,
  search: 9.97345,
  upload: 4.5027,
  image: 9.29769,
  video: 6.44309,
  // trust
  secure: 8.21429,
  verify: 5.30435,
  measure: 5.78125,
  encrypt: 18.1667,
  vault: 6.675,
  rotate: 6.7907,
  attest: 7.69231,
  // accelerators
  vadd: 1375.49,
  saxpy: 1482.99,
  thresh: 1354.74,
  blur3: 2020.74,
  poly: 1513.82,
  mandel: 2859.07,
  sphere: 1659.41,
  perceptron: 24.2521,
  npu: 24.2395,
  deep: 22.3228,
  // high-performance
  'hpc-reduce': 62.41,
  'hpc-matmul': 95.6,
  'hpc-nbody': 125.11,
  'hpc-montecarlo': 98.4265,
  'hpc-sort': 104.393,
  'hpc-bfs': 44.6417,
  'hpc-fft': 64.7246,
  // the drive test (bytes per second)
  disk: 20_605.2,
};
