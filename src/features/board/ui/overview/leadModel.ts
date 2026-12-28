// The first line of the Machine window: the one thing that matters about this machine now, why, and what its button does. Pure.
import type { HeatFix } from '../../sim/heat/types';
import type { Alert } from '../../sim/alerts/types';
import type { PickerKind } from '@/features/economy/ui/shop/pickerTypes';
import type { PerfItem } from '../perf/perfItems';

export type Act =
  { do: 'boot' } | { do: 'look'; alert: Alert } | { do: 'heat'; fix: HeatFix } | { do: 'shop'; kind: PickerKind };

export interface Lead {
  tone: 'ok' | 'warn' | 'bad' | 'idle';
  head: string;
  text: string;
  /** What the button says and does; null: there is nothing to press. */
  act: (Act & { label: string }) | null;
}

export interface LeadIn {
  name: string;
  powered: boolean;
  /** It is off for a change of parts and starts by itself. */
  starts: boolean;
  /** It runs and has no job. */
  idle: boolean;
  /** What is wrong, the worst first. */
  alerts: readonly Alert[];
  /** The hottest part is near its limit: the words and the button of the Airflow overlay. */
  heat: { head: string; why: string; label: string | null; fix: HeatFix | null; bad: boolean } | null;
  /** The piece that holds the machine back: a part's id, or `router`, `isp`, `lan`. */
  slow: { id: string; reason: string } | null;
  kindOf: (id: string) => PerfItem['kind'] | undefined;
  /** When the shop has a better part of this kind: `now`, from the level of that number, or never. */
  next: (kind: PickerKind) => 'now' | 'never' | number;
}

interface Piece {
  head: string;
  label: string;
  kind: PickerKind | null;
}
const piece = (head: string, label: string, kind: PickerKind | null): Piece => ({ head, label, kind });

const PARTS: Record<PerfItem['kind'], Piece> = {
  cpu: piece('The processor sets the speed.', 'Get a faster CPU', 'cpu'),
  ram: piece('The memory slows it down.', 'Get faster memory', 'ram'),
  storage: piece('The drive slows it down.', 'Get a faster drive', 'storage'),
  gpu: piece('The graphics card sets the speed.', 'Get a faster card', 'gpu'),
  nic: piece('The network port slows it down.', 'Get a faster card', 'nic'),
  npu: piece('The AI card sets the speed.', 'Get a faster card', 'npu'),
  helper: piece('The maths chip sets the speed.', '', null),
};
const OUTSIDE: Record<string, Piece> = {
  lan: piece('The network port slows it down.', 'Get a network card', 'nic'),
  router: piece('The router slows it down.', 'Get a faster router', 'router'),
  isp: piece('The internet plan slows it down.', 'Get a faster plan', 'isp'),
};

/** The overlay's reason has the processor's stalls in brackets: the bar under this line shows them. */
const plainReason = (reason: string): string => reason.replace(/ \(stalled.*\)/u, '');

function slowed({ slow, kindOf, next }: LeadIn): Lead | null {
  const kind = slow === null ? undefined : kindOf(slow.id),
    p = slow === null ? undefined : (OUTSIDE[slow.id] ?? (kind && PARTS[kind]));
  if (slow === null || p === undefined) {
    return null;
  }
  const when = p.kind === null ? 'never' : next(p.kind),
    later = typeof when === 'number' ? ` A better one comes at level ${when}.` : '';
  return {
    tone: 'warn',
    head: p.head,
    text: `${plainReason(slow.reason)}${later}`,
    act: p.kind !== null && when === 'now' ? { do: 'shop', kind: p.kind, label: p.label } : null,
  };
}

/** The alerts about no thing of the world whose press opens a window with the fix (`pickAlert.ts`): what the button says. */
const WINDOWS: Record<string, string> = { breaker: 'Open Room power', 'power-cut': 'See the bill' };

function ofAlert(alert: Alert): Lead {
  const label = WINDOWS[alert.id] ?? (alert.at === null && alert.part === null ? null : 'Show me');
  return {
    tone: alert.level,
    head: `${alert.title}.`,
    text: alert.fix === '' ? alert.text : alert.fix,
    act: label === null ? null : { do: 'look', alert, label },
  };
}

/** What the first line speaks of: a machine that cannot run, one that is off, one that is hot, another warning, then what slows it down. */
export function leadOf(now: LeadIn): Lead {
  const [first] = now.alerts;
  if (first?.level === 'bad') {
    return ofAlert(first);
  }
  if (now.starts) {
    return { tone: 'idle', head: 'Its parts change.', text: 'It starts by itself in a moment.', act: null };
  }
  if (!now.powered) {
    return {
      tone: 'idle',
      head: `${now.name} is off.`,
      text: 'It runs no job until you start it.',
      act: { do: 'boot', label: 'Boot' },
    };
  }
  if (now.heat) {
    const { head, why, label, fix, bad } = now.heat;
    return {
      tone: bad ? 'bad' : 'warn',
      head,
      text: `${why}.`,
      act: fix !== null && label !== null ? { do: 'heat', fix, label } : null,
    };
  }
  if (first) {
    return ofAlert(first);
  }
  return (
    slowed(now) ?? {
      tone: 'ok',
      head: now.idle ? 'It waits for a job.' : 'It runs well.',
      text: 'No part holds it back now.',
      act: null,
    }
  );
}
