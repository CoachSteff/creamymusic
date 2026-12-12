// A minimal RIFF/WAVE writer and reader: 16-bit PCM, mono (WAVE format, Microsoft/IBM 1991 RIFF spec).

export function encodeWav(samples: Float32Array, sampleRate: number): Uint8Array {
  const dataBytes = samples.length * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const v = new DataView(buf);
  const ascii = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  ascii(0, 'RIFF');
  v.setUint32(4, 36 + dataBytes, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  v.setUint32(16, 16, true); // fmt chunk size
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // channels
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true); // byte rate
  v.setUint16(32, 2, true); // block align
  v.setUint16(34, 16, true); // bits per sample
  ascii(36, 'data');
  v.setUint32(40, dataBytes, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, Math.round(s * 32767), true);
  }
  return new Uint8Array(buf);
}

export type WavInfo = { sampleRate: number; channels: number; bitsPerSample: number; seconds: number; rmsDbfs: number };

/** Reads the header chunks to get the duration, then measures RMS of 16-bit PCM data in dBFS. */
export function inspectWav(bytes: Uint8Array): WavInfo {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('not a RIFF/WAVE file');
  let at = 12;
  let fmt: { channels: number; sampleRate: number; byteRate: number; bits: number } | undefined;
  while (at + 8 <= bytes.length) {
    const id = tag(at);
    const size = v.getUint32(at + 4, true);
    if (id === 'fmt ') {
      fmt = { channels: v.getUint16(at + 10, true), sampleRate: v.getUint32(at + 12, true),
        byteRate: v.getUint32(at + 16, true), bits: v.getUint16(at + 22, true) };
    } else if (id === 'data') {
      if (!fmt || fmt.bits !== 16) throw new Error('only 16-bit PCM is supported');
      let sum = 0;
      const count = size / 2;
      for (let i = 0; i < count; i++) sum += (v.getInt16(at + 8 + i * 2, true) / 32768) ** 2;
      const rms = Math.sqrt(sum / count);
      return { sampleRate: fmt.sampleRate, channels: fmt.channels, bitsPerSample: fmt.bits,
        seconds: size / fmt.byteRate, rmsDbfs: 20 * Math.log10(rms) };
    }
    at += 8 + size + (size % 2);
  }
  throw new Error('no data chunk');
}
