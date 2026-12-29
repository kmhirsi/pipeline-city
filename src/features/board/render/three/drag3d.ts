/* oxlint-disable import/max-dependencies -- the one gesture that all the pieces of `drag/` make */
// Dragging parts in the 3D world (the 2D rules are in docs/render/interact.md, "Interaction"): a part from the inventory onto a socket, an installed
// part back to the inventory shelf, a key to the USB port, a cable's plug in or out of its socket. A cable with a rig is held in the scene by the
// plug hand (plughand3d.ts: the plug follows the pointer, slides in, pulls out); this keeps the gesture, the label and the messages (DOM). The
// targets are outlined by board3d.ts. The pieces: `drag/`.
import { selected } from '@/app/hover';
import { dragging, landing, overInventory } from '@/app/interaction';
import { playCue } from '@/app/audio/engine';
import { disconnectCable, snapshot } from '@/app/store';
import { OUTSIDE } from '@/features/board/sim/cableList';
import { needsOff } from '@/features/economy/ui/shop/cableActions';
import { liveRefusal } from './drag/device';
import { finishHeld, finishPart } from './drag/finish';
import { follow } from './drag/gesture';
import type * as gestureTypes from './drag/gesture';
import { DragLabels } from './drag/labels';
import { moveHeld } from './drag/move';
import { outlined } from './drag/targets';
import type { Dev, DragEnv, Held, Release } from './drag/types';

export { deviceOf } from './drag/device';

const NO_EJECT = new Set(['loading', 'running', 'writing']);

/** Why the plugged key must stay in the port now, or null. */
function ejectRefusal(s: NonNullable<ReturnType<typeof snapshot.peek>>): string | null {
  if (s.os && s.plugged && !s.plugged.done && s.plugged.stage !== 'tray') {
    return 'The OS is working on it. The key pops out by itself.';
  }
  return NO_EJECT.has(s.phase) ? 'The job is still running. The key pops out by itself when it is done.' : null;
}

/** What a drag asks of the scene (`DragEnv`), the canvas it works over and the plug hand that holds a cable's plug (null: none). */
interface DragScene extends Pick<
  DragEnv,
  'idAt' | 'inMachine' | 'hand' | 'onPort' | 'otherPort' | 'boxOf' | 'carried' | 'keys'
> {
  canvas: HTMLCanvasElement;
}

/** The socket a held shelf part is over, or null (over none that takes it, or not a shelf part). */
const socketOf = (c: Held | null): string | null =>
  c?.invId === undefined || c.over === 'case' || c.over === 'board' ? null : c.over;

/** Seconds a part let go over its socket has to start its way in (the sim answers, its programs link), or it is taken as seated. */
const START_S = 0.8;
/** The Parts shelf stays away no longer than this after a drop (s): a power supply's cables plug in one after the other, and the next part must not wait for them. */
const AWAY_S = 2;

export class Drag3D {
  private cur: Held | null = null;
  private readonly labels = new DragLabels();
  private readonly env: DragEnv;
  /** A part let go over its socket: the seconds since, and whether its motion has started. */
  private lands: { t: number; moves: boolean } | null = null;

  constructor({ canvas, ...scene }: DragScene) {
    const inside = (cx: number, cy: number): boolean => {
      const r = canvas.getBoundingClientRect();
      return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom;
    };
    const toast = (text: string, cx: number, cy: number): void => {
      this.toast(text, cx, cy);
    };
    this.env = { ...scene, inside, toast };
  }

  get busy(): boolean {
    return this.cur !== null;
  }

  /** A frame, after the parts' motions took their step (`moves`: a part moves, or waits its turn). The Parts shelf stays away until the part is seated. */
  frame(dt: number, moves: boolean): void {
    const { carried } = this.env;
    carried.frame(dt);
    const l = this.lands;
    if (!l) {
      return;
    }
    l.t += dt;
    l.moves ||= moves;
    const seated = !moves && !carried.active && (l.moves || l.t > START_S);
    if (seated || l.t > AWAY_S) {
      this.lands = null;
      landing.value = false;
    }
  }

  /** Does the drag go into the case (a part, or a cable other than the ones out on the desk): the side panel opens for it, and stays open for the drop. */
  get intoCase(): boolean {
    const c = this.cur;
    if (!c) {
      return this.lands?.moves === false;
    }
    return c.key === undefined && !(c.cable !== undefined && OUTSIDE.has(c.cable));
  }

  /** The socket in the machine the dragged shelf part would go in now, or null. */
  get socket(): string | null {
    return socketOf(this.cur);
  }

  /** The sockets that take the shelf part in the hand: the free ones, then the ones with a part to change. Empty: none is held, or it goes nowhere now. */
  get takes(): readonly string[] {
    const c = this.cur;
    return c?.invId === undefined || c.why !== null ? [] : [...c.free, ...c.swap];
  }

  /** The part that was let go is on its own way in now (a server's, which no motion of the PC takes): the copy goes. */
  arrived(): void {
    this.env.carried.giveUp();
  }

  /** The ids the scene should outline now. */
  targets(): string[] {
    return outlined(this.cur, snapshot.peek(), this.env.hand);
  }

  beginPart(invId: string, e: PointerEvent): void {
    if (this.cur) {
      return;
    }
    const s = snapshot.peek(),
      it = s?.inventory.find((x) => x.id === invId);
    if (!s || !it) {
      return;
    }
    this.cur = {
      invId,
      name: it.name,
      free: new Set(it.freeSlots),
      swap: new Set(it.swapSlots),
      why: it.installable ? null : (it.reason ?? 'Nowhere to put this right now'),
      over: null,
    };
    dragging.value = { kind: 'part', id: invId };
    playCue('ui_pickup');
    this.env.carried.take(
      { spec: it.spec, kind: it.kind, slots: [...it.freeSlots, ...it.swapSlots] },
      { cx: e.clientX, cy: e.clientY },
    );
    this.run({ id: e.pointerId, cx: e.clientX, cy: e.clientY, target: e.target });
  }

  /** Lift an installed part. Refused (and false) while the machine runs. */
  beginDevice(dev: Dev, e: PointerEvent): boolean {
    const s = snapshot.peek();
    if (this.cur || !s) {
      return false;
    }
    const why = s.powered ? liveRefusal(dev, s) : null;
    if (why !== null) {
      this.toast(why, e.clientX, e.clientY);
      return false;
    }
    this.cur = { dev, name: dev.name ?? dev.spec, osDrive: s.os?.deviceId === dev.id, over: null };
    dragging.value = { kind: 'part', id: dev.id, fromBoard: true };
    playCue('ui_pickup');
    overInventory.value = false;
    this.run({ id: e.pointerId, cx: e.clientX, cy: e.clientY, target: null });
    return true;
  }

  /** Pick up a cable: the plug hand takes its plug (a plugged one is pulled out); a cable with no rig comes out at once, as in 2D. */
  beginCable(kind: string, e: PointerEvent): boolean {
    const s = snapshot.peek();
    if (this.cur || !s) {
      return false;
    }
    const now = s.cables.find((c) => c.id === kind),
      seated = now?.connected === true,
      // (the machine runs on it: the plug strains and stays in, and its card has the press that switches off first)
      stays = seated && needsOff(s, kind),
      refusal = stays ? null : (this.env.hand?.refusal(kind) ?? null);
    if (refusal !== null) {
      this.toast(refusal, e.clientX, e.clientY);
      return false;
    }
    const { hand } = this.env,
      live = Boolean(stays ? hand?.strain(kind, e.clientX, e.clientY) : hand?.grab(kind, e.clientX, e.clientY)),
      pulled = !live && seated;
    if (pulled && stays) {
      selected.value = `cable.${kind}`;
      return false;
    }
    if (pulled) {
      disconnectCable(kind);
    }
    this.cur = { cable: kind, name: now?.name ?? `cable ${kind}`, live, pulled, stays, over: null };
    dragging.value = { kind: 'cable', id: `cable.${kind}` };
    this.run({ id: e.pointerId, cx: e.clientX, cy: e.clientY, target: null });
    return true;
  }

  /** Pick up a key: from the heap to the USB port, or the plugged one away from it. */
  beginKey(keyId: number, e: PointerEvent): boolean {
    const s = snapshot.peek();
    if (this.cur || !s) {
      return false;
    }
    const plugged = s.plugged?.id === keyId;
    const refusal = plugged ? ejectRefusal(s) : null;
    if (refusal !== null) {
      this.toast(refusal, e.clientX, e.clientY);
      return false;
    }
    this.cur = {
      key: keyId,
      plugged,
      why: !plugged && s.plugged ? 'A key is already in the USB port' : null,
      name: 'USB key',
      over: null,
    };
    dragging.value = { kind: 'key', id: `key:${keyId}` };
    if (!plugged) {
      this.env.keys.take(keyId);
    }
    this.run({ id: e.pointerId, cx: e.clientX, cy: e.clientY, target: null });
    return true;
  }

  toast(text: string, cx: number, cy: number): void {
    this.labels.toast(text, cx, cy);
  }

  // ---- the gesture ----
  private run(press: gestureTypes.Press): void {
    follow(press, {
      start: () => {
        this.labels.make(press.cx, press.cy, this.cur?.name ?? '');
      },
      move: (at) => {
        const c = this.cur;
        if (c) {
          moveHeld({ env: this.env, labels: this.labels, at }, c);
          this.env.carried.move(at, socketOf(c));
          this.labels.follow(at.cx, at.cy - this.env.carried.above);
        }
      },
      finish: (at) => {
        this.finish(at);
      },
    });
  }

  private finish(at: Release): void {
    const c = this.cur;
    this.cur = null;
    overInventory.value = false;
    dragging.value = null;
    this.labels.drop();
    if (!c) {
      return;
    }
    if (c.invId === undefined) {
      finishHeld(this.env, c, at);
      return;
    }
    const slot = finishPart(this.env, c, at);
    this.env.carried.move(at, slot);
    this.env.carried.letGo(slot);
    this.lands = slot === null ? null : { t: 0, moves: false };
    landing.value = slot !== null;
  }
}
