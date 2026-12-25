// How a part comes out and goes in (`buildmotion.ts`): play the steps, seat the part, the hoses.
import { linked } from '@/core/render/three/compile';
import type * as compileTypes from '@/core/render/three/compile';
import { findById } from '@/core/render/three/pick';
import { devNode, isCableNode, isDevNode } from '@/features/board/sim/removal';
import { deviceSpec } from '@/features/board/sim/board';
import { coverOf, coverOff, partObject, startHoses, startMotion } from '../partmotion';
import { changePrograms } from '../world/links';
import { begin } from '../world/partplay';
import type * as partplayTypes from '../world/partplay';
import type { Anim, Dir, Object3D } from './types';
import { StageDoor } from './door';

type Program = compileTypes.Program;
type Host = partplayTypes.Host;

export abstract class StageMotion extends StageDoor {
  // ------------------------------------------------------------------ the steps
  /** The scene object that stands for a node, or null (the monitor stands in the room, not in the machine). */
  protected objectOf(node: string): Object3D | null {
    const { root } = this.machine;
    if (isCableNode(node)) {
      return findById(root, `cable.${node.slice(6)}`);
    }
    if (isDevNode(node)) {
      const d = this.board.devices.find((x) => devNode(x.id) === node);
      if (!d) {
        return null;
      }
      if (deviceSpec(d).kind === 'display') {
        return this.monitor;
      }
      return partObject(root, d.id, deviceSpec(d).kind);
    }
    return null;
  }

  /** The part comes out: a power supply's shroud cover comes off first, and stays off until the rebuild that follows. */
  protected async unseat(node: string, kind: string): Promise<void> {
    const cover = coverOf(this.machine.root, kind);
    if (cover) {
      await this.playAll([cover], 'shroud', 'out');
    }
    await this.play(node, kind, 'out');
  }

  /** The part goes in, right after the rebuild that made it: a power supply once its shroud's cover is off, which then goes back on. */
  protected async seat(node: string, kind: string): Promise<void> {
    const cover = coverOf(this.machine.root, kind),
      back = cover ? await this.uncover(cover, this.objectOf(node)) : null;
    await this.play(node, kind, 'in');
    if (cover && back) {
      back();
      await this.playAll([cover], 'shroud', 'in');
    }
  }

  /** A shroud's cover comes off before the supply `part` goes in, which stands out of sight meanwhile. Gives what puts the cover back at its seat, for its way in. */
  private async uncover(cover: Object3D, part: Object3D | null): Promise<() => void> {
    const at = cover.position.clone(),
      seen = part?.visible === true;
    if (part) {
      part.visible = false;
    }
    await this.playAll([cover], 'shroud', 'out');
    if (part) {
      part.visible = seen;
    }
    cover.position.copy(at);
    return coverOff(cover);
  }

  /** After the rebuild that took a power supply away: its shroud's cover, rebuilt in place, comes back from where it was left. */
  protected async coverBack(kind: string): Promise<void> {
    const cover = coverOf(this.machine.root, kind);
    if (cover) {
      await this.playAll([cover], 'shroud', 'in');
    }
  }

  /**
   * Play a motion on some objects together. Without any (the monitor of a part that is not built) the time still passes, so the log reads right. `how`:
   * the way it plays, or that and the socket of the part (`play`), whose latches swing with it.
   */
  protected async playAll(objs: Object3D[], kind: string, how: Dir | { dir: Dir; slot: string }): Promise<void> {
    const { dir, slot } = typeof how === 'string' ? { dir: how, slot: '' } : how,
      { root } = this.machine,
      wait = this.fadePrograms(objs),
      // (a part on its way in stands hidden until its see-through programs have linked, as in the game: `inPhase`)
      hidden = dir === 'in' && !linked(wait) ? objs.filter((o) => o.visible) : [];
    for (const o of hidden) {
      o.visible = false;
    }
    return new Promise((resolve) => {
      const start = (): Anim => {
        for (const o of hidden) {
          o.visible = true;
        }
        return startMotion(root, objs, { kind, dir, slot, done: resolve });
      };
      begin(this.moves, this.queueHost(), { steps: [start], objs, wait });
    });
  }

  /**
   * The machine as the game's motion queue reads it (`Host`). The side panel is in a motion's way only while the job holds it open (a case
   * that lifts off plays with it shut). The stage chooses the detail of its parts by its zoom (`stepParts`), so the queue holds none.
   */
  private queueHost(): Host {
    const m = this.machine,
      held = (): boolean => this.jobOpen;
    return {
      root: m.root,
      holdDetail: (): void => undefined,
      get doorClear(): boolean {
        return !held() || m.doorClear;
      },
    };
  }

  /** The see-through programs of the objects about to move start to link (they fade: `PartFade`): the queue's motion waits for them, as the game's (`Link`). */
  private fadePrograms(objs: readonly Object3D[]): Program[] {
    if (objs.length === 0 || !this.programs.started) {
      return [];
    }
    return changePrograms(this.ctx, this.machine, objs);
  }

  /**
   * The loop's hoses (`LoopHoses`) come off or go on: the compression rings, then the ends slide along their fittings, then the pair is carried on its
   * own weight (a live rope). They stay hidden while off (`hosesOff`). Without built hoses the time still passes, so the log reads right.
   */
  protected async playHoses(dir: 'out' | 'in'): Promise<void> {
    const h = this.machine.hoses;
    if (!h) {
      await this.playAll([], 'hoses', dir);
      this.hosesOff = dir === 'out';
      return;
    }
    await new Promise<void>((resolve) => {
      begin(this.moves, this.queueHost(), { steps: [() => startHoses(h, dir, resolve)], objs: [] });
    });
    this.hosesOff = dir === 'out';
    this.demand.ask();
  }

  /** Play a node's motion on its object. */
  protected async play(node: string, kind: string, dir: Dir): Promise<void> {
    const obj = this.objectOf(node);
    const slot = this.board.devices.find((x) => devNode(x.id) === node)?.slot ?? '';
    await this.playAll(obj ? [obj] : [], kind, { dir, slot });
  }
}
