import { describe, expect, it } from 'vitest';
import type { Phase } from '../../worker/game/game';
import { plainStatus } from './logic';
import { key, snap } from './testdata';

const plugged = key({ label: '#71 log' });
const at = (phase: Phase, more: Parameters<typeof snap>[0] = {}) =>
  plainStatus(snap({ phase, powered: phase !== 'off', plugged, ...more }));

describe('the state of the PC in plain words', () => {
  it.each<[Phase, string, string]>([
    ['posting', 'Starting', 'busy'],
    ['mounting', 'Checking the drives', 'busy'],
    ['booting-os', 'Starting the OS', 'busy'],
    ['waiting-for-key', 'Waiting for a key', 'warn'],
    ['loading', 'Loading #71 log', 'ok'],
    ['running', 'Running #71 log', 'ok'],
    ['writing', 'Saving #71 log', 'ok'],
    ['ingesting', 'Reading #71 log', 'ok'],
    ['flashing', 'Saving #71 log', 'ok'],
    ['done-remove-key', 'Remove the key', 'warn'],
  ])('%s reads "%s"', (phase, word, tone) => {
    const p = at(phase);
    expect([p.word, p.tone]).toStrictEqual([word, tone]);
    expect(p.title).not.toBe('');
  });

  it('is off, or has no power', () => {
    expect(at('off', { noPowerReason: null })).toMatchObject({ word: 'Off', tone: 'idle', ring: 0 });
    expect(at('off', { noPowerReason: 'the power cable is out' })).toMatchObject({
      word: 'No power',
      tone: 'bad',
      title: 'the power cable is out',
    });
  });

  it('halts for three reasons', () => {
    expect(at('halted', { keyIgnored: true }).word).toBe('Restart the PC');
    expect(at('halted', { haltReason: 'no-boot-media' }).word).toBe('No key at the start');
    expect(at('halted', { haltReason: 'job-done' }).word).toBe('Remove the key');
    expect(at('halted', { haltReason: 'job-done', autoEject: true }).word).toBe('Job done');
  });

  it('halts for want of an OS once the jobs come over the network', () => {
    const { net } = snap({}),
      online = { haltReason: 'no-boot-media' as const, os: null, net: { ...net, usbRetired: true } };
    expect(at('halted', { ...online, storage: [] }).word).toBe('Needs a drive');
    expect(at('halted', { ...online, storage: [], net }).word).toBe('No key at the start');
  });

  it('shows the reason of an error as a sentence', () => {
    expect(at('error', { postFailed: true, phaseReason: 'no memory found' })).toMatchObject({
      word: 'No memory found',
      tone: 'bad',
      ring: 1,
    });
  });

  it('follows the boot, and does not invent a progress for a job', () => {
    expect(at('posting', { bootProgress: 0.4 }).ring).toBe(0.4);
    expect(at('running').ring).toBeNull();
  });

  it('waits for a key, or for a job once the link brings them', () => {
    const s = snap();
    expect(at('idle-os', { plugged: null }).word).toBe('Waiting for a key');
    expect(at('idle-os', { plugged: null, net: { ...s.net, usbRetired: true } }).word).toBe('Waiting for a job');
  });

  it('says that a job is on its way in, and how far it is', () => {
    const s = snap(),
      load = { jobId: 1, dir: 'down', totalMB: 10, doneMB: 4, persisted: false } as const,
      transfers = [
        { ...load, label: '#8 page', percent: 10, etaTicks: 40 },
        { ...load, label: '#7 scan', percent: 40, etaTicks: 12 },
      ];
    expect(at('idle-os', { plugged: null, net: { ...s.net, usbRetired: true, transfers } })).toMatchObject({
      word: 'Downloading #7 scan',
      ring: 0.4,
    });
  });
});
