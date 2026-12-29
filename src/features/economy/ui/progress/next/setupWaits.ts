// A drive or an OS that is not set up: one that lies in Parts, or one that is fitted and that the OS cannot use yet (docs/UI.md "The next step"). Its button opens the
// "Set up" sheet (features/os/OS.md). Pure.
import { getSpec } from '@/features/board/sim/specs';
import { getOsSpec } from '@/features/os/sim';
import { setupOf } from '@/features/os/ui/setup/setupModel';
import type { Snapshot } from '@/worker/protocol';
import { shortName } from '../../shop/pickerText';
import { nameOf, shareOf } from './advice';
import type * as advice from './advice';

type Ask = advice.Ask;
type Advice = advice.Advice;
type Item = Snapshot['inventory'][number];

/** OS 3 and OS 4 earn more on two logical cores or more, and a little less on one. */
const MANY_CORES = 3;

/** One processor with one thread. */
const isSingle = ({ devices }: Snapshot): boolean => {
  const cpus = devices.map((d) => (d.burnt ? undefined : getSpec(d.spec))).filter((x) => x?.kind === 'cpu');
  return cpus.length < 2 && cpus.every((x) => (x.cores ?? 1) * (x.threads ?? 1) === 1);
};

/** The OS of Parts earns more here than the one that runs. */
function isBetterOs(s: Snapshot, item: Item): boolean {
  const tier = getOsSpec(item.spec)?.tier ?? 0;
  return s.os !== null && tier > s.os.tier && (tier < MANY_CORES || !isSingle(s));
}

/** The OS can use this drive: it is a free one, or a faster home. */
const isUsefulDrive = (s: Snapshot, item: Item): boolean =>
  item.kind === 'storage' && item.freeSlots.length > 0 && item.used === undefined && (s.os?.tier ?? 0) > 1;

/** A thing in Parts that waits for its place and its use. */
function inParts(a: Ask): Advice[] {
  const { s, view } = a,
    waits = (i: Item): boolean => s.pendingSwaps.some((p) => p.invId === i.id) || s.setUp?.os?.invId === i.id,
    item = s.inventory
      .filter((i) => !waits(i) && (isBetterOs(s, i) || isUsefulDrive(s, i)))
      .toSorted((x, y) => Number(y.kind === 'os') - Number(x.kind === 'os'))
      .find((i) => {
        const x = setupOf(s, { invId: i.id });
        return x !== null && x.suggested !== null && x.needs.every((n) => n.ok) && x.price <= s.money;
      });
  return item
    ? [
        {
          id: `setup:${item.spec}`,
          weight: 'more',
          cost: item.kind === 'os' ? 0.6 * shareOf(a) : 0.2 * shareOf(a),
          machine: view,
          head: `The ${shortName(item.name)} is not set up`,
          why:
            item.kind === 'os'
              ? `It waits in Parts. One restart puts it in place of ${s.os?.name ?? 'the old one'}, and all files stay.`
              : `It waits in Parts. Choose what ${nameOf(a)} keeps on it.`,
          fix: {
            label: 'Set up',
            act: { go: { to: 'setup', id: item.spec, thing: { invId: item.id }, machine: view } },
          },
        },
      ]
    : [];
}

/** A fitted drive that has no filesystem yet: the OS keeps nothing on it. */
function unformatted(a: Ask): Advice[] {
  const { s, view } = a,
    drive = s.storage.find(
      (d) => d.mount.state === 'unformatted' && !d.hasOs && !d.burnt && (d.bay === undefined || d.bay.role === 'loose'),
    );
  return drive && s.powered && (s.os?.tier ?? 0) > 1
    ? [
        {
          id: `setup:${drive.deviceId}`,
          weight: 'slow',
          cost: 0.2 * shareOf(a),
          machine: view,
          head: `The ${shortName(drive.name)} is not set up`,
          why: 'It has no format, so the OS keeps nothing on it.',
          fix: {
            label: 'Set up',
            act: { go: { to: 'setup', id: drive.spec, thing: { slotId: drive.slot }, machine: view } },
          },
        },
      ]
    : [];
}

export const setupWaits = (a: Ask): Advice[] => [...unformatted(a), ...inParts(a)];
