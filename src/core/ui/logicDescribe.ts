/* oxlint-disable import/max-dependencies -- the switchboard: one words file per kind of part */
// The tooltip description of any hover id: devices, OS, chassis, slots, inventory, keys and regions (logic.ts).

import type { Snapshot } from '../../worker/game/game';
import { placeName } from '../../features/board/sim/slotNames';
import { getOsSpec } from '../../features/os/sim';
import { describeGpuId } from '../../features/gpu/ui/gpudesc';
import { describeHelperId } from '../../features/helper/ui/helperdesc';
import { describeTpmId } from '../../features/tpm/ui/tpmdesc';
import { describeNpuId } from '../../features/npu/ui/npudesc';
import { serverPartLines } from '../../features/storage/ui/bays';
import { INERT_REGIONS, describeNet, specs } from './logicDeps';
import { fmtMoney, tierAt } from './logicFormat';
import { SLOT_PLAIN, describeSpec } from './logicSpecDesc';
import { BOARD_PLAIN, CASE_PLAIN, describeFanCable, describeVrmId } from './logicBoardDesc';
import { CHASSIS_PLAIN } from './logicServerDesc';
import * as regions from './regions';

/** Plain words and the nerd line for an operating system item or installed OS. */
function describeOs(id: string): regions.Description | null {
  const os = getOsSpec(id);
  if (!os) {
    return null;
  }
  const later = os.later === true ? ' Not available yet.' : '';
  return {
    title: os.name,
    plain: `${os.gain} ${os.description}${later}`,
    nerd: `tier ${os.tier} | needs ${os.minRamBytes / 1024}K RAM, ${os.diskBytes / 1024}K disk | ${os.programSlots} program slot(s), ${os.queueSlots} queue slots`,
  };
}

/**
 * Description for a hovered/selected id: a spec id, a region id, a world id, or (with the snapshot) a slot (empty or
 * occupied), an installed device instance, a crate item or a client key. Unknown ids give null.
 */
export function describeId(id: string, s?: Snapshot | null): regions.Description | null {
  const card =
    describeFanCable(id, s) ??
    describeNet(id, s) ??
    describeNpuId(id, s) ??
    describeGpuId(id, s) ??
    describeTpmId(id, s) ??
    describeHelperId(id, s);
  if (card) {
    return card;
  }
  // `undefined`: the snapshot does not know the id, so the catalogue is asked
  const live = s ? describeInGame(id, s) : undefined;
  if (live !== undefined) {
    return live;
  }
  const spec = specs.getSpec(id);
  if (spec) {
    return describeSpec(spec);
  }
  return describeOs(id) ?? describeVrmId(id, s) ?? describeCaseTier(id) ?? describeBoardTier(id);
}

/** The installed OS, the case and its side panel. */
function describeChassis(id: string, s: Snapshot): regions.Description | null {
  if (id === 'os' && s.os) {
    const host = s.storage.find((x) => x.hasOs);
    return {
      title: s.os.name,
      plain: `The operating system installed on ${host?.members ? host.name : `the drive in ${placeName(host?.slot ?? s.os.slot)}`}. Click it for the queue, status and uninstall. The monitor only shows its text.`,
      nerd: `tier ${s.os.tier} | ${s.os.programSlots} program slot(s), ${s.os.queueSlots} queue slots | queue ${s.os.queue.length}`,
    };
  }
  if (id === 'case') {
    const c = tierAt(specs.CASE_TIERS, s.caseTier);
    return {
      title: c.name,
      plain: CHASSIS_PLAIN[c.tier] ?? `${CASE_PLAIN[c.tier] ?? 'A computer case.'} Click it to see bigger cases.`,
      nerd: `tier ${c.tier} | holds boards up to ${c.form} | the ${specs.BOARD_TIERS[s.boardTier]?.name ?? 'board'} board is fitted`,
    };
  }
  if (id === 'case.side') {
    return {
      title: 'Side panel',
      plain:
        'Click it to open the case and reach the parts inside (O opens and shuts it). It opens by itself when you zoom in to the board.',
      nerd: `${specs.CASE_TIERS[s.caseTier]?.name ?? 'case'} | side panel`,
    };
  }
  return null;
}

function describeEmptySlot(slot: Snapshot['slots'][number]): regions.Description | null {
  if (slot.type === 'fan') {
    return {
      title: 'Empty fan spot',
      plain: `A ${slot.size} mm fan fits here: drag one onto it.`,
      nerd: `slot ${slot.id} | type fan | ${slot.size} mm`,
    };
  }
  const plain = SLOT_PLAIN[slot.type] ?? '';
  if (plain === '') {
    return null;
  }
  return { title: 'Empty socket', plain: `An empty ${plain}.`, nerd: `slot ${slot.id} | type ${slot.type}` };
}

/** Where an inventory item goes, by its kind (any other kind goes into a socket). */
const DROP_AT: Partial<Record<string, string>> = {
  os: 'drag it onto a drive',
  router: 'drag it onto the router spot',
  board: 'drag it onto the board',
  case: 'drag it onto the case',
};

function describeInventory(id: string, s: Snapshot): regions.Description | null {
  const it = s.inventory.find((x) => x.id === id.slice(4));
  const d = it ? describeId(it.spec) : null;
  const where = DROP_AT[it?.kind ?? ''] ?? 'drag it into a socket';
  return d && { ...d, plain: `${d.plain} In Parts: ${where}.` };
}

function describeKey(id: string, s: Snapshot): regions.Description | undefined {
  const k = [...s.tray, ...(s.plugged ? [s.plugged] : [])].find((x) => x.id === Number(id.slice(4)));
  return (
    k && {
      title: `Client key ${k.label}`,
      plain: `${regions.JOB_TYPES[k.type] ?? 'A client job.'} Pays about ${fmtMoney(k.payoutEstimate)}.`,
      nerd: `template ${k.template} | arrived t=${k.arrivalTick}, due t=${k.deadlineTick} | tries ${k.attempts} | stage ${k.stage}`,
    }
  );
}

/** A fitted part: its spec, and what a part of a server has to say (that it dies soon, the set of a drive). */
function describeDevice(d: Snapshot['devices'][number], s: Snapshot): regions.Description | null {
  const said = describeId(d.spec),
    now = serverPartLines(s, d).map((l) => l.text);
  return said && now.length > 0 ? { ...said, plain: [...now, said.plain].join(' ') } : said;
}

/** Ids only a running game knows. `undefined` when this one does not; `null` when it knows there is nothing to say. */
function describeInGame(id: string, s: Snapshot): regions.Description | null | undefined {
  const chassis = describeChassis(id, s);
  if (chassis) {
    return chassis;
  }
  const slot = s.slots.find((x) => x.id === id);
  if (slot && (slot.deviceId ?? '') === '') {
    return describeEmptySlot(slot);
  }
  const occupant = slot && s.devices.find((d) => d.id === slot.deviceId);
  const dev = occupant ?? s.devices.find((d) => d.id === id);
  if (dev) {
    return describeDevice(dev, s);
  }
  if (id.startsWith('inv:')) {
    return describeInventory(id, s);
  }
  return id.startsWith('key:') ? describeKey(id, s) : undefined;
}

function describeCaseTier(id: string): regions.Description | null {
  const caseId = /^case(?<tier>[0-9]+)$/u.exec(id);
  const ct = caseId ? specs.CASE_TIERS[Number(caseId[1])] : undefined;
  if (ct) {
    return {
      title: ct.name,
      plain: `${CASE_PLAIN[ct.tier] ?? 'A computer case.'} Your board and every part move into it.`,
      nerd: `tier ${ct.tier} | holds boards up to ${ct.form} (${specs.BOARD_TIERS[ct.maxBoard]?.name ?? 'board'} board)`,
    };
  }
  return null;
}

function describeBoardTier(id: string): regions.Description | null {
  const tier = /^board(?<tier>[0-9]+)$/u.exec(id);
  const bt = tier ? specs.BOARD_TIERS[Number(tier[1])] : undefined;
  if (bt) {
    const slots = Object.entries(bt.slots)
      .map(([k, n]) => `${n} ${k}`)
      .join(', ');
    const f = bt.features;
    const net = f.ethernetMbps ? `${f.ethernetMbps} Mbit ethernet` : 'no ethernet';
    return {
      title: bt.name,
      plain: `${BOARD_PLAIN[bt.tier] ?? 'A motherboard.'} Everything you own moves over.`,
      nerd: `tier ${bt.tier} | slots: ${slots} | ${net}, ${f.usbPorts} USB, ${f.displayPorts} display | VRM ${bt.vrm.phases} x ${bt.vrm.ampsPerPhase} A`,
    };
  }
  return INERT_REGIONS.has(id) ? null : (regions.REGIONS[id] ?? null);
}
