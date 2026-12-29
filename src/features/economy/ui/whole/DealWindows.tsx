// The windows of a deal over a whole machine: a new PC, a copy, a sale. Each is shut until something opens it.
import type { JSX } from 'preact';
import { CopyWindow } from '../copy/CopyWindow';
import { NewPcWindow } from '../newPc/NewPcWindow';
import { SellWindow } from './SellWindow';

export const DealWindows = (): JSX.Element => (
  <>
    <NewPcWindow />
    <CopyWindow />
    <SellWindow />
  </>
);
