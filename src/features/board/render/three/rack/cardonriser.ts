/* oxlint-disable import/max-dependencies -- the PC's cards and their motion on a slot of the server */
// A card on a server's riser (docs/render/rack.md "Inside a server"): the PC's own card, moved by the PC's own motion (`buildmotion.ts`). It is the card without its
// dies, merged, until the camera comes near: then the card with its dies is built, a step a picture, and takes its place.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { motionFor, motionSeconds, poseAt, solidAt } from '../buildmotion';
import { card3dSteps } from '../card3d';
import type * as cardtypes from '../cardtypes3d';
import type * as fansTypes from '../fans3d';
import { fixingsOf, workFixings } from '../motion/fixings';
import { cardNearSteps } from '../showcase/closeup';
import type * as closeupTypes from '../showcase/closeup';
import { onFirstSlot } from './cardspot';
import type * as cardspotTypes from './cardspot';
import { settled, settledSteps } from './kit';
import { Solid } from './moving';
import { Near, boxIn } from './near';
import type * as nearTypes from './near';

/** The zoom from which a card has its dies: before its cooler starts to go. */
const NEAR = 0.32;

type Plain = Pick<cardtypes.Card3D, 'root' | 'spins'>;

/** The PC's card without its die art, merged, in steps: its fans and what holds it still move. */
function* plainCard(card: cardspotTypes.ServerCard): Generator<void, Plain> {
  const { root, spins } = yield* card3dSteps(
    { ...card, slot: 0 },
    (parent) => {
      const none = new Group();
      parent.add(none);
      return none;
    },
    {},
  );
  yield;
  for (const { rotor } of spins) {
    settled(rotor);
    rotor.userData['spin'] = true;
  }
  for (const o of fixingsOf(root, [root], '')) {
    o.userData['live'] = true;
  }
  // (a network card's parts have ids for the PC's hand: a merge leaves those)
  root.traverse((o) => {
    delete o.userData['id'];
  });
  return { root: yield* settledSteps(root), spins };
}

/** Runs a build in steps, each step with the PC's layout its cards are made for. */
function* onSlot<T>(run: Generator<void, T>): Generator<void, T> {
  for (;;) {
    const step = onFirstSlot(() => run.next());
    if (step.done === true) {
      return step.value;
    }
    yield;
  }
}

/** What a card on a riser is built with: the art of its dies (none for a card that never shows them), and who hears of the card with its dies. */
interface CardFit {
  host?: closeupTypes.NearHost | undefined;
  prepare?: nearTypes.Prepare | undefined;
  made: (root: threeTypes.Object3D) => void;
}

export class CardOnRiser {
  readonly root = new Group();
  readonly spins: fansTypes.Spin[];
  private readonly plain: threeTypes.Object3D;
  private readonly near: Near;
  private readonly solid: Solid;
  private readonly fixings: threeTypes.Object3D[];
  private readonly motion;
  private steps: Generator<void, cardtypes.Card3D> | null = null;
  private live: threeTypes.Object3D | null = null;
  /** Whether the card with its dies may draw, or null: it may. */
  private ready: (() => boolean) | null = null;
  private at = -1;

  constructor(
    space: threeTypes.Object3D,
    private readonly card: cardspotTypes.ServerCard,
    private readonly o: CardFit & { plain: Plain },
  ) {
    const { root, spins } = o.plain;
    this.plain = root;
    this.spins = [...spins];
    this.motion = motionFor(card.kind);
    this.root.name = `server card ${card.visual}`;
    this.root.add(root);
    space.add(this.root);
    this.near = new Near(space, boxIn(space, root), NEAR);
    this.solid = new Solid([this.root]);
    this.fixings = fixingsOf(root, [root], '');
  }

  pose(u: number): void {
    if (u !== this.at) {
      this.at = u;
      const s = u * motionSeconds(this.motion);
      workFixings(this.fixings, this.motion, s);
      this.root.position.set(...poseAt(this.motion, s).offset);
      this.solid.set(solidAt(this.motion, s));
    }
  }

  see(view: nearTypes.View): void {
    const { host } = this.o;
    if (!host) {
      return;
    }
    if (this.near.see(view) && !this.live) {
      const step = (this.steps ??= onSlot(cardNearSteps(host, { ...this.card, slot: 0 }))).next();
      if (step.done === true) {
        this.take(step.value);
      }
    }
    if (this.live) {
      const on = this.near.on && (this.live.visible || this.ready?.() !== false);
      this.live.visible = on;
      this.plain.visible = !on;
    }
  }

  /** The card with its dies is built. */
  private take({ root, spins }: cardtypes.Card3D): void {
    this.live = root;
    this.spins.push(...spins);
    this.fixings.push(...fixingsOf(root, [root], ''));
    // (it holds as the plain one does now)
    workFixings(this.fixings, this.motion, Math.max(0, this.at) * motionSeconds(this.motion));
    root.visible = false;
    this.root.add(root);
    this.o.made(root);
    this.ready = this.o.prepare?.([root]) ?? null;
  }
}

/** The card in a slot's space (`slotSpace`), in steps. */
export function* cardSteps(
  space: threeTypes.Object3D,
  card: cardspotTypes.ServerCard,
  o: CardFit,
): Generator<void, CardOnRiser> {
  return new CardOnRiser(space, card, { ...o, plain: yield* onSlot(plainCard(card)) });
}
