// A network card that does nothing: the cable is in the slower jack of the board, or of another card. The machine has the speed of the jack that the cable is in. Pure.
import type { Snapshot } from '@/worker/game/types';
import { getSpec } from '../specs';
import type { Alert } from './types';
import { alertOf } from './words';

/** The speed of a network card, Mbit/s; 0 for another part. */
function cardMbps(spec: string): number {
  const s = getSpec(spec);
  return s?.kind === 'nic' ? s.mbps : 0;
}

const speed = (mbps: number): string => (mbps >= 1000 ? `${mbps / 1000} Gbit/s` : `${mbps} Mbit/s`);

export function jackAlerts({ net: { port }, devices, board }: Pick<Snapshot, 'net' | 'devices' | 'board'>): Alert[] {
  const [best] = devices
      .filter((d) => d.kind === 'nic' && !d.burnt)
      .toSorted((a, b) => cardMbps(b.spec) - cardMbps(a.spec)),
    used = devices.find((d) => d.id === port.deviceId),
    now = used ? cardMbps(used.spec) : board.features.ethernetMbps; // (the speed of the jack, not of a card that is hot now)
  if (!best || port.kind === null || cardMbps(best.spec) <= now) {
    return [];
  }
  return [
    alertOf({
      id: 'card-unused',
      level: 'warn',
      title: 'Network card not in use',
      text: `The network cable is in a jack of ${speed(now)}. The ${best.name} can do ${speed(cardMbps(best.spec))}.`,
      fix: 'Pull the network cable out and plug it into the card.',
      part: best.id,
      at: best.id,
    }),
  ];
}
