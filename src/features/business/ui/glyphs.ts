// The icons that only the laptop has (16 units wide, stroked like the shared ones), and which icon stands for a type of client.

import type { Icon } from '@/core/ui/kit/Icons';
import type { ClientType } from '../sim/types';

type KitIcon = Parameters<typeof Icon>[0]['name'];

export const OWN_ICONS = {
  data: ['M3 4c0-1.2 10-1.2 10 0s-10 1.2-10 0z', 'M3 4v8c0 1.2 10 1.2 10 0V4', 'M3 8c0 1.2 10 1.2 10 0'],
  marketing: ['M2.4 6.4v3.2h2.4l5.6 3V3.4l-5.6 3z', 'M12.6 6.2a2.6 2.6 0 0 1 0 3.6', 'M5 9.8l.9 3.6h1.8'],
  market: ['M3 13.5V9M8 13.5V4.5M13 13.5V7'],
  accounts: ['M3 2.4h10v11.2H3z', 'M5.4 5.4h5.2M5.4 8h5.2M5.4 10.6h2.8'],
  servers: ['M2.5 2.8h11v4.4h-11z', 'M2.5 8.8h11v4.4h-11z', 'M4.8 5h.1M7 5h4.2M4.8 11h.1M7 11h4.2'],
  up: ['M3 12 12.4 3.6', 'M7.6 3.4h5v5'],
  down: ['M3 4l9.4 8.4', 'M7.6 12.6h5v-5'],
  flat: ['M2.5 8h11', 'M10 4.5 13.5 8 10 11.5'],
} as const;
type OwnIcon = keyof typeof OWN_ICONS;
export type GlyphName = OwnIcon | KitIcon;

export const isOwn = (name: GlyphName): name is OwnIcon => name in OWN_ICONS;

export const TYPE_ICON: Readonly<Record<ClientType, GlyphName>> = {
  everyday: 'program',
  maths: 'wave',
  data: 'data',
  web: 'globe',
  secure: 'lock',
  compute: 'cpu',
};
