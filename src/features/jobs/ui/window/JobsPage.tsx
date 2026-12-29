// What stands under the head of the Jobs window: its tabs and the page that is chosen.
import type { JSX } from 'preact';
import { machinesView } from '@/app/machinesView';
import { PanelTabs } from '@/core/ui/kit/Panel';
import { logTab } from '@/core/ui/panels/logState';
import { contractsTab } from '@/features/economy/ui/contracts/contractsState';
import { ContractsTab } from '@/features/economy/ui/contracts/ContractsTab';
import type { Snapshot } from '@/worker/protocol';
import { Now } from './Now';
import { Past } from './Past';
import { onlyMachine } from './scope';

const NOW = { id: 'now', label: 'Now', icon: 'bolt' } as const,
  PAST = { id: 'past', label: 'History', icon: 'clock' } as const;

function Body({ s }: { s: Snapshot }): JSX.Element {
  const only = onlyMachine();
  if (logTab.value === 'deals') {
    return <ContractsTab s={s} />;
  }
  return logTab.value === 'now' ? (
    <Now s={s} scope={{ machines: machinesView.value.machines, only }} />
  ) : (
    <Past s={s} only={only} />
  );
}

export const JobsPage = ({ s }: { s: Snapshot }): JSX.Element => (
  <>
    <PanelTabs
      label="Jobs"
      tabs={[NOW, contractsTab(), PAST]}
      value={logTab.value}
      onPick={(id) => {
        logTab.value = id;
      }}
    />
    <div class="k-win-body jw-body">
      <Body s={s} />
    </div>
  </>
);
