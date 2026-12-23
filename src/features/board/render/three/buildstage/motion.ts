// How a part comes out and goes in (`buildmotion.ts`): play the steps, seat the part, the hoses.
import { findById } from '@/core/render/three/pick';
import { devNode, isCableNode, isDevNode } from '@/features/board/sim/removal';
import { deviceSpec } from '@/features/board/sim/board';
import { coverOf, coverOff, partObject, startHoses, startMotion } from '../partmotion';
import type { Dir, Object3D } from './types';
import { StageDoor } from './door';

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

  /** The part goes in, right after the rebuild that made it: a power supply with its shroud's cover held off, which then goes back on. */
  protected async seat(node: string, kind: string): Promise<void> {
    const cover = coverOf(this.machine.root, kind),
      // (the cover is out of sight while the supply goes in: it fades in on its own way back)
      back = cover ? coverOff(cover) : null;
    await this.play(node, kind, 'in');
    if (cover && back) {
      back();
      await this.playAll([cover], 'shroud', 'in');
    }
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
    const { dir, slot } = typeof how === 'string' ? { dir: how, slot: '' } : how;
    return new Promise((resolve) => {
      this.anim = startMotion(this.machine.root, objs, { kind, dir, slot, done: resolve });
    });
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
      this.anim = startHoses(h, dir, resolve);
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
