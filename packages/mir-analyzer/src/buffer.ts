// Level and spectrum of rendered audio. RMS and peak are exact over every sample; the spectral features come from
// Meyda, frame by frame over the mono mix, averaged over the frames that are not silent.

import Meyda from 'meyda';

export const FRAME_SIZE = 2048;
/** Frames quieter than this (RMS, linear; about -80 dBFS) carry no spectrum worth averaging. */
const SILENT_RMS = 1e-4;
export const BARK_BANDS = 24;

export type BufferAnalysis = {
  frames: number;
  sampleRate: number;
  /** Over all channels and samples. Linear, and in dBFS (a full-scale sine is -3.01 dBFS). */
  rms: number;
  rmsDb: number;
  peak: number;
  peakDb: number;
  /** Hz. Mean over the frames that are not silent; 0 when every frame is silent. */
  spectralCentroid: number;
  /** Hz below which 99 % of the spectral energy lies (Meyda's definition), mean over frames that are not silent. */
  spectralRolloff: number;
  /** Meyda's specific loudness in 24 Bark bands, and its total, mean over frames that are not silent. */
  loudness: { specific: number[]; total: number };
  /** How many frames went into the spectral means. */
  analysedFrames: number;
};

const toDb = (x: number) => (x > 0 ? 20 * Math.log10(x) : -Infinity);

export function analyseBuffer(channels: readonly Float32Array[], sampleRate: number): BufferAnalysis {
  if (channels.length === 0) throw new RangeError('need at least one channel');
  const length = channels[0].length;
  if (channels.some((c) => c.length !== length)) throw new RangeError('channels differ in length');
  if (!(sampleRate > 0)) throw new RangeError(`sampleRate must be positive, got ${sampleRate}`);

  let sum = 0;
  let peak = 0;
  for (const c of channels) {
    for (let i = 0; i < length; i++) {
      const x = c[i];
      sum += x * x;
      const a = Math.abs(x);
      if (a > peak) peak = a;
    }
  }
  const rms = length ? Math.sqrt(sum / (length * channels.length)) : 0;

  const mono = new Float32Array(length);
  for (const c of channels) for (let i = 0; i < length; i++) mono[i] += c[i] / channels.length;

  Meyda.bufferSize = FRAME_SIZE;
  Meyda.sampleRate = sampleRate;
  Meyda.windowingFunction = 'hanning';
  let centroid = 0;
  let rolloff = 0;
  let total = 0;
  const specific = new Array<number>(BARK_BANDS).fill(0);
  let analysed = 0;
  const frame = new Float32Array(FRAME_SIZE);
  for (let start = 0; start < length; start += FRAME_SIZE) {
    frame.fill(0);
    frame.set(mono.subarray(start, Math.min(start + FRAME_SIZE, length)));
    let e = 0;
    for (let i = 0; i < FRAME_SIZE; i++) e += frame[i] * frame[i];
    if (Math.sqrt(e / FRAME_SIZE) < SILENT_RMS) continue;
    const f = Meyda.extract(['spectralCentroid', 'spectralRolloff', 'loudness'], frame);
    if (!f) continue;
    // Meyda gives the centroid as a bin index of the half spectrum; one bin is sampleRate / FRAME_SIZE Hz.
    centroid += (f.spectralCentroid ?? 0) * (sampleRate / FRAME_SIZE);
    rolloff += f.spectralRolloff ?? 0;
    if (f.loudness) {
      total += f.loudness.total;
      for (let b = 0; b < BARK_BANDS; b++) specific[b] += f.loudness.specific[b] ?? 0;
    }
    analysed++;
  }
  const mean = (x: number) => (analysed ? x / analysed : 0);
  return {
    frames: length,
    sampleRate,
    rms,
    rmsDb: toDb(rms),
    peak,
    peakDb: toDb(peak),
    spectralCentroid: mean(centroid),
    spectralRolloff: mean(rolloff),
    loudness: { specific: specific.map(mean), total: mean(total) },
    analysedFrames: analysed,
  };
}
