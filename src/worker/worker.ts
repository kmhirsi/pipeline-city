/// <reference lib="webworker" />
import { advance, handleMessage, newHost, recordCrash, takeCrash } from './host';
import type { FromSim, ToSim } from './protocol';
import { ViewSender } from './viewSender';

const host = newHost();
const sender = new ViewSender();
/** Posts a message; a full view goes as what is new in it, and the copy of the memory in it is handed over and not copied again. */
const post = (full: FromSim) => {
  const m = full.type === 'snapshot' ? sender.pack(full) : full;
  postMessage(m, m.type === 'view' && m.parts.ram ? [m.parts.ram.image.buffer] : []);
};
/** The time between two calls, and how much of it the ticks may take: the rest is for the snapshot and the player's messages. */
const PERIOD_MS = 100;
const TICKS_MS = 80;
let last = performance.now();
/** When the last view after a time of play was made. */
let seen = last;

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
      post(sender.next(host.business, now - seen));
      seen = now;
    }
  } catch (error) {
    last = now;
    recordCrash(host, error);
  }
  for (const m of takeCrash(host)) {
    post(m);
  }
}, PERIOD_MS);
