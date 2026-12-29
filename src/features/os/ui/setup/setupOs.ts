// An OS on the "Set up" sheet: what it needs, which drive it goes on, and what stays (../../OS.md "The Set up sheet"). Pure.
import { getSpec } from '@/features/board/sim/specs';
import { ramOf } from '@/features/economy/ui/progress/next/ramFor';
import { slotFor } from '@/features/economy/ui/progress/next/fitFix';
import { shortName } from '@/features/economy/ui/shop/pickerText';
import type { OsSpec } from '@/features/os/sim/specs';
import type { Snapshot } from '@/worker/game/types';
import * as facts from './setupFacts';
import type { Choice, Need, Setup } from './setupTypes';

type Extra = Pick<Setup, 'parts' | 'buy' | 'price'> & { need: Need; step: string | null };

const NOTHING = { parts: [], buy: [], price: 0, step: null };

/** The memory that the OS needs: what is there, a spare stick, or one to buy. */
function memory(s: Snapshot, os: OsSpec): Extra {
  const have = facts.memoryOf(s),
    [want, has] = [os.minRamBytes / facts.KIB, have / facts.KIB];
  if (have >= os.minRamBytes) {
    return { ...NOTHING, need: { ok: true, name: 'Memory', text: `${has}K, it needs ${want}K` } };
  }
  const stick = ramOf(s, want),
    slotId = stick ? slotFor(s, stick.specId) : undefined;
  if (!stick || slotId === undefined) {
    return { ...NOTHING, need: { ok: false, name: 'Memory', text: `It needs ${want}K, and you have ${has}K` } };
  }
  const name = shortName(stick.name),
    lacks = `It needs ${want}K, and you have ${has}K.`,
    step = `Fit ${name}`;
  return stick.state === 'crate' && stick.invId !== undefined
    ? {
        need: { ok: true, name: 'Memory', text: `${lacks} Your spare ${name} goes in too` },
        parts: [{ invId: stick.invId, slotId }],
        buy: [],
        price: 0,
        step,
      }
    : {
        need: { ok: true, name: 'Memory', text: `${lacks} A new ${name} goes in too` },
        parts: [],
        buy: [{ id: stick.specId, slotId }],
        price: stick.price ?? 0,
        step,
      };
}

function processor(s: Snapshot, os: OsSpec): Need[] {
  if (os.needsMmu !== true) {
    return [];
  }
  const cpu = s.devices.find((d) => d.kind === 'cpu' && !d.burnt),
    ok = facts.hasMmu(s);
  return [
    {
      ok,
      name: 'Processor',
      text: ok ? shortName(cpu?.name ?? '') : 'It needs virtual memory: Tiny-5F or better',
    },
  ];
}

/** The files of clients in this machine, in words, or none. */
function filesStay(s: Snapshot): string[] {
  const n = s.storage.reduce((sum, d) => sum + facts.clientFiles(d), 0);
  return n === 0 ? [] : [`${n} client file${n === 1 ? ' is' : 's are'} kept`];
}

const tierAt = (homes: readonly facts.Home[], slot: string): number => homes.find((d) => d.slot === slot)?.tier ?? 0;

/** What the player reads beside a drive that the OS can go on. */
function homeText(s: Snapshot, os: OsSpec, d: facts.Home): string {
  const now = s.storage.find((x) => x.hasOs);
  if (d.slot === now?.slot) {
    return `It takes the place of ${facts.osNow(s)?.name ?? 'the old one'}.`;
  }
  const isFast = now !== undefined && d.tier > (getSpec(now.spec)?.tier ?? 0);
  return now && os.fsTier >= 2
    ? `${isFast ? 'It starts faster. ' : ''}The ${shortName(now.name)} is free for files then.`
    : 'It starts from here.';
}

export function osSetup(s: Snapshot, item: { id: string; wish?: string | undefined }, os: OsSpec): Setup | null {
  const homes = facts.homesOf(s),
    old = facts.osNow(s);
  if (homes.length === 0) {
    return null;
  }
  const ram = memory(s, os),
    needs = [...processor(s, os), ram.need],
    files = filesStay(s),
    drops = files.length > 0 && os.fsTier < 2 ? `${os.name} cannot keep the files of clients.` : null,
    choices = homes.map((d): Choice => ({
      id: d.slot,
      name: d.name,
      text: homeText(s, os, d),
      why: drops ?? (old?.id === os.id && s.os?.slot === d.slot ? 'It is on this drive now.' : facts.homeWhy(os, d)),
      order: { os: { invId: item.id, slotId: d.slot } },
      after: [],
      keeps: [...files, ...(old ? [`${old.name} goes to Parts`] : [])],
      steps: [...(ram.step === null ? [] : [ram.step]), old ? `Replace ${old.name}` : `Install ${os.name}`],
      returnsJobs: old !== undefined,
    })),
    open = choices.filter((c) => c.why === null),
    here = open.find((c) => c.id === item.wish) ?? open.find((c) => c.id === s.os?.slot),
    [fast] = open.toSorted((a, b) => tierAt(homes, b.id) - tierAt(homes, a.id));
  return {
    title: os.name,
    gain: os.gain,
    question: 'Which drive does it go on?',
    choices,
    suggested: (here ?? fast)?.id ?? null,
    needs,
    parts: ram.parts,
    buy: ram.buy,
    price: ram.price,
    live: false,
  };
}
