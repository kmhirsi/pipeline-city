import { signal } from '@preact/signals';

// Shared contract between src/render and src/ui for the assembly/onboarding UX.
// World element ids (render owns them; see docs/render/interact.md): slot ids, device ids,
// 'cable.atx' | 'cable.cpu' | 'cable.video',
// 'key:<keyId>' for keys on the desk's heap, 'usb' (the USB port), 'power' (the power button),
// 'psu', 'tray' (the key heap with no key to take). Parts are dragged out of the HTML inventory via beginPartDrag (src/render/board/board.ts).

/** Ids the UI wants pulsed in the world (tutorial target). Render READS, UI WRITES. */
export const highlight = signal<string[]>([]);

/** What the guide's step asks for, in one line. A window that lies over the guide's card says it in its place. The guide WRITES, windows read. */
export const guideLine = signal('');

/** What the player is dragging right now. Render WRITES, UI may read (e.g. to hide the shop). */
export interface Dragging {
  kind: 'part' | 'cable' | 'key';
  id: string;
  /** A part lifted off the board (installed device `id`): the shelf stays open as the place to drop it and unmount it. */ fromBoard?: boolean;
}
export const dragging = signal<Dragging | null>(null);

/** The pointer of a part lifted off the board is over the inventory shelf (a drop there unmounts it). Render WRITES, UI reads. */
export const overInventory = signal(false);

/** A shelf part was let go over its socket and still goes in: the shelf stays away until it is seated. Render WRITES, UI reads. */
export const landing = signal(false);

/** A new board or case is being made ready and moved in: the PC's tag says so. Render WRITES, UI reads. */
export const fitting = signal(false);

/** The view of the server in view that the camera is at: its front, its inside, its processors, its cards or its rear; null: somewhere else. Render WRITES, UI reads. */
export const serverSight = signal<'front' | 'open' | 'cpu' | 'cards' | 'rear' | null>(null);

/**
 * Bumped by the renderer (at most once per frame, only when something changed): the camera panned, zoomed, flew or was
 * reframed, the canvas resized, or the world layout changed (board tier, device install/uninstall, cables, tray and held
 * keys, OS badge). Read it in an effect and call `anchorOf(id)` (src/render/board/board.ts) to recompute screen positions.
 * Render WRITES, UI reads.
 */
export const cameraRev = signal(0);
