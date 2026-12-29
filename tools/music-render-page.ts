// The page side of `tools/music-render.mjs`: the game's conductor and players on an OfflineAudioContext. Vite serves it as a module.
import { createConductor } from '@/app/audio/band/conductor';
import type { BandOut, Mood, PlannedNote } from '@/app/audio/band/plan';
import { BAND_FILES, createPlayer } from '@/app/audio/band/player';
import { MIX } from '@/app/audio/mixTokens';

/** What to play: a mood from the start of a piece, in a key (a pitch class). */
export interface RenderJob {
  mood: Mood;
  seconds: number;
  piece: number;
  key: number;
}
/** The samples as 16-bit stereo in base64, and what was played. */
export interface Rendered {
  b64: string;
  peak: number;
  notes: number;
  /** The most notes that sound at once. */
  most: number;
  tookMs: number;
}

async function decodeBand(ctx: OfflineAudioContext): Promise<Map<string, AudioBuffer>> {
  const files = BAND_FILES.map(async (f): Promise<[string, AudioBuffer]> => {
    const got = await fetch(`/audio/${f}`);
    return [f, await ctx.decodeAudioData(await got.arrayBuffer())];
  });
  return new Map(await Promise.all(files));
}

/** Plans the whole time on a clock of its own: the notes wait in the context until it renders. Returns the notes. */
function perform(player: BandOut, { mood, seconds, piece, key }: RenderJob): PlannedNote[] {
  const heard: PlannedNote[] = [];
  const play = (notes: readonly PlannedNote[]): void => {
    const inTime = notes.filter((n) => n.at < seconds);
    heard.push(...inTime);
    player.play(inTime);
  };
  const conductor = createConductor({ ...player, play }, { piece, bar: 0 });
  for (let t = 0; t < seconds; t += 0.25) {
    conductor.wish({ mood, keyPc: key }, t);
    conductor.tick(t);
  }
  return heard;
}

const endOf = (n: PlannedNote): number => n.at + (n.length ?? 1.5) + 0.25;

/** The samples as 16-bit stereo, and the highest one. */
function toPcm(buffer: AudioBuffer): { pcm: Int16Array<ArrayBuffer>; peak: number } {
  const pcm = new Int16Array(buffer.length * 2);
  let peak = 0;
  for (const c of [0, 1]) {
    for (const [i, v] of buffer.getChannelData(c).entries()) {
      peak = Math.max(peak, Math.abs(v));
      pcm[2 * i + c] = Math.round(Math.max(-1, Math.min(1, v)) * 32_767);
    }
  }
  return { pcm, peak };
}

function toBase64(bytes: Uint8Array): string {
  const CHUNK = 32_768;
  let text = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    text += String.fromCodePoint(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(text);
}

export async function renderMusic(job: RenderJob): Promise<Rendered> {
  const ctx = new OfflineAudioContext(2, Math.round(job.seconds * MIX.sampleRate), MIX.sampleRate);
  const sounds = await decodeBand(ctx);
  const bus = ctx.createGain();
  bus.gain.value = 10 ** (MIX.buses.music.defaultDb / 20);
  bus.connect(ctx.destination);
  const notes = perform(
    createPlayer(ctx, bus, (f) => sounds.get(f)),
    job,
  );
  const t0 = performance.now();
  const done = await ctx.startRendering();
  const tookMs = performance.now() - t0;
  const { pcm, peak } = toPcm(done);
  const most = Math.max(...notes.map(({ at }) => notes.filter((n) => n.at <= at && endOf(n) > at).length));
  return { b64: toBase64(new Uint8Array(pcm.buffer)), peak, notes: notes.length, most, tookMs };
}
globalThis.__renderMusic = renderMusic;
