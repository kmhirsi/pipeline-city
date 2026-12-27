import * as airsource from '@/core/render/airsource';

/** The module in the helper slot: a heat zone. */
export const helperAir: airsource.AirSource = {
  id: 'helper',
  kinds: ['helper'],
  heat: (c) => airsource.deviceHeat(c, { kinds: ['helper'], id: 'helper', label: 'Helper module' }),
};
