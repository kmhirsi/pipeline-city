// The sandbox's tools in the top centre tab: the machine tools, and the level with its jobs.
import type { JSX } from 'preact';
import type { Snapshot } from '@/worker/game/game';
import { SandboxJobs } from './SandboxJobs';
import { SandboxTools } from './SandboxTools';

export function SandboxBar({ s }: { s: Snapshot }): JSX.Element {
  return (
    <>
      <SandboxTools s={s} />
      <SandboxJobs s={s} />
    </>
  );
}
