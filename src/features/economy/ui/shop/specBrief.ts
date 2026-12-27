// One line of key stats for a spec, for tooltips and the nerd text.

import type { CardSpec, DeviceKind, DeviceSpec } from '@/features/board/sim';
import { cpuFeatures } from '@/core/ui/logic';
import { helperBrief } from '@/features/helper/ui/helperdesc';
import { gpuSms } from './partStats';

type SpecOf<K extends DeviceKind> = DeviceSpec & { kind: K };

function cpuBrief(spec: SpecOf<'cpu'>): string {
  const arch =
    spec.engine.kind === 'unpipelined'
      ? 'one step at a time'
      : cpuFeatures(spec.engine)
          .filter((x, i) => i === 0 || !/^\d+-line data cache$/u.test(x))
          .join(', ');
  return `${arch}, ${spec.clock.base}x base clock (max ${spec.clock.max}x)`;
}

function ramBrief(spec: SpecOf<'ram'>): string {
  const groups = spec.bankGroups > 1 ? ` in ${spec.bankGroups} groups` : '';
  const subs = (spec.subChannels ?? 0) > 1 ? `, ${spec.subChannels ?? 0} sub-channels` : '';
  const ecc = `${spec.ecc === true ? ', ECC' : ''}${spec.registered === true ? ', registered' : ''}`;
  return `${spec.gen} ${spec.sizeBytes / 1024}K, ${spec.banks} banks${groups}${subs}, latency ${spec.latency}${ecc}`;
}

function gpuBrief(spec: CardSpec): string {
  const sms = gpuSms(spec.gpu);
  return `${sms} SM${sms === 1 ? '' : 's'}, ${spec.gpu?.lanes ?? 0} lanes, ${(spec.gpu?.memBytes ?? 0) / 1024}K, ${spec.loadW} W`;
}

function npuBrief(spec: CardSpec): string {
  const grid = spec.npu?.grid ?? 0;
  return `${grid}x${grid} cells, ${(spec.npu?.memBytes ?? 0) / 1024}K, ${spec.loadW} W`;
}

const COOLED = {
  cooler: (w: number) => `${w} W/C cooling`,
  radiator: (w: number) => `adds ${w} W/C to a liquid loop`,
  'vrm-sink': (w: number) => `${w} W/C cooling for the VRM`,
  'ram-sink': (w: number) => `${w} W/C cooling for the memory VRM`,
} as const;
const coolingBrief = (spec: Extract<DeviceSpec, { kind: keyof typeof COOLED }>): string =>
  COOLED[spec.kind](spec.coolingPerC);

/** One line of key stats for a spec (used in tooltips and the nerd text). */
export function specBrief(spec: DeviceSpec): string {
  switch (spec.kind) {
    case 'cpu': {
      return cpuBrief(spec);
    }
    case 'ram': {
      return ramBrief(spec);
    }
    case 'psu': {
      return `${spec.watts} W${spec.slot === 'atx-plus' ? ', needs ATX+ board' : ''}`;
    }
    case 'cooler':
    case 'radiator':
    case 'vrm-sink':
    case 'ram-sink': {
      return coolingBrief(spec);
    }
    case 'fan': {
      return `${spec.size} mm fan, ${spec.airflow}x airflow`;
    }
    case 'display': {
      return 'the monitor of the desk';
    }
    case 'storage': {
      return `${spec.capacityBytes / 1024}K, ${spec.bus ?? (spec.slot === 'm2' ? 'M.2' : 'SATA')}`;
    }
    case 'nic': {
      return `${spec.mbps} Mbit network card${spec.ports === undefined ? '' : `, ${spec.ports} ports`}`;
    }
    case 'gpu': {
      return gpuBrief(spec);
    }
    case 'npu': {
      return npuBrief(spec);
    }
    case 'tpm': {
      return `secure module, ${spec.loadW} W`;
    }
    case 'helper': {
      return helperBrief(spec);
    }
    default: {
      return '';
    }
  }
}
