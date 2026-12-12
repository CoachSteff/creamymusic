// A RIFF/WAVE writer and reader for 16-bit PCM, mono or stereo (Microsoft/IBM RIFF specification, 1991).

export function encodeWav(channels: Float32Array[], sampleRate: number): Uint8Array {
  const count = channels.length;
  const frames = channels[0].length;
  const dataBytes = frames * count * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const v = new DataView(buf);
  const ascii = (at: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i)); };
  ascii(0, 'RIFF');
  v.setUint32(4, 36 + dataBytes, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, count, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * count * 2, true);
  v.setUint16(32, count * 2, true);
  v.setUint16(34, 16, true);
  ascii(36, 'data');
  v.setUint32(40, dataBytes, true);
  let at = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < count; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      v.setInt16(at, Math.round(s * 32767), true);
      at += 2;
    }
  }
  return new Uint8Array(buf);
}

export function decodeWav(bytes: Uint8Array): { sampleRate: number; channels: Float32Array[] } {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('not a RIFF/WAVE file');
  let at = 12;
  let fmt: { count: number; sampleRate: number; bits: number; format: number } | undefined;
  while (at + 8 <= bytes.length) {
    const id = tag(at);
    const size = v.getUint32(at + 4, true);
    if (id === 'fmt ') {
      fmt = { format: v.getUint16(at + 8, true), count: v.getUint16(at + 10, true),
        sampleRate: v.getUint32(at + 12, true), bits: v.getUint16(at + 22, true) };
    } else if (id === 'data') {
      if (!fmt || fmt.format !== 1 || fmt.bits !== 16) throw new Error('only 16-bit PCM is supported');
      const frames = Math.floor(size / (2 * fmt.count));
      const channels = Array.from({ length: fmt.count }, () => new Float32Array(frames));
      let p = at + 8;
      for (let i = 0; i < frames; i++) {
        for (let c = 0; c < fmt.count; c++) { channels[c][i] = v.getInt16(p, true) / 32767; p += 2; }
      }
      return { sampleRate: fmt.sampleRate, channels };
    }
    at += 8 + size + (size % 2);
  }
  throw new Error('no data chunk');
}
