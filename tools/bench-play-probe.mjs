// What `bench-play` puts in the page: the player's save and graphics, and a count of the frames the game draws. These run in the page, before the game.

/** @typedef {{ frames: number[]; work: number[]; long: number[] }} Played */

/** In the page: the save and the graphics, before the game reads them. @param {{ save: string, picture: object }} given */
export const store = ({ save, picture }) => {
  if (localStorage.getItem('pipeline-city.autosave') === null) {
    localStorage.setItem('pipeline-city.autosave', save);
  }
  localStorage.setItem('pipeline-city.graphics', JSON.stringify(picture));
  localStorage.setItem(
    'pipeline-city.graphics.tier',
    JSON.stringify({ mode: 'manual', tier: 'high', reason: 'chosen' }),
  );
};

/**
 * In the page: `__play` holds the record; `drew` says that the canvas was drawn into in this frame, `every` that all of the page's frames count (the shop's
 * scenes: the room may rest behind it, and the player sees the window).
 */
export const record = () => {
  /** @type {{ rec: Played | null, last: number, drew: boolean, every: boolean, start: (every: boolean) => void, stop: () => Played | null }} */
  const play = {
    rec: null,
    last: 0,
    drew: false,
    every: false,
    start: (every) => {
      play.every = every;
      play.rec = { frames: [], work: [], long: [] };
      play.last = 0;
    },
    stop: () => {
      const done = play.rec;
      play.rec = null;
      return done;
    },
  };
  Reflect.set(globalThis, '__play', play);
  const { prototype } = WebGL2RenderingContext;
  const wrap = (/** @type {'drawElements' | 'drawArrays' | 'blitFramebuffer'} */ name) => {
    const draw = prototype[name];
    // @ts-expect-error -- one wrapper for the three: the arguments go on as they came
    prototype[name] = function drawn(...given) {
      play.drew = true;
      Reflect.apply(draw, this, given);
    };
  };
  wrap('drawElements');
  wrap('drawArrays');
  wrap('blitFramebuffer');
};

/**
 * In the page, after `record`: what each frame took. It wraps `requestAnimationFrame`, so the frames a frame limit skips are not counted: a frame
 * counts when its callbacks drew into the canvas, or `every` one does.
 */
export const watch = () => {
  /** @type {{ rec: Played | null, last: number, drew: boolean, every: boolean }} */
  // oxlint-disable-next-line typescript/no-unsafe-assignment -- what `record` put there
  const play = Reflect.get(globalThis, '__play');
  let at = -1,
    work = 0;
  const ask = globalThis.requestAnimationFrame.bind(globalThis);
  const close = () => {
    if (play.rec && (play.drew || play.every)) {
      if (play.last > 0) {
        play.rec.frames.push(at - play.last);
        play.rec.work.push(work);
      }
      play.last = at;
    }
    play.drew = false;
    work = 0;
  };
  globalThis.requestAnimationFrame = (call) =>
    ask((t) => {
      if (t !== at) {
        close();
        at = t;
      }
      const t0 = performance.now();
      call(t);
      work += performance.now() - t0;
    });
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        play.rec?.long.push(Math.round(e.duration));
      }
    }).observe({ type: 'longtask' });
  } catch {
    // (Firefox has no long tasks)
  }
};
