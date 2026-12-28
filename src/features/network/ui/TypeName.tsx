// A type of client at the head of its row in the Traffic window: its logo, as on the laptop, its name and what it wants.

import type { JSX } from 'preact';
import { TYPE_ICON } from '@/features/business/ui/glyphs';
import { Glyph } from '@/features/business/ui/parts';
import type { PortRow } from './portTableModel';

export function TypeName({ row }: { row: PortRow }): JSX.Element {
  return (
    <div class="tr-type" title={`Port ${row.port} of the router`}>
      <span class="tr-logo">
        <Glyph name={TYPE_ICON[row.client]} size={20} />
      </span>
      <b>{row.name}</b>
      <span class="pt-wants">{row.wants}</span>
    </div>
  );
}
