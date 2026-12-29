// The end of a drag (drag3d.ts): what the drop does, by what was held.
import { plugKeyAt } from '@/app/commands';
import { selected } from '@/app/hover';
import { connectCable, ejectKey, install, plugKey, snapshot, uninstall, uninstallOs } from '@/app/store';
import { bayOf } from '@/features/board/sim/cableList';
import { placeName } from '@/features/board/sim/serverWear';
import { filled } from './device';
import { onInventory } from './move';
import { slotOf, target, within } from './targets';
import type { Cord, DragEnv, Held, Key, Lifted, Part, Release } from './types';

function finishDevice(c: Lifted, at: Release): void {
  if (!at.cancelled && onInventory(at)) {
    // (with files of clients on the OS's drive the sim refuses this, and says where the press is that accepts the loss)
    if (c.osDrive) {
      uninstallOs();
      if ((snapshot.peek()?.storage.find((d) => d.deviceId === c.dev.id)?.format.datasets ?? 0) > 0) {
        return;
      }
    }
    uninstall(c.dev.id);
  }
}

function finishCable(env: DragEnv, c: Cord, { cx, cy, cancelled }: Release): void {
  if (c.live) {
    env.hand?.release(cx, cy, cancelled);
    if (c.stays === true && !cancelled) {
      selected.value = `cable.${c.cable}`;
    }
    return;
  }
  const id = !cancelled && env.inside(cx, cy) ? env.idAt(cx, cy, true) : null;
  if (filled(id) && env.inMachine(id, c.cable)) {
    connectCable(c.cable);
  } else if (filled(id) && !c.pulled) {
    env.toast(bayOf(c.cable) === null ? 'Drop the plug on the machine.' : 'Drop the plug on its power supply.', cx, cy);
  }
}

/** A key let go on the port of the PC that is not in focus goes in there. False: it is not there. */
function finishThere(env: DragEnv, c: Key, { cx, cy, cancelled }: Release): boolean {
  const there = cancelled || c.plugged || !env.inside(cx, cy) ? null : env.otherPort(cx, cy);
  if (!there) {
    return false;
  }
  env.keys.letGo(!filled(there.why));
  if (filled(there.why)) {
    env.toast(there.why, cx, cy);
  } else {
    plugKeyAt(c.key, there.machine);
  }
  return true;
}

function finishKey(env: DragEnv, c: Key, at: Release): void {
  const { cx, cy, cancelled } = at;
  if (finishThere(env, c, at)) {
    return;
  }
  const onPort = !cancelled && env.inside(cx, cy) && (env.idAt(cx, cy) === 'usb' || env.onPort(cx, cy));
  if (!c.plugged) {
    env.keys.letGo(onPort && !filled(c.why));
  }
  if (!c.plugged && onPort) {
    if (filled(c.why)) {
      env.toast(c.why, cx, cy);
    } else {
      plugKey(c.key);
    }
  } else if (c.plugged && !cancelled && env.inside(cx, cy) && !onPort && env.idAt(cx, cy) !== `key:${c.key}`) {
    ejectKey();
  }
}

/** Why a part dropped on this id goes nowhere, when there is something to say. */
function misfit(c: Part, id: string | null): string | null {
  if (filled(c.why)) {
    return filled(id) ? c.why : null;
  }
  const slot = slotOf(id),
    fanSize = snapshot.peek()?.slots.find((x) => x.id === slot)?.size;
  if (filled(fanSize)) {
    return `${c.name} does not fit: this spot takes a ${fanSize} mm fan.`;
  }
  // (a server's places have a dash in their ids)
  if (filled(slot) && /^[a-z]+(?:-[a-z]+)?\d+$/u.test(slot)) {
    return `${c.name} does not fit the ${placeName(slot)}.`;
  }
  return null;
}

/** A shelf part let go: gives the socket it goes in, or null (nowhere, or a whole case or board). */
export function finishPart(env: DragEnv, c: Part, at: Release): string | null {
  const { cx, cy, cancelled } = at;
  if (cancelled || !env.inside(cx, cy)) {
    return null;
  }
  const id = env.idAt(cx, cy),
    over = target(c, id) ?? within(env, c, at);
  if (filled(over)) {
    const whole = over === 'case' || over === 'board';
    install(c.invId, whole ? undefined : over);
    return whole ? null : over;
  }
  const message = misfit(c, id);
  if (message !== null) {
    env.toast(message, cx, cy);
  }
  return null;
}

/** Any other drag's end. */
export function finishHeld(env: DragEnv, c: Exclude<Held, Part>, at: Release): void {
  if (c.dev) {
    finishDevice(c, at);
  } else if (c.cable === undefined) {
    finishKey(env, c, at);
  } else {
    finishCable(env, c, at);
  }
}
