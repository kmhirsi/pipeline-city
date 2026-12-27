// The number on the Jobs button of the dock and in the head of the window: every job that the business has now.
import { machinesView } from '@/app/machinesView';
import type { Snapshot } from '@/worker/protocol';
import { hereNow } from './way';

export const jobsHere = (s: Snapshot): number => hereNow(s, machinesView.value.machines);
