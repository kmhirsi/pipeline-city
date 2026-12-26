// The script player: a Build session command did the whole job on the game first (`sim/buildsession.ts`); the stage plays its script, one step after the
// other, each on the machine as the step before left it.
import { HOSES, SIDE } from '@/features/board/sim/removal';
import type { Outcome, ScriptStep } from '@/features/board/sim/buildscript';
import { OUTSIDE } from '@/features/board/sim/cableList';
import type { PlugHand } from '../plughand3d';
import { CABLE_QUICK, inTurn } from './tuning';
import { StageShellPlay } from './shellplay';

/** The new part's step and the put-back steps right behind it: they play as one (`playPartIn`). None when the script fits no part. */
function partInGroup(script: ScriptStep[]): ScriptStep[] {
  const from = script.findIndex((s) => s.kind === 'part-in'),
    end = script.findIndex((s, i) => i > from && s.kind !== 'put-back');
  return from === -1 ? [] : script.slice(from, end === -1 ? script.length : end);
}

/** The steps that move a cable: some of one kind in a row play together. */
const CABLE_STEPS: ReadonlySet<ScriptStep['kind']> = new Set(['cable-out', 'cable-in', 'cable-run'] as const);

/** The script in rows: cable steps of one kind behind each other are one row, any other step is a row of its own. */
export function rows<T extends Pick<ScriptStep, 'kind'>>(script: readonly T[]): T[][] {
  const out: T[][] = [];
  for (const s of script) {
    const row = out.at(-1);
    if (row && CABLE_STEPS.has(s.kind) && row[0]?.kind === s.kind) {
      row.push(s);
    } else {
      out.push([s]);
    }
  }
  return out;
}

export abstract class StageScript extends StageShellPlay {
  /**
   * Play a session's script: each step's motion on the machine as it stood before the step, then the step's state takes its place. The hand moves plugs
   * on the step's state (`handMoved`), never on the game. Parts that come out stay built and hidden; a part that goes back is shown again under its new id
   * (the step's `ids`). `quick`: the pace of the steps that are not the target.
   */
  protected async playScript(job: Outcome, quick: number): Promise<void> {
    this.playing = { ...job.before, over: new Map() };
    this.snaps.drop();
    try {
      await this.playSteps(job, quick);
    } finally {
      this.pace = 1;
      this.playing = null;
      this.panelRev++;
      this.snaps.drop();
    }
  }

  /** The steps in turn (a new part with the parts behind it, as one), then what the job refused. */
  protected async playSteps(job: Outcome, quick: number): Promise<void> {
    const group = partInGroup(job.script),
      next = group.at(-1) ?? job.script.at(-1);
    // (what the machine is built to next: with the new part and the ones behind it, or at the end of the job)
    if (next && this.shellFit === null) {
      this.ahead.start(this.ctx, this.machine, next.snapshot);
    }
    let others = quick;
    await inTurn(rows(job.script).values(), async (row) => {
      const [s] = row;
      if (this.dead || !s) {
        return false;
      }
      if (row.length > 1) {
        this.pace = others;
        await this.playCables(row);
      } else if (s === group[0]) {
        await this.playPartIn(job, group);
        // (the hoses and the cables after the new part go at full pace)
        others = 1;
      } else if (!group.includes(s)) {
        this.pace = s.target ? 1 : others;
        await this.playStep(s);
      }
      return true;
    });
    if (this.dead) {
      return;
    }
    for (const r of job.refusals) {
      this.refuse(r);
    }
  }

  /** One step: its refusals, its motion, then its state (a step that moves a part or a cable reaches its state itself, at the right moment). */
  protected async playStep(s: ScriptStep): Promise<void> {
    for (const r of s.refusals) {
      this.refuse(r);
    }
    if (await this.playOwnStep(s)) {
      return;
    }
    await this.playPlainStep(s);
    this.reach(s);
  }

  /** A row of cables comes out, or goes in, together (`together`); the last step's state then stands for them all. A cable no hand can move is lifted, as alone. */
  protected async playCables(row: readonly ScriptStep[]): Promise<void> {
    const [first] = row,
      last = row.at(-1);
    if (!first || !last) {
      return;
    }
    const out = first.kind === 'cable-out',
      missed = new Set<string>();
    for (const s of row) {
      for (const r of s.refusals) {
        this.refuse(r);
      }
      this.note(this.labelOf(s.node, out ? 'Take out' : 'Put back'));
    }
    const ids = row.map((s) => s.node.slice(6));
    if (out && ids.some((id) => !OUTSIDE.has(id))) {
      await this.door(true);
    }
    this.setStep(out ? 'Pull the plugs out of their sockets' : 'Run the cables to their sockets');
    await this.together(ids, async (id, hand) => {
      if (!(await this.handCable(first.kind, id, hand))) {
        missed.add(`cable:${id}`);
      }
    });
    if (this.dead) {
      return;
    }
    const lifts = row.filter((s) => missed.has(s.node)).map((s) => s.node);
    if (out) {
      await inTurn(lifts.values(), async (node) => this.play(node, 'cable', 'out'));
    }
    this.reach(last);
    if (lifts.length === 0) {
      this.bump();
      return;
    }
    this.rebuild();
    if (!out) {
      await inTurn(lifts.values(), async (node) => this.play(node, 'cable', 'in'));
    }
  }

  /** A hand moves the cable of a row; false when it cannot. */
  private async handCable(kind: ScriptStep['kind'], id: string, hand: PlugHand): Promise<boolean> {
    const speed = this.pace > 1 ? CABLE_QUICK : 1;
    if (kind === 'cable-out') {
      return hand.pullOut(id, speed);
    }
    if (kind === 'cable-run') {
      // (one that is not held back lies loose already)
      await this.runOut(id, false, hand);
      return true;
    }
    return this.reeled.has(id) ? this.runOut(id, true, hand) : hand.plugIn(id, speed);
  }

  /** The steps that reach their state themselves; false for any other. */
  protected async playOwnStep(s: ScriptStep): Promise<boolean> {
    switch (s.kind) {
      case 'cable-out': {
        await this.playCableOut(s);
        return true;
      }
      case 'cable-in': {
        await this.playCableIn(s);
        return true;
      }
      case 'part-out': {
        await this.playPartOut(s);
        return true;
      }
      case 'put-back': {
        await this.playPutBack(s);
        return true;
      }
      case 'shell-in': {
        if (this.shellFit !== null) {
          await this.playShell(s, this.shellFit);
        }
        return true;
      }
      // (a new part is played with the parts behind it, by `playPartIn`; a swap has no motion: `showSwap`)
      case 'swap':
      case 'part-in': {
        return true;
      }
      // (the motion of these is `playPlainStep`; the step's state comes after it)
      case 'door-open':
      case 'hoses-out':
      case 'hoses-on':
      case 'cable-run': {
        return false;
      }
      default: {
        return false;
      }
    }
  }

  /** The motion of a step that moves no part: the side panel, the loop's hoses, a cable laid out. */
  protected async playPlainStep(s: ScriptStep): Promise<void> {
    if (s.kind === 'door-open') {
      await this.door(true);
      this.note(this.labelOf(SIDE, 'Take out'));
    } else if (s.kind === 'hoses-out') {
      this.note(this.labelOf(HOSES, 'Take out'));
      await this.door(true);
      await this.playHoses('out');
    } else if (s.kind === 'hoses-on' && this.hosesOff) {
      this.note(this.labelOf(HOSES, 'Put back'));
      await this.playHoses('in');
    } else if (s.kind === 'cable-run' && this.reeled.has(s.node.slice(6))) {
      // (a cable the new part brought and no step plugged in: it runs out of its hole and lies loose)
      this.setStep('Lay the cable out');
      await this.runOut(s.node.slice(6), false);
    }
  }
}
