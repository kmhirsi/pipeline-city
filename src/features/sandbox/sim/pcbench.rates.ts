// The reference rates of the "Build my PC" benchmark (`pcbench.ts`). Pure data, no DOM.

/**
 * Rate of the reference machine per task (work per second; the drive test in bytes per second), measured by `measureTask` on `referenceRig(task.rig)`.
 * `pcbench.test.ts` checks every task scores about 1000 there: when the sim's balance moves it names the rate to put here.
 */
export const REFERENCE_RATE: Record<string, number> = {
  // everyday
  log: 1.63158,
  calc: 1.68421,
  checksum: 1.19608,
  fib: 5.18421,
  reverse: 3.67857,
  gcd: 6.38095,
  popcount: 10.6349,
  sort: 7.06818,
  matmul: 13.3867,
  crc: 17.1705,
  // memory
  scan: 1.87065,
  chase: 1.158,
  stream: 8.40214,
  stencil: 12.4671,
  transpose: 8.24375,
  sieve: 25.7006,
  db: 1.85736,
  hashtab: 4.08239,
  // calculation
  loan: 17.9875,
  wave: 24.5686,
  orbit: 51.875,
  // network
  page: 4.71658,
  api: 2.23457,
  dns: 6.26623,
  form: 13.8542,
  search: 9.2377,
  upload: 4.29381,
  image: 9.1392,
  video: 6.26482,
  // trust
  secure: 8.21429,
  verify: 5.30435,
  measure: 5.78125,
  encrypt: 18.1667,
  vault: 6.675,
  rotate: 6.7907,
  attest: 7.69231,
  // accelerators
  vadd: 1295.62,
  saxpy: 1396.88,
  thresh: 1276.08,
  blur3: 1955.32,
  poly: 1425.92,
  mandel: 2752.3,
  sphere: 1581.32,
  perceptron: 23.5592,
  npu: 23.5469,
  deep: 22.3228,
  // high-performance
  'hpc-reduce': 62.4118,
  'hpc-matmul': 95.6022,
  'hpc-nbody': 125.11,
  'hpc-montecarlo': 99.1556,
  'hpc-sort': 109.248,
  'hpc-bfs': 49.988,
  'hpc-fft': 71.1118,
  // the drive test (bytes per second)
  disk: 20_605.2,
};
