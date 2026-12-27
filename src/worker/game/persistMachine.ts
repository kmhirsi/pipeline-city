// Game feature: loading a save. The parts of a save that belong to one machine, put back into a fresh one (docs/SAVE.md). Machine 1 has them at the top of the
// save (persistRestore.ts), the others each in an entry of `machines` (`restoreMachine`, a `Game` method that persist.ts re-exports).

import * as boardSim from '../../features/board/sim';
import { generate } from '../../features/jobs/sim/gen';
import { JOB_ROW } from '../../core/sim/memmap';
import { getOsSpec } from '../../features/os/sim';
import type { Game } from './game';
import type * as saveFormat from './save';

type Saved<K extends keyof saveFormat.Save> = Pick<saveFormat.Save, K>;

export function restoreBoard(g: Game, s: Saved<'board' | 'cables'>): void {
  g.board = boardSim.boardFromJson(s.board);
  boardSim.legacyRadiatorSlots(g.board);
  // a save from before the radiators (it has no fan cables, they came together): its liquid loop kept the cooling of a slim radiator, so it gets one
  // for free (top fan mount if the case has one). In a later save the player took the radiator out.
  const old = !Object.keys(s.cables).some((id) => boardSim.isFanCable(id));
  if (old && g.board.devices.some((d) => d.spec === 'cooler2') && !boardSim.fittedRadiator(g.board)) {
    g.board.devices.push({
      id: `dev${g.board.nextId++}`,
      spec: 'rad1',
      slot: boardSim.radiatorSlot(boardSim.sideMounts(g.board.caseTier, 'top').length > 0 ? 'top' : 'front'),
    });
  }
}

export function restoreCables(g: Game, s: Saved<'cables'>): void {
  g.cables = { ...s.cables, pcmains: s.cables['pcmains'] ?? true }; // a save from before the wall cord had it plugged
  boardSim.pruneCables(g.board, g.cables); // (a cable belongs to its part: one that has none comes off)
  // a save from before the fan cables had the machine running: every fan it has is plugged (a machine that used to run is not locked out of POST)
  for (const [k, v] of Object.entries(boardSim.allCables(g.board))) {
    if (boardSim.isFanCable(k) && g.cables[k] === undefined) {
      g.cables[k] = v;
    }
  }
}

/** The ethernet cable: out if its card is gone, or there is no router to hold its other end. */
export function restoreLan(g: Game, lan: string | null): void {
  g.lan = lan;
  if (g.lan !== null && g.lan !== '' && g.lan !== 'board' && !g.board.devices.some((d) => d.id === g.lan)) {
    g.lan = null;
  }
  if (!g.routerTier) {
    g.lan = null;
  }
  g.cables['lan'] = g.lan !== null;
}

/** The video cable's port (absent: the board's); a card that is not there any more puts it back. */
export function restoreVideo(g: Game, s: Saved<'video'>): void {
  g.video = typeof s.video === 'string' ? s.video : 'board';
  if (g.video !== 'board' && !g.videoCard()) {
    g.video = 'board';
    g.cables['video'] = false;
  }
}

/** The OS menu's settings, the OS and the drives. */
export function restoreOs(g: Game, s: Saved<'osConfig' | 'os' | 'disks'>): void {
  g.osCfg = {
    spoolSlots: typeof s.osConfig?.spoolSlots === 'number' ? s.osConfig.spoolSlots : null,
    spoolOff: Array.isArray(s.osConfig?.spoolOff) ? [...s.osConfig.spoolOff] : [],
    spoolAlloc: { ...s.osConfig?.spoolAlloc },
    dataReserve: { ...s.osConfig?.dataReserve },
  };
  if (s.os) {
    const spec = getOsSpec(s.os.spec);
    if (!spec) {
      throw new Error(`save: unknown OS "${s.os.spec}"`);
    }
    g.formatOs({ os: spec, deviceId: s.os.deviceId, count: false });
  }
  if (s.disks) {
    g.restoreDisks(s.disks);
  }
}

/** The key in the machine: its program is generated again and handed to the PCH. */
export function restorePlugged(g: Game, p: saveFormat.SavedPlugged, legacyRetired = false): void {
  const key = g.rebuild(p);
  key.attempts = p.attempts;
  key.pluggedAt = p.pluggedAt;
  key.done = p.done;
  key.doneAt = p.doneAt;
  if (p.done && p.ranAt !== undefined) {
    key.ranAt = p.ranAt;
  }
  key.result = p.result;
  key.retired = p.retired ?? (legacyRetired && !p.done);
  key.reloaded = true;
  g.plugged = key;
  g.pchKey = {
    id: key.id,
    program: generate(key.template, key.seed, {
      row: JOB_ROW,
      scale: key.scale,
      hosted: true,
      gpu: g.gpuTarget(),
      npu: g.npuTarget(),
    }).program,
    done: key.done,
    result: key.result,
  };
  g.pch.plug(g.pchKey);
}

/** The jobs on the OS drive: the kernel takes them again after the next boot. */
export function restoreSpool(g: Game, spool: readonly saveFormat.SavedKey[]): void {
  g.spool = spool.map((k) => g.rebuild(k));
  for (const k of g.spool) {
    k.reloaded = true;
  }
}

/** Runs the part of a load that generates keys again; a key that cannot be is an error of the save. */
export function regenerate(keys: () => void): void {
  try {
    keys();
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`save: cannot regenerate a key (${reason})`, { cause: error });
  }
}

/** The last step: the machine is off, and its ports, clocks and link follow the parts it has. */
export function settle(g: Game, tripped: boolean): void {
  if (tripped) {
    g.thermal.power = { ...g.thermal.power, tripped: true };
  }
  g.powered = false;
  g.syncStorage();
  g.syncGpus();
  g.syncNpus();
  g.syncTpm();
  g.syncRates(false);
  g.link = g.computeLink();
}

/** Puts an entry of the save's `machines` into this fresh machine. The business (the router too) is already back. */
export function restoreMachine(this: Game, m: saveFormat.SavedMachine): void {
  restoreBoard(this, m);
  this.machine.prng.setState(m.prngState);
  this.errors = m.errors;
  restoreCables(this, m);
  this.wattTicks = m.wh * 3600;
  restoreLan(this, m.lan);
  restoreVideo(this, m);
  restoreOs(this, m);
  regenerate(() => {
    restoreSpool(this, m.spool);
    if (m.plugged) {
      restorePlugged(this, m.plugged);
    }
  });
  settle(this, m.tripped);
}
