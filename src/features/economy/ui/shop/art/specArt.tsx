import type { JSX } from 'preact';
import type * as boardSim from '@/features/board/sim/specs';
import { GpuCard, NicCard, NpuCard, TpmModule } from './cards';
import { Cpu, Ram } from './chips';
import { Cooler } from './cooler';
import { Fan, VrmSink } from './cooling';
import { HelperModule } from './helper';
import { Drive } from './storage';
import { Psu } from './system';

/** The drawing for a board device, by its kind; null for a kind with no drawing. */
export function specArt(spec: boardSim.DeviceSpec): JSX.Element | null {
  switch (spec.kind) {
    case 'cpu': {
      return <Cpu spec={spec} />;
    }
    case 'ram': {
      return <Ram spec={spec} />;
    }
    case 'cooler': {
      return <Cooler tier={spec.tier} />;
    }
    case 'fan': {
      return <Fan spec={spec} />;
    }
    case 'psu': {
      return <Psu spec={spec} />;
    }
    case 'vrm-sink':
    case 'ram-sink': {
      return <VrmSink tier={spec.tier} />;
    }
    case 'nic': {
      return <NicCard tier={spec.tier} />;
    }
    case 'gpu': {
      return <GpuCard tier={spec.tier} />;
    }
    case 'npu': {
      return <NpuCard tier={spec.tier} />;
    }
    case 'tpm': {
      return <TpmModule tier={spec.tier} />;
    }
    case 'helper': {
      return <HelperModule cache={spec.cache !== undefined} />;
    }
    case 'storage': {
      return <Drive visual={spec.visual} />;
    }
    case 'display':
    case 'radiator': {
      return null;
    }
    default: {
      return null;
    }
  }
}
