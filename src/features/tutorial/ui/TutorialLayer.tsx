import type { VNode } from 'preact';
import { HeldStep, Offer } from './HeldCards';
import { Pointer } from './Pointer';
import { StepCard } from './TutorialCard';
import { useTutorialCard } from './useTutorialCard';

/**
 * The guided tutorial. The step comes from the snapshot's progress flags (see tutorial.ts), never from a button: the welcome (Next), the
 * explain-only steps and the last card (Got it) have a button; the other steps wait for the player's actions. A step that waits for an action
 * is a card at the side that never dims or covers the scene, with a pointer to the target, and the camera glides there. A step that holds the
 * clock (`view.held`) and the next-lesson offer stand over the dimmed scene. While a step is active its target ids are written to
 * `highlight`, which the renderer rings (and the HUD pulses the Parts button). Install steps open the shelf.
 */
export function TutorialLayer(): VNode | null {
  const view = useTutorialCard();
  if (view.kind === 'none') {
    return null;
  }
  if (view.kind === 'offer') {
    return <Offer cardRef={view.cardRef} />;
  }
  if (view.held !== null) {
    return <HeldStep view={view} at={view.held} />;
  }
  return (
    <>
      <Pointer svgRef={view.svgRef} />
      <StepCard view={view} />
    </>
  );
}
