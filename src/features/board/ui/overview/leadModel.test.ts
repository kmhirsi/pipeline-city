import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { snap } from '@/core/ui/testdata';
import { stopAlert } from '../../sim/alerts/run';
import type { Alert } from '../../sim/alerts/types';
import * as lead from './leadModel';

const { leadOf } = lead;
const calm: lead.LeadIn = {
  name: 'PC 1',
  powered: true,
  starts: false,
  idle: false,
  alerts: [],
  heat: null,
  slow: null,
  kindOf: (id) => (id === 'cpu0' ? 'cpu' : undefined),
};
const alert = (level: Alert['level']): Alert => ({
  id: 'fan-out',
  level,
  title: 'Fan not plugged in',
  text: 'It cools nothing.',
  fix: 'Plug it in.',
  part: 'fan0',
  at: 'fan0',
  unfinished: false,
  wants: null,
});

describe('the first line of the Machine window', () => {
  it('a machine that works says so, with nothing to press', () => {
    expect(leadOf(calm)).toMatchObject({ tone: 'ok', head: 'It runs well.', act: null });
    expect(leadOf({ ...calm, idle: true }).head).toBe('It waits for a job.');
  });

  it('a machine that is off for a change of parts asks for nothing', () => {
    expect(leadOf({ ...calm, powered: false, starts: true }).act).toBeNull();
  });

  it('a machine that is off starts from here', () => {
    expect(leadOf({ ...calm, powered: false })).toMatchObject({ head: 'PC 1 is off.', act: { do: 'boot' } });
  });

  it('a thing that stops the machine comes before the button that cannot start it', () => {
    expect(leadOf({ ...calm, powered: false, alerts: [alert('bad')] })).toMatchObject({
      tone: 'bad',
      text: 'It cools nothing.',
      act: { do: 'look' },
    });
    expect(leadOf({ ...calm, powered: false, alerts: [alert('warn')] }).act?.do).toBe('boot');
  });

  it('a breaker that is off is the cause, and its button opens Room power', () => {
    const s = snap({ noPowerReason: 'the breaker of the room circuit is off: take load away, then switch it on' }),
      stop = must(stopAlert(s), 'the alert');
    expect(leadOf({ ...calm, powered: false, alerts: [stop] })).toMatchObject({
      tone: 'bad',
      head: 'The breaker of the room circuit is off.',
      act: { do: 'look', alert: stop, label: 'Open Room power' },
    });
  });

  it('what slows it is said, with no part to buy: the next step names the part', () => {
    const slow = { id: 'cpu0', reason: 'The program keeps the processor busy 90% of the time (stalled 12%, x).' };
    expect(leadOf({ ...calm, slow })).toMatchObject({
      text: 'The program keeps the processor busy 90% of the time.',
      act: null,
    });
  });

  it('heat has no button to a part, which the player may not have; the button to a cable stays', () => {
    const heat = { head: 'Hot.', why: 'The cooler is the limit', label: 'Better cooler', bad: true };
    expect(leadOf({ ...calm, heat: { ...heat, fix: { do: 'shop', id: 'cooler2' } } }).act).toBeNull();
    expect(leadOf({ ...calm, heat: { ...heat, fix: { do: 'look', id: 'seat.cpufan' } } }).act?.do).toBe('heat');
  });

  it('heat comes before what slows it, and has the words of the Airflow overlay', () => {
    const heat = {
      head: 'The processor is too hot.',
      why: 'The cooler is the limit',
      label: null,
      fix: null,
      bad: true,
    };
    expect(leadOf({ ...calm, heat, slow: { id: 'isp', reason: '' } })).toMatchObject({ tone: 'bad', head: heat.head });
  });
});
