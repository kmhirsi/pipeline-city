// When the Status overlay shows.
import { computed } from '@preact/signals';
import { airflowLens, networkLens, performanceLens, powerLens } from '@/app/hover';
import { serverSight } from '@/app/interaction';
import { inView, machinesView } from '@/app/machinesView';
import { statusOverlay } from '@/app/statusOverlay';
import { leaving } from '@/app/store';
import { buildOpen, galleryOpen, gameMenuOpen, settingsOpen } from '@/core/ui/state';
import { othersInSight, rackStep, viewStep } from '../viewStepNow';

/** One of the exclusive overlays is on: it owns the screen. */
const lensOn = (): boolean => powerLens.value || airflowLens.value || networkLens.value;
/** A screen stands over the game. */
export const covered = (): boolean =>
  gameMenuOpen.value || settingsOpen.value || galleryOpen.value || buildOpen.value || leaving.value;

/** The world id of the rack that the machine in view stands in; null: it is a PC. */
export const rackInView = computed<string | null>(() => {
  const rack = machinesView.value.machines.find((m) => m.id === inView.value)?.rack;
  return rack ? `rack.${rack.id}` : null;
});

/** The list of the USB keys goes with the Status switch alone: the Performance overlay brings the tag, not the keys. */
export const keysShow = (): boolean => statusOverlay.value;

/**
 * The view the overlay shows in, or null while it hides: switched off, under another overlay or a screen, or too close to the board. The Performance
 * overlay has its line on the tag in the room, so there it brings the tag with it. A server's near view is the one of its rack. With the PC in focus out of
 * sight it is the room's while other PCs are in the picture: they have their tags.
 */
export const statusView = computed<'room' | 'case' | null>(() => {
  const atOne = rackStep.value === 'here',
    away = !atOne && othersInSight.value ? 'room' : null,
    step = rackInView.value !== null && atOne ? 'case' : (viewStep.value ?? away),
    wanted = statusOverlay.value || (performanceLens.value && step === 'room');
  return wanted && !lensOn() && !covered() && (step === 'room' || step === 'case') ? step : null;
});

/** The marks of the alerts on the parts show from the case view to the chip, and at a server rack; in the room the tag's count stands for them. */
export const badgesShow = computed<boolean>(() => {
  const step = viewStep.value,
    near = (step !== null && step !== 'room') || rackStep.value === 'here' || serverSight.value !== null;
  return statusOverlay.value && !lensOn() && !covered() && near;
});

/** The marks of the servers that are not in view show in the room and at a rack; over an open server they would lie on its parts. */
export const rackMarks = computed<boolean>(() => {
  const sight = serverSight.value,
    here =
      sight === null ? viewStep.value === 'room' || rackStep.value === 'here' : sight === 'front' || sight === 'rear';
  return statusOverlay.value && !lensOn() && !covered() && here;
});
