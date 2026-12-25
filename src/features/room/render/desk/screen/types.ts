// The types that the monitor's screen files share.

export type Ctx = CanvasRenderingContext2D;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** A square: its top left corner and its side. */
export interface Square {
  x: number;
  y: number;
  s: number;
}

/** How a line reads: as text, good, take care, bad. */
export type Tone = 'plain' | 'ok' | 'warn' | 'bad';

/** The look of an OS, or of the firmware. */
export interface Look {
  /** The ground. */
  bg: string;
  ink: string;
  dim: string;
  accent: string;
  /** An empty cell, a card. */
  tile: string;
  /** What is written on the accent. */
  on: string;
  /** The text monitor's one ink. */
  mono: string;
  /** Good, take care, bad. */
  tones: Record<Exclude<Tone, 'plain'>, string>;
}

export interface FirmwareModel {
  kind: 'firmware';
  /** The firmware's own line (`PCH BIOS 1.0`), or ''. */
  maker: string;
  /** The parts that passed POST, without their `OK` (`RAM 64K`). */
  checks: string[];
  /** The state in large type (`NO BOOT MEDIA`), or '' while POST still lists its checks. */
  title: string;
  tone: Tone;
  /** The lines under the state: a hint, the job's output. */
  lines: string[];
  /** The boot's progress in steps of 1/24, or null when nothing loads. */
  progress: number | null;
}

/** The two monitors: the terminal and the graphics one. */
export type MonitorKind = 'text' | 'graphics';

/** What a 3D monitor shows: the monitor it is for, the canvas, its drawn part, and the count of its drawings. */
export interface ScreenImage {
  kind: MonitorKind;
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  rev: number;
}
