// What is under the pointer: a part, a slot, a cable, a plug, the power button.
import { idOf, pick } from '@/core/render/three/pick';
import { deviceFor, socketFor } from '../buildpick';
import { onPlug, PlugFinder } from '../plugnear';
import type * as plugnearTypes from '../plugnear';
import { StageCamera } from './camera';

export abstract class StagePointer extends StageCamera {
  protected hoverTime = 0;
  /** Calls off the drag of the cable the player holds (its events on the window come off); null when none is held. A plug let go can be taken again as it falls. */
  protected cableDrop: (() => void) | null = null;
  /** The cables' plugs as the screen has them. */
  protected readonly plugs = new PlugFinder();

  /** The id under a client point, from the board's own pieces (the case is left out: it hides what is inside). */
  protected hitId(x: number, y: number): string | null {
    const r = this.ctx.renderer.domElement.getBoundingClientRect();
    const o = pick(this.machine.boardRoots(), this.ctx.camera, {
      nx: ((x - r.left) / r.width) * 2 - 1,
      ny: -(((y - r.top) / r.height) * 2 - 1),
    });
    return idOf(o);
  }

  /** The device under a client point (its id), when the side panel is open; else null. */
  partAt(x: number, y: number): string | null {
    if (this.dead || !this._machine || !this.machine.doorOpen) {
      return null;
    } // (a pointer event can land after the close, or before the machine is built)
    return deviceFor(this.hitId(x, y), this.board)?.id ?? null;
  }

  /** The socket under a client point: a part's slot, or an empty socket's id; null off the board or with the panel shut. */
  slotAt(x: number, y: number): string | null {
    if (this.dead || !this._machine || !this.machine.doorOpen) {
      return null;
    }
    const id = this.hitId(x, y);
    return deviceFor(id, this.board)?.slot ?? socketFor(id, this.board);
  }

  // ------------------------------------------------------------------ the pointer, as in the game (board3d.ts): outline, name, pick, open
  /** The nearest surface's id under a client point among what the pointer can mean: with the side panel open the board's pieces and the cables; shut, the case and the cords outside it. */
  protected topId(x: number, y: number): string | null {
    const m = this.machine,
      r = this.ctx.renderer.domElement.getBoundingClientRect();
    return idOf(
      pick(m.doorOpen ? [...m.boardRoots(), ...m.cableRoots()] : [...m.caseRoots, ...m.cableRoots()], this.ctx.camera, {
        nx: ((x - r.left) / r.width) * 2 - 1,
        ny: -(((y - r.top) / r.height) * 2 - 1),
      }),
    );
  }

  /** The cable a client point means (its kind), or null, by the game's own rule (`PlugFinder`). */
  protected cableAt(x: number, y: number, top: string | null = this.topId(x, y)): string | null {
    if (this.dead || !this._machine || this.shown.peek() !== 'machine') {
      return null;
    }
    return this.plugs.cableAt(this.plugView(), { x, y }, top);
  }

  private plugView(): plugnearTypes.PlugView {
    return {
      machine: this._machine,
      cables: this.snapshot.cables,
      camera: this.ctx.camera,
      canvas: this.ctx.renderer.domElement,
      key: `${this.viewKey}|${this.status.peek().rev}|${this.hand.kind ?? ''}`,
    };
  }

  /** Is the client point on the seated plug of this cable itself: a drag from there pulls it, as in the game (`onPlug`)? */
  protected pullsAt(x: number, y: number, kind: string): boolean {
    return onPlug(this.plugView(), kind, { p: { x, y }, top: this.topId(x, y) });
  }

  /** Is the case's own power button under a client point? (A ray at the case's pieces: the side panel's and the shell's, with the button on the front.) */
  protected powerAt(x: number, y: number): boolean {
    const r = this.ctx.renderer.domElement.getBoundingClientRect();
    return (
      idOf(
        pick(this.machine.caseRoots, this.ctx.camera, {
          nx: ((x - r.left) / r.width) * 2 - 1,
          ny: -(((y - r.top) / r.height) * 2 - 1),
        }),
      ) === 'power'
    );
  }

  /**
   * What the pointer means at a client point: a fitted device (its id), an empty socket (its id), a cable (`cable.` and its kind), the case's power button
   * (`power`), or the shut case's side panel (`case.side`); null for the rest.
   */
  idAt(x: number, y: number): string | null {
    if (this.dead || !this._machine) {
      return null;
    }
    const top = this.topId(x, y);
    if (!this.machine.doorOpen) {
      // (the case hides what is inside it: its side panel answers, and a click on it opens it; so does its power button)
      if (top === 'case.side' || top === 'power') {
        return top;
      }
      const c = this.cableAt(x, y, top);
      return c !== null && c !== '' ? `cable.${c}` : null;
    }
    const c = this.cableAt(x, y, top);
    if (c !== null && c !== '') {
      return `cable.${c}`;
    }
    const id = this.hitId(x, y);
    return deviceFor(id, this.board)?.id ?? socketFor(id, this.board) ?? (this.powerAt(x, y) ? 'power' : null);
  }

  /** The pointer moved over the canvas with no button down: name what it is over (the ray at most every 30 ms: the pointer outruns the draws). */
  protected pointerOver(x: number, y: number, el: HTMLElement): void {
    if (this.dead || !this._machine) {
      return;
    }
    if (this.carried || this.cableDrop || this.status.peek().busy) {
      if (this.hover.peek()) {
        this.hover.value = null;
      }
      return;
    }
    const now = performance.now(),
      was = this.hover.peek();
    if (now - this.hoverTime < 30) {
      if (was) {
        this.hover.value = { ...was, x, y };
      }
      return;
    }
    this.hoverTime = now;
    const id = this.idAt(x, y);
    this.hover.value = id !== null && id !== '' ? { id, x, y } : null;
    let cursor = '';
    if (id !== null && id !== '') {
      cursor = id.startsWith('cable.') ? 'grab' : 'pointer';
    }
    el.style.cursor = cursor;
  }

  /** A click on the canvas that picked no part: the power button powers the machine on or off, the side panel opens or shuts; anywhere else lets go of the picked part. */
  protected click(x: number, y: number): void {
    if (this.status.peek().busy) {
      return;
    }
    const id = this.idAt(x, y);
    if (id === 'power') {
      this.machine.button?.press();
      this.power();
      this.hover.value = null;
      return;
    }
    if (id === 'case.side') {
      this.openInside(!this.insideOpen);
      this.hover.value = null;
      return;
    }
    this.select(null);
  }

  /** The id of whatever stands under a client point, the backdrops too (the case, the wall's sockets): a held plug that is over its socket's id snaps to it. */
  protected rawIdAt(x: number, y: number): string | null {
    if (this.dead || !this._machine) {
      return null;
    }
    const r = this.ctx.renderer.domElement.getBoundingClientRect();
    return idOf(
      pick([this.machine.root, ...(this.wall ? [this.wall.root] : [])], this.ctx.camera, {
        nx: ((x - r.left) / r.width) * 2 - 1,
        ny: -(((y - r.top) / r.height) * 2 - 1),
      }),
    );
  }
}
