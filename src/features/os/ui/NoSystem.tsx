// The OS window of a machine with no operating system: what one does, and the way to the shop.
import type { JSX } from 'preact';
import { Say } from '@/core/ui/kit/say/Say';
import { goTo } from '@/features/jobs/ui/window/goTo';

const getOne = (): void => {
  goTo({ goal: { to: 'shop', kind: 'os' }, machine: null });
};

export const NoSystem = (): JSX.Element => (
  <Say
    tone="idle"
    head="No system is installed."
    text="With one, the machine takes the next job by itself. Buy it, then put it on a drive."
    label="Get a system"
    go={getOne}
  />
);
