import type { JSX } from 'preact';
import { snapshot } from '@/app/store';
import * as netui from './netui';
import { AddressesFold, NatFold, NetHead, OnTheWire, PacketsFold, SpeedLadder } from './NetPanelParts';
import { OffersSection, SpoolSection, TransfersSection, UsbSection } from './NetPanelFlows';

/** The Machine drawer's Network tab: link state, bandwidth ladder, flow stages, offers, transfers, spool, USB fallback. Nothing before a network exists. */
export function NetPanel(): JSX.Element | null {
  const s = snapshot.value;
  const m = s ? netui.netPanel(s) : null;
  if (!m) {
    return null;
  }
  return (
    <div class="stats netpanel">
      <NetHead m={m} />
      <SpeedLadder m={m} />
      <OnTheWire m={m} />
      <PacketsFold m={m} />
      <AddressesFold m={m} />
      <NatFold m={m} />
      <TransfersSection m={m} />
      <OffersSection m={m} />
      <SpoolSection m={m} />
      <UsbSection m={m} />
      {m.retiredKeys > 0 && (
        <div class="kv">
          <span>Retired keys</span>
          <b>{m.retiredKeys}</b>
        </div>
      )}
    </div>
  );
}
