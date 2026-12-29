// The pointer and the pads: tap, drag, pan, pinch.
import { heightAt, LIMITS, panBy, retarget, zoomAt, zoomOn } from '@/core/render/three/camera';
import { turnOf } from '@/core/render/three/gesture';
import { attachPad } from '@/core/render/three/paddom';
import { deviceFor } from '../buildpick';
import type { Pt } from '../buildshot';
import { giveUp } from '../presslift';
import { clampTo } from './grip';
import { STAGE_HEIGHT_MAX } from './tuning';
import type { Grab, Grip, PadHost, PadKind } from './types';
import { StageCableHand } from './cablehand';

export abstract class StageGestures extends StageCableHand {
  /** A press on a part inside the open case (no busy job) hands the device id and the press here: the UI drags it. */
  onGrab: ((device: string, e: PointerEvent) => void) | null = null;
  /**
   * The pointers, as in the game (`board3d.ts`) and the Gallery's viewer (`core/render/three/pad.ts`): drag pans, right drag or shift turns, the wheel zooms
   * toward the surface under the pointer; on touch one finger pans, two fingers pinch and turn. A press on a part or a plug lifts it (the UI's drag, the hand).
   */
  protected override listen(el: HTMLCanvasElement): void {
    // what a pan or a pinch took hold of (the depth of the surface under it; the point a pinch zooms about, null: none), and a turn's start
    const grip: Grip = { el, grabZ: undefined, pinchAt: undefined, turning: null };
    const pad = attachPad(el, this.gestures(grip));
    const move = (e: PointerEvent) => {
      if (!pad.core.busy) {
        this.pointerOver(e.clientX, e.clientY, el);
      }
    };
    const leave = () => {
      if (!pad.core.busy) {
        this.hover.value = null;
        el.style.cursor = '';
      }
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    this.cleanup.push(() => {
      pad.dispose();
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
    });
  }

  /** The pad's gestures on the stage, over one `grip`. */
  protected gestures(g: Grip): PadHost {
    return {
      press: (at, e) => this.padPress(g, at, e),
      begin: (kind, at) => {
        this.padBegin(g, kind, at);
      },
      pan: (dx, dy) => {
        this.padPan(g, dx, dy);
      },
      turn: (dx, dy) => {
        const t = turnOf(dx, dy, this.H);
        g.turning ??= { base: this.goal, yaw: this.goal.yaw, pitch: this.goal.pitch };
        g.turning.yaw = clampTo(g.turning.yaw + t.yaw, -LIMITS.yaw, LIMITS.yaw);
        g.turning.pitch = clampTo(g.turning.pitch + t.pitch, LIMITS.pitchMin, LIMITS.pitchMax);
        this.goal = { ...g.turning.base, yaw: g.turning.yaw, pitch: g.turning.pitch };
      },
      zoom: (k, at) => {
        this.padZoom(g, k, at);
      },
      twist: (rad) => {
        this.goal = { ...this.goal, yaw: clampTo(this.goal.yaw + rad, -LIMITS.yaw, LIMITS.yaw) };
      },
      end: () => {
        g.grabZ = undefined;
        g.pinchAt = undefined;
        g.turning = null;
      },
      tap: (at) => {
        this.padTap(at);
      },
      // (a double click on a part flies to it; on anything else it frames the machine again)
      focus: (at) => {
        const d = deviceFor(this.idAt(at.x, at.y), this.board);
        if (d) {
          this.focusDevice(d.id);
        } else {
          this.resetView();
        }
      },
    };
  }

  /** A press that did not move: a click on a plug or a part picks it; the side panel opens, empty space lets go of the picked part. */
  protected padTap(at: Pt): void {
    const still = this.status.peek().busy || this.cableDrop !== null,
      cable = still ? null : this.cableAt(at.x, at.y),
      id = still || !this.onGrab ? null : this.partAt(at.x, at.y);
    if (cable !== null && cable !== '') {
      this.pickPlug(cable);
    } else if (id !== null && id !== '') {
      this.select(id);
    } else {
      this.click(at.x, at.y);
    }
  }

  /**
   * A press: what a drag from it may lift (a cable's plug, a part), or null. As in the game (`world/press.ts`), a drag over what is fitted moves the
   * view: with a mouse, click it and then drag it out; with a finger, hold on it. A loose plug, and the plug in its socket under a mouse, lift as the pointer moves.
   */
  protected padPress(g: Grip, at: Pt, e: PointerEvent): Grab | null {
    if (this.status.peek().busy || this.cableDrop) {
      return null;
    }
    const mouse = e.pointerType === 'mouse';
    // (a refused lift, of a lead that carries power, goes on as a pan)
    const cable = this.cableAt(at.x, at.y);
    if (cable !== null && cable !== '') {
      const free =
        this.plugPicked === `cable.${cable}` ||
        this.snapshot.cables.find((c) => c.id === cable)?.connected !== true ||
        (mouse && this.pullsAt(at.x, at.y, cable));
      if (mouse && !free) {
        return null;
      }
      return {
        eager: free,
        lift: (ev) => {
          this.beginCable(cable, ev);
          const held = this.cableDrop !== null;
          if (held) {
            this.plugPicked = null;
            giveUp(g.el, ev);
          }
          return held;
        },
      };
    }
    // a part (the UI's drag takes it): a picked one that fills the screen lifts after a hold
    const id = this.onGrab ? this.partAt(at.x, at.y) : null;
    if (id !== null && id !== '' && (!mouse || this.selected.peek() === id)) {
      return {
        eager: mouse && !this.big(id),
        lift: () => {
          giveUp(g.el, e);
          this.onGrab?.(id, e);
          return true;
        },
      };
    }
    return null;
  }

  /** A gesture begins: a drag clears the hover, a flight is caught; a turn goes about the surface under the stage's middle, a pan or a pinch at the surface under it. */
  protected padBegin(g: Grip, kind: PadKind, at: Pt): void {
    // (a drag clears the hover; a flight in the air is caught where it is)
    if (this.hover.peek()) {
      this.hover.value = null;
      g.el.style.cursor = '';
    }
    if (this.flying) {
      this.flying = false;
      this.goal = this.view;
    }
    if (kind === 'turn') {
      // the view turns about the surface under the middle of the stage
      const r = g.el.getBoundingClientRect(),
        m = this.surfaceAt(r.left + r.width / 2, r.top + r.height / 2);
      if (m) {
        this.goal = retarget(this.goal, m.z);
        this.view = retarget(this.view, m.z);
      }
      g.turning = { base: this.goal, yaw: this.goal.yaw, pitch: this.goal.pitch };
      return;
    }
    const p = this.surfaceAt(at.x, at.y);
    g.grabZ = p?.z;
    g.pinchAt = kind === 'pinch' ? p : undefined;
  }

  /** A pan: the grabbed surface follows the pointer (the pan goes at its depth), and the view goes with it at once. */
  protected padPan(g: Grip, dx: number, dy: number): void {
    // the grabbed surface follows the pointer: the pan goes at its depth, and the view goes with it at once
    const k = (g.grabZ === undefined ? this.view.height : heightAt(this.view, g.grabZ)) / this.H,
      was = this.goal;
    this.goal = this.onStage(panBy(this.goal, -dx * k, dy * k));
    this.view = {
      ...this.view,
      x: this.view.x + this.goal.x - was.x,
      y: this.view.y + this.goal.y - was.y,
      z: this.view.z + this.goal.z - was.z,
    };
  }

  /** A zoom toward the surface under the pointer (or the point a pinch took hold of). */
  protected padZoom(g: Grip, by: number, at: Pt): void {
    if (this.flying) {
      this.flying = false;
      this.goal = this.view;
    }
    const k = by > 1 ? Math.min(by, Math.max(1, STAGE_HEIGHT_MAX / this.goal.height)) : by,
      r = g.el.getBoundingClientRect(),
      p = g.pinchAt === undefined ? this.surfaceAt(at.x, at.y) : g.pinchAt;
    const nx = ((at.x - r.left) / r.width) * 2 - 1,
      ny = -(((at.y - r.top) / r.height) * 2 - 1);
    this.goal = this.onStage(p ? zoomOn(this.goal, p, k) : zoomAt(this.goal, k, { nx, ny, aspect: this.W / this.H }));
  }
}
