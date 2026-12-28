import { computed } from '@preact/signals';
import { machinesView } from '@/app/machinesView';

/** The PCs that stand nowhere in the room: they lie in Parts. */
export const waiting = computed(() => machinesView.value.machines.filter((m) => m.place === null));
