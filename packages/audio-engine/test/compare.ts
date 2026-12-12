/** RMS of (render − reference) relative to RMS of the reference, in dB, over all channels. */
export function differenceDb(render: Float32Array[], reference: Float32Array[]): number {
  let diff = 0;
  let ref = 0;
  for (let c = 0; c < reference.length; c++) {
    const a = render[c];
    const b = reference[c];
    if (a.length !== b.length) throw new Error(`length ${a.length} ≠ reference ${b.length}`);
    for (let i = 0; i < b.length; i++) { diff += (a[i] - b[i]) ** 2; ref += b[i] ** 2; }
  }
  return 10 * Math.log10(diff / ref);
}
