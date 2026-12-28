// What the button of the Machine window's first line does.
import { selected } from '@/app/hover';
import { inView } from '@/app/machinesView';
import { powerButton } from '@/app/store';
import { goTo } from '@/features/jobs/ui/window/goTo';
import { cardOf } from '../alerts/pickAlert';
import { doFix } from '../heat/doFix';
import type { Act } from './leadModel';

export function act(a: Act): void {
  if (a.do === 'boot') {
    powerButton();
  } else if (a.do === 'look') {
    selected.value = cardOf(a.alert);
  } else if (a.do === 'heat') {
    doFix(a.fix, inView.peek());
  } else {
    goTo({ goal: { to: 'shop', kind: a.kind }, machine: null });
  }
}
