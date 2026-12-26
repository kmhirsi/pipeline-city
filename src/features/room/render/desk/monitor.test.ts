import { describe, expect, it } from 'vitest';
import { monitorView, standbyLook } from './monitor';
import type * as monitorTypes from './monitor';

const base: monitorTypes.MonitorInput = {
  powered: true,
  monitorLive: true,
  phase: 'running',
  postFailed: false,
  display: 'HELLO',
};

describe('monitorView', () => {
  it('shows the sim text when live and healthy', () => {
    expect(monitorView(base)).toStrictEqual({ text: 'HELLO', noSignal: false });
  });
  it('shows NO SIGNAL, not a blank screen, after a PSU trip or a burnt part (phase error, no POST failure)', () => {
    expect(monitorView({ ...base, phase: 'error' })).toStrictEqual({ text: '', noSignal: true });
  });
  it('shows NO SIGNAL while the machine is on and the video cable is out', () => {
    expect(monitorView({ ...base, monitorLive: false, display: '' })).toStrictEqual({ text: '', noSignal: true });
  });
  it('keeps a POST error text on screen', () => {
    expect(monitorView({ ...base, phase: 'error', postFailed: true, display: 'NO CPU' })).toStrictEqual({
      text: 'NO CPU',
      noSignal: false,
    });
  });
  it('says no NO SIGNAL while the machine is off', () => {
    expect(monitorView({ ...base, powered: false, phase: 'off' }).noSignal).toBe(false);
  });
});

/** The standby look of the monitor, `m` over the base input. */
const look = (m: Partial<monitorTypes.MonitorInput>, osOn = false) => {
  const i = { ...base, ...m };
  return standbyLook(i, monitorView(i), osOn);
};

describe('standbyLook', () => {
  it('is the standby screen while the machine is off', () => {
    expect(look({ powered: false, phase: 'off', display: '' })).toBe('off');
  });
  it('is the mark alone while the machine is on and has no picture yet (the cold-boot wait)', () => {
    expect(look({ phase: 'posting', display: '' })).toBe('wait');
  });
  it('is nothing while the screen has its own content', () => {
    expect(look({})).toBeNull(); // text
    expect(look({ phase: 'error' })).toBeNull(); // NO SIGNAL
    expect(look({ display: '' }, true)).toBeNull(); // the OS screen
  });
});
