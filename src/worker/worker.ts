/// <reference lib="webworker" />
import { advance, handleMessage, newHost, recordCrash, takeCrash, viewMessage } from './host';
import type { FromSim, ToSim } from './protocol';

const post = (m: FromSim) => {
  postMessage(m);
};
const host = newHost();
/** The time between two calls, and how much of it the ticks may take: the rest is for the snapshot and the player's messages. */
const PERIOD_MS = 100;
const TICKS_MS = 80;
let last = performance.now();

onmessage = (e: MessageEvent<ToSim>) => {
  if (e.data.type === 'init') {
    last = performance.now();
  }
  for (const m of handleMessage(host, e.data)) {
    post(m);
  }
};

// At most ~10 snapshots per second, and only when something advanced.
// A throw (a machine fault, a bug) pauses the sim and posts a crash report instead of throwing again every tick.
setInterval(() => {
  const now = performance.now();
  try {
    const n = advance(host, now - last, { late: () => performance.now() - now > TICKS_MS });
    last = now;
    if (n > 0 && host.business) {
      post(viewMessage(host.business));
    }
  } catch (error) {
    last = now;
    recordCrash(host, error);
  }
  for (const m of takeCrash(host)) {
    post(m);
  }
}, PERIOD_MS);
