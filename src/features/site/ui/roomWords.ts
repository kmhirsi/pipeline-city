// The words of the room's power and air: what a state is, and what a notice is.

export type Tone = 'ok' | 'warn' | 'bad';

export interface State {
  tone: Tone;
  word: string;
  /** What it means, and what the player can do. */
  say: string;
}

export const fmtWatts = (w: number): string => `${Math.round(w).toLocaleString('en-US')} W`;

export interface Alert {
  id: string;
  text: string;
  /** It speaks each time, not once in a while. */
  always?: true;
  /** It is news, not a risk: it comes without the warning sound. */
  mild?: true;
}
