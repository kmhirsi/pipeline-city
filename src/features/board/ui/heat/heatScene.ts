// What the Airflow overlay needs of a 3D world. The game's world and Build my PC's stage each give one.
import type { PerfScene } from '../perf/perfScene';
import type { HeatBox } from './heatBoxes';

/** `room`: a box at each machine; `rack`: one at each server of a rack; `near`: the tags and the card of the open machine; null: too close, nothing shows. */
export type HeatLevel = 'room' | 'rack' | 'near' | null;

export interface HeatScene extends Pick<PerfScene, 'moved' | 'boxOf' | 'rectOf' | 'free' | 'blocked'> {
  /** How near the camera is now. Read in an effect: it may read signals. */
  level: () => HeatLevel;
  /** The world id of the machine in view: its case, or its place in the rack. */
  home: () => string;
  /** The boxes of the machines. Read in a computed. */
  boxes: (level: 'room' | 'rack') => HeatBox[];
}
