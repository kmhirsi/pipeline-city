// What hangs under the level bar: news of a machine that has come, its cords, and the next step.
import type { JSX } from 'preact';
import { CordsNote } from '@/features/room/ui/place/CordsNote';
import { WholeNews } from '../../whole/WholeNews';
import { Step } from './Step';

/** The next step; over it, the cords of a PC that has just come to a place. */
export const NextLine = (): JSX.Element => (
  <>
    <WholeNews />
    <CordsNote />
    <Step />
  </>
);
