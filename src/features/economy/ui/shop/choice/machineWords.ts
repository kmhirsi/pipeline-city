import { nameInView, several } from '@/app/machinesView';

/** The machine that the shop checks a part against: the one in view. */
export const machineWords = (): string => (several.value ? nameInView.value : 'my PC');
