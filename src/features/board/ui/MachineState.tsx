// The state of the machine in view, under its name in the Machine drawer: a machine that takes no clients says when it is empty.
import type { JSX } from 'preact';
import { inView, machinesView } from '@/app/machinesView';
import { statusChip } from '@/core/ui/logic';
import { drainWord } from '@/core/ui/logicMachine';
import type { Snapshot } from '@/worker/protocol';

export function MachineState({ s }: { s: Snapshot }): JSX.Element {
  const m = machinesView.value.machines.find((x) => x.id === inView.value),
    drain = m ? drainWord(m) : null,
    { level, text } = drain ? { level: drain.tone, text: drain.word } : statusChip(s);
  return (
    <>
      <i class={`k-led ${level}`} aria-hidden="true" /> {text}
    </>
  );
}
