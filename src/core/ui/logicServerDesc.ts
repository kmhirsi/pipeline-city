// The descriptions of the parts that only a server takes (logicSpecDesc.ts): what the part is, and why a server has it.

import { specs } from './logicDeps';

const PLAIN: Partial<Record<specs.DeviceKind, string>> = {
  cpu: 'A server processor: many cores at a lower clock, and more memory channels than a PC has. It does more work at once, not one job faster. It needs a server heatsink on top.',
  ram: 'Registered memory. A buffer chip on the stick repeats each command, so the processor drives one chip and not all of them. That costs a little time, and it lets one stick carry more bytes and more banks. Only a server takes it, and a server cannot mix it with the sticks of a PC.',
  cooler:
    'A heatsink with no fan of its own. The fan wall of the server blows through its fins. A better one keeps the processor cooler, or lets the fans turn slower and take less power.',
  psu: 'A power supply that slides in from the back. Two share the load, and one can carry on alone if it is big enough. Each one loses some power as heat on the way from the wall: a more efficient one loses less, at every hour of the day.',
  fan: 'One of the five fans in the wall behind the drives. They cool everything in the server. The power of a fan goes with the cube of its speed, so a fan that moves more air can turn slower and take less.',
  storage:
    'A drive for the bays at the front of a server. It sits in a caddy, and it takes far more writes than a PC drive before it wears out.',
  nic: 'A network card with two ports for a server. It has no fan: the fan wall cools it. The link runs at the speed of the slowest part on the way: the card, the uplink of the switch, the router or the internet plan.',
  gpu: 'A graphics card with no fans of its own, for the deep server. The fan wall blows through it from end to end. It does more work for each watt than a PC card. Behind a weak fan wall it gets hot and slows down.',
  npu: 'An AI card with no fan of its own. It multiplies matrices in hardware, at less power than a PC card for the same work. The fan wall cools it: behind a weak wall it slows down.',
};

/** What a server's own part is, or undefined for any other part. */
export const serverPlain = (spec: specs.DeviceSpec): string | undefined =>
  specs.isServerPart(spec) ? PLAIN[spec.kind] : undefined;

/** The efficiency of a server's supply at a load, %. */
const efficiency = (spec: specs.PsuSpec, loadW: number): number =>
  Math.round((loadW / (loadW + specs.supplyLoss(spec, loadW))) * 1000) / 10;

/** What a supply of a server gives of what it takes from the wall at half its load, %, or undefined for a PC's supply, which loses nothing here. */
export const halfLoadEfficiency = (spec: specs.PsuSpec): number | undefined =>
  spec.loss ? efficiency(spec, spec.watts / 2) : undefined;

/** The bits of a spec line that only a server's part has. */
export function serverBits(spec: specs.DeviceSpec): string[] {
  const bits: string[] = [];
  if (spec.kind === 'ram' && spec.registered === true) {
    bits.push('registered: a server only');
  }
  if (spec.kind === 'psu' && spec.loss) {
    bits.push(
      `${efficiency(spec, spec.watts / 2)}% efficient at half load, ${efficiency(spec, spec.watts / 10)}% at a tenth`,
    );
  }
  if (spec.kind === 'nic' && spec.ports !== undefined) {
    bits.push(`${spec.ports} ports`);
  }
  if (spec.thermal.windPerC !== undefined) {
    bits.push('no fan: cooled by the fan wall');
  }
  return bits;
}

/** One plain line for each chassis, by its case tier. */
export const CHASSIS_PLAIN: Readonly<Partial<Record<number, string>>> = {
  4: 'A short server, two units high. It fits both racks. It takes a network card, but no graphics card.',
  5: 'A deep server, two units high, for the full rack. Its three card slots take graphics cards.',
};
