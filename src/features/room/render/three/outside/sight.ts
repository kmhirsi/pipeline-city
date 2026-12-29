// Does the eye see the window at all? `view.ts` asks the GPU, with an occlusion query on the window's quad, drawn after what stands before it.
// The case often fills the frame, and the city behind it would be drawn for nothing. The answer comes a frame or more late, so it only counts
// while the eye stands still: when the eye moves the city is drawn at once, and nothing pops. When a thing moves off the window the picture
// drawn last still fits the eye, and the next is drawn as soon as the answer comes.

/** Does the view draw the city at all? Not when the window is off the room, nor when its quad is hidden (the debug overlay's Hide city). */
export const outsideDraws = (parent: boolean, visible: boolean): boolean => parent && visible;

/** The part of WebGL2 a query takes. */
export type QueryGL = Pick<
  WebGL2RenderingContext,
  | 'createQuery'
  | 'deleteQuery'
  | 'beginQuery'
  | 'endQuery'
  | 'getQueryParameter'
  | 'ANY_SAMPLES_PASSED_CONSERVATIVE'
  | 'QUERY_RESULT'
  | 'QUERY_RESULT_AVAILABLE'
>;

/**
 * The frames from an answer to the next question. Firefox stops the page at each look at a query until the GPU process has caught up (2 to 3 ms, and
 * the whole of any wait in the driver), so a window that shows is not asked about at every frame.
 */
const REST = 15;

export class Sight {
  /** The window is hidden from the eye as it stands. */
  hidden = false;
  private query: WebGLQuery | null = null;
  /** The next draw of the quad may be asked about; it is being asked about; its answer has not come. */
  private armed = false;
  private asking = false;
  private waiting = false;
  /** The frames since the query ended. The GPU is asked only after two: Firefox blocks on a query that is not done. */
  private age = 0;
  /** The frames until the next question. */
  private rest = 0;
  /** The context is lost: no call goes to the GPU. */
  private lost = false;

  /** The context was lost: its query is gone with it (never read or deleted). The window counts as seen until a new answer comes. */
  lose(): void {
    this.lost = true;
    this.query = null;
    this.hidden = false;
    this.armed = false;
    this.asking = false;
    this.waiting = false;
    this.age = 0;
    this.rest = 0;
  }

  /** The context is back: the next query is a new one. */
  restore(): void {
    this.lost = false;
  }

  /** The view is gone: frees the query (a lost context took it already). */
  dispose(gl: QueryGL): void {
    if (this.query && !this.lost) {
      gl.deleteQuery(this.query);
    }
    this.lose();
  }

  /** Each frame, before anything is drawn: hears the answer if it has come. `moved`: the eye is not where it was last frame. */
  frame(gl: QueryGL, moved: boolean): void {
    if (this.lost) {
      return;
    }
    if (moved) {
      // (an answer to come is about the old eye: it is never read, and the next question takes its query)
      this.hidden = false;
      this.waiting = false;
      this.armed = false;
      this.rest = 0;
      return;
    }
    if (this.waiting) {
      this.age++;
      this.hear(gl);
    } else {
      this.rest--;
    }
    this.armed = !this.waiting && this.rest <= 0;
  }

  /** Takes the answer, if it has come. */
  private hear(gl: QueryGL): void {
    const { query } = this;
    if (this.age >= 2 && query && Boolean(gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE))) {
      this.waiting = false;
      this.rest = REST;
      const seen = Boolean(gl.getQueryParameter(query, gl.QUERY_RESULT));
      this.hidden = !seen;
    }
  }

  /** Just before the quad's draw. */
  begin(gl: QueryGL): void {
    if (this.lost || !this.armed) {
      return;
    }
    this.armed = false;
    this.asking = true;
    gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, (this.query ??= gl.createQuery()));
  }

  /** Just after the quad's draw. */
  end(gl: QueryGL): void {
    if (this.lost || !this.asking) {
      return;
    }
    this.asking = false;
    this.waiting = true;
    this.age = 0;
    gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE);
  }
}
