// Proves the browser path: renders every golden case in headless Chromium (OfflineAudioContext driving the
// Engine through an AudioWorklet) and compares it with the Node render of the same events.
// Run: npm run test:browser -w @creamymusic/audio-engine
// Needs the pinned browser once: npx playwright-core install chromium-headless-shell
//
// The page is served from a routed https://creamymusic.test origin (AudioWorklet needs a secure context),
// so no local port is opened and nothing leaves the machine.

import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { renderOffline } from '../src/engine.ts';
import { CASES, DURATION, SAMPLE_RATE, SEED, testSample } from '../test/cases.ts';
import { differenceDb } from '../test/compare.ts';

const root = new URL('..', import.meta.url).pathname;
const bundle = async (entry, format, globalName) => (await build({
  entryPoints: [root + entry], bundle: true, format, globalName, write: false, target: 'es2022',
})).outputFiles[0].text;

const worklet = await bundle('src/worklet.ts', 'esm');
const page = await bundle('src/browser.ts', 'iife', 'creamy');
const ORIGIN = 'https://creamymusic.test';

const browser = await chromium.launch();
let failed = 0;
try {
  const tab = await browser.newPage();
  await tab.route(`${ORIGIN}/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/worklet.js') return route.fulfill({ contentType: 'text/javascript', body: worklet });
    if (path === '/page.js') return route.fulfill({ contentType: 'text/javascript', body: page });
    return route.fulfill({ contentType: 'text/html', body: '<!doctype html><script src="/page.js"></script>' });
  });
  await tab.goto(`${ORIGIN}/`);
  console.log(`browser: ${browser.browserType().name()} ${browser.version()}`);
  console.log('case\tdifference (dB, RMS rel. reference)\tmax |diff|\tbit-identical');

  for (const [name, events] of Object.entries(CASES)) {
    const samples = testSample();
    const opts = { sampleRate: SAMPLE_RATE, duration: DURATION, seed: SEED };
    const node = renderOffline(events, { ...opts, samples });
    const web = (await tab.evaluate(async ({ events, opts, samples }) => {
      const bank = { pluck: { sampleRate: samples.sampleRate, channels: [Float32Array.from(samples.data)] } };
      // Playwright's routing does not see worklet fetches, so load the module through a blob: URL.
      const code = await (await fetch('/worklet.js')).text();
      const workletUrl = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
      const out = await window.creamy.renderInBrowser(events, { ...opts, samples: bank, workletUrl });
      return out.map((ch) => Array.from(ch));
    }, { events, opts, samples: { sampleRate: samples.pluck.sampleRate, data: Array.from(samples.pluck.channels[0]) } }))
      .map((ch) => Float32Array.from(ch));

    let maxDiff = 0;
    let identical = true;
    for (let c = 0; c < 2; c++) {
      for (let i = 0; i < node[c].length; i++) {
        const d = Math.abs(node[c][i] - web[c][i]);
        if (d > maxDiff) maxDiff = d;
        if (!Object.is(node[c][i], web[c][i])) identical = false;
      }
    }
    const db = differenceDb(web, node);
    const shown = Number.isFinite(db) ? db.toFixed(1) : '-inf';
    console.log(`${name}\t${shown}\t${maxDiff.toExponential(2)}\t${identical ? 'yes' : 'no'}`);
    if (!(db <= -60)) failed++;
  }
} finally {
  await browser.close();
}
console.log(failed ? `${failed} case(s) differ by more than -60 dB` : 'all cases agree within -60 dB');
process.exit(failed ? 1 : 0);
