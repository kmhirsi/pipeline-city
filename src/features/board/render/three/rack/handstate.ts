// How a server stands in the hands (docs/render/rack.md "The hands"): where each thing is, what the player sees in each place, and what the game has there. Pure.
import { PARTS, ROWS, emptyFit, isRow, restOf } from './handparts';
import type * as handpartsTypes from './handparts';
import { shutPose } from './poses';
import type * as posesTypes from './poses';

type Row = handpartsTypes.Row;
type Piece = handpartsTypes.Piece;

export class HandState {
  readonly pose: posesTypes.ServerPose = shutPose();
  /** What the player sees in each place now; `fit`: what the game has there. */
  readonly shown = emptyFit();

  constructor(protected fit: handpartsTypes.Fit) {}

  /** Everything at rest, as the game has it. */
  protected rest(): void {
    Object.assign(this.pose, shutPose());
    for (const row of ROWS) {
      this.shown[row] = [...this.fit[row]];
      this.pose[row] = this.shown[row].map((what) => restOf(row, what));
    }
  }

  protected at({ step, k }: Piece): number {
    const v = this.pose[step];
    return typeof v === 'number' ? v : (v[k] ?? 0);
  }

  protected to({ step, k }: Piece, u: number): void {
    const v = this.pose[step];
    if (typeof v === 'number') {
      Object.assign(this.pose, { [step]: u });
    } else {
      v[k] = u;
    }
  }

  /** Has the game another part here? */
  protected swaps(row: Row, k: number): boolean {
    return this.shown[row][k] !== this.fit[row][k];
  }

  /** Is this part off its rest, or another one than the game's? */
  protected isBusy({ step, k }: Piece): boolean {
    if (!isRow(step)) {
      return this.at({ step, k }) > 0;
    }
    return this.swaps(step, k) || this.at({ step, k }) !== restOf(step, this.shown[step][k] ?? null);
  }

  protected rowBusy(row: Row): boolean {
    return PARTS.some((p) => p.step === row && this.isBusy(p));
  }
}
