// The pad (`core/render/three/pad.ts`) on the game's canvas (board3d.ts), and the hover: the name and the outline of what the mouse is over
// (nothing while a press runs or a part is carried).
import { hover } from '@/app/hover';
import { placeDrag, placeHand, placeOver } from '@/app/placeHand';
import { attachPad } from '@/core/render/three/paddom';
import type { Drag3D } from '../drag3d';
import { gestures } from './gestures';
import { overLaptopScreen } from './laptop';
import type { PlaceHand } from './placehand';
import { idAt, pullsAt } from './pointer';
import { fitted } from './press';
import type { Scope } from './world';

/** The pad's pointers on the canvas, the hover with them. */
export function openPointers(s: Scope, lift: Drag3D, places: PlaceHand): ReturnType<typeof attachPad> {
  const { canvas } = s.stage;
  const pointers = attachPad(canvas, gestures(s, lift, places));
  canvas.addEventListener('pointermove', (e) => {
    if (placeHand.peek()) {
      // (a drag of a whole machine follows its own pointer)
      if (!placeDrag.peek()) {
        places.point(pointers.core.busy ? null : { clientX: e.clientX, clientY: e.clientY });
      }
      canvas.style.cursor = placeOver.peek() === null ? '' : 'pointer';
      return;
    }
    if (pointers.core.busy || lift.busy) {
      return;
    }
    const id = idAt(s, e, { raw: false, grab: true });
    // (at the laptop's screen its outline and its name would only lie over the picture)
    const on = id !== null && id !== '' && !overLaptopScreen(s, id);
    hover.value = on ? { id, x: e.clientX, y: e.clientY } : null;
    let cursor = '';
    if (on) {
      // (the open hand: a drag takes it at once)
      const plug = id.startsWith('cable.');
      cursor = ((plug || id.startsWith('key:')) && !fitted(id)) || (plug && pullsAt(s, e, id)) ? 'grab' : 'pointer';
    }
    canvas.style.cursor = cursor;
  });
  canvas.addEventListener('pointerleave', () => {
    if (placeHand.peek() && !placeDrag.peek()) {
      places.point(null);
      placeOver.value = null;
    }
    if (!pointers.core.busy) {
      hover.value = null;
    }
  });
  return pointers;
}
