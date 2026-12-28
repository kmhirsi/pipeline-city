// The first line of the Network tab: is the link up, and if it is full, the piece to change. Pure.
import type { PickerKind } from '@/features/economy/ui/shop/pickerTypes';
import type { NetPanelModel } from './netui';

interface NetSay {
  tone: 'ok' | 'warn' | 'bad';
  head: string;
  text: string;
  /** The button: the shop at this kind of part. */
  go: { label: string; kind: PickerKind } | null;
}

const DOWN: Record<string, string> = {
  'No service': 'There is no internet yet.',
  'No cable': 'The network cable is not plugged in.',
  'Setup needed': 'The system cannot use the network yet.',
  'Link down': 'The network is down.',
};
const BUY: Record<string, { label: string; kind: PickerKind }> = {
  port: { label: 'Get a network card', kind: 'nic' },
  router: { label: 'Get a faster router', kind: 'router' },
  isp: { label: 'Get a faster plan', kind: 'isp' },
  disk: { label: 'Get a faster drive', kind: 'storage' },
};

const upperFirst = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** `canBuy`: the shop has a better part of this kind now. */
export function netSay(m: NetPanelModel, canBuy: (kind: PickerKind) => boolean): NetSay {
  const down = DOWN[m.chip.text];
  if (down !== undefined) {
    const why = m.reason === null || m.reason === '' ? m.chip.title : `${upperFirst(m.reason)}.`;
    return { tone: m.chip.level === 'bad' ? 'bad' : 'warn', head: down, text: why, go: null };
  }
  const full = m.chip.level === 'warn' || m.uploadsWaiting > 0;
  if (!full) {
    return { tone: 'ok', head: 'The network works.', text: 'Jobs come in and answers go out by themselves.', go: null };
  }
  const buy = BUY[m.ladder.binding ?? ''];
  return {
    tone: 'warn',
    head: 'The network is full.',
    text: `Jobs wait for their turn. ${m.advice ?? ''}`.trim(),
    go: buy && canBuy(buy.kind) ? buy : null,
  };
}
