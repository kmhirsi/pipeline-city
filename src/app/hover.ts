import { signal } from '@preact/signals';

// Shared contract between src/render (writes) and src/ui (reads).
// `id` is a device spec id or board region id; x/y are client pixel coords.
export interface Hover {
  id: string;
  x: number;
  y: number;
}
export const hover = signal<Hover | null>(null);

// Screen space (CSS px) covered by UI panels, written by the UI and read by the camera so that the board is
// framed in the free area (the overview shows the whole board, not hidden behind the shop drawer).
export interface Inset {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
export const viewInset = signal<Inset>({ top: 0, right: 0, bottom: 0, left: 0 });
/** The card in the top corner of the screen (the guide's), px: it takes nothing of the view, but the boxes over the room keep clear of it. Null: none. */
export const cornerCard = signal<{ x: number; y: number; w: number; h: number } | null>(null);

// The power lens (docs/render/power.md): the UI's button and the P key write it, the renderer draws it.
export const powerLens = signal(false);
// The airflow lens (room.md "The airflow lens"): the A key and the fan button write it. It shares the screen with the power lens, so the two exclude each other.
export const airflowLens = signal(false);
/** The two ends of the airflow lens's colours, in whole °C: the renderer writes them, the boxes show them. Null: the lens is off. */
export const heatEnds = signal<readonly [number, number] | null>(null);
// The network lens (docs/render/net.md "The network lens"): the N key and the network button write it. It darkens the room as the others do, so only one lens is on.
export const networkLens = signal(false);
// The performance lens (docs/UI.md "Performance overlay"): the E key and its button write it, the UI draws it over the picture. It does not darken the room.
export const performanceLens = signal(false);
// One lens is on at a time: each turns the others off.
const LENSES = [powerLens, airflowLens, networkLens, performanceLens];
for (const lens of LENSES) {
  lens.subscribe((v) => {
    if (v) {
      for (const other of LENSES.filter((x) => x !== lens)) {
        other.value = false;
      }
    }
  });
}

// Set by the UI when a board element is clicked (render writes, ui reads).
export const selected = signal<string | null>(null);

/** Board scenery, fixed sockets, and the room's monitor and window, which the player cannot act on: no hover ring, no tooltip, no card. */
export const INERT_REGIONS: ReadonlySet<string> = new Set([
  'monitor',
  'pcie',
  'chipset',
  'io',
  'm2',
  'sata',
  'bat',
  'audio',
  'hex',
  'qr',
  'window',
]);
