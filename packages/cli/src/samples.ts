// Loads the sample bank from disk for headless renders (B-117): the studio's own CC0 bank by default, or any
// folder with the same manifest.json layout. Decoding is audio-engine's shared path, the one the browser uses.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeBank, type LoadedBank, type Manifest } from '@creamymusic/audio-engine';

/** The studio's bank, packages/ui-studio/public/samples. */
export const DEFAULT_SAMPLES = fileURLToPath(new URL('../../ui-studio/public/samples', import.meta.url));

/**
 * Reads `dir`/manifest.json and every file it lists, decoded at `rate`. A file that is missing or does not decode
 * is skipped with a warning. Throws only when the manifest itself cannot be read.
 */
export function loadBankDir(dir: string, rate: number, warn: (message: string) => void): LoadedBank {
  let manifest: Manifest;
  try {
    manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as Manifest;
    if (!Array.isArray(manifest?.sounds)) throw new Error('it lists no sounds');
  } catch (e) {
    throw new Error(`could not read the sample manifest in ${dir}: ${e instanceof Error ? e.message : String(e)}`);
  }
  const bytes = manifest.sounds.map((s) => s.files.map((f) => {
    try {
      return readFileSync(join(dir, f.file));
    } catch {
      return undefined;
    }
  }));
  return decodeBank(manifest, bytes, rate, warn);
}
