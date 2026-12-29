// What the button of the Machine window's first line does.
import { inView } from '@/app/machinesView';
import { powerButton } from '@/app/store';
import { pickAlert } from '../alerts/pickAlert';
import { doFix } from '../heat/doFix';
import type { Act } from './leadModel';

export function act(a: Act): void {
  if (a.do === 'boot') {
    powerButton();
  } else if (a.do === 'look') {
    pickAlert(a.alert);
  } else {
    doFix(a.fix, inView.peek());
  }
}
