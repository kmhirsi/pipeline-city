// The windows that the room rests behind (`frameGate.ts`).
import { played } from '@/app/store';
import { buildOpen, galleryOpen, shopOpen } from '@/core/ui/state';

/**
 * Gallery or Build my PC (the main menu's, `Hud.tsx`) covers the whole screen with an opaque stage that draws in its own context. The Shop lies over most of
 * the room, and what is left of it is nearly dark: the room stands still there too (the owner's word, 2026-12-29), and the shop has the page's time.
 */
export const roomRests = (): boolean => shopOpen.peek() || (!played.peek() && (galleryOpen.peek() || buildOpen.peek()));
