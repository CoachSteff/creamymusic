// npm run bench: measures Creamymusic against the PRD section 6 targets, in Node and in headless Chromium.
//
// For each workload in bench/workloads.ts it prints p50 and p95 (nearest rank) and, judged on p95 < target, pass or
// fail; it writes bench/results.json (shape: bench/results.schema.json). A machine busy with other work makes the
// numbers meaningless, so when the one-minute load average (the higher of the readings before and after the run) is
// above the CPU count the run is marked "reliable": false, nothing is judged, and it exits 2 with a one-line reason.
//
// Usage: node bench/run.mjs [--force] [--runs N] [--out path]
//   --force  judge even on a loaded machine (the results still say "reliable": false)
//   --runs   runs per workload, default 30 (the scheduler takes 100 ticks per run)
//   --out    where to write the results, default bench/results.json
// Exit codes: 0 every target met, 1 a target missed, 2 machine too loaded to judge.
//
// The Chromium page is served from a routed https://creamymusic.test origin (AudioWorklet needs a secure context),
// as in packages/audio-engine/scripts/browser-check.mjs: no port is opened and nothing leaves the machine. It is
// cross-origin isolated (COOP/COEP) so performance.now() has microsecond rather than 100 µs resolution.
// Needs the pinned browser once: npx playwright-core install chromium-headless-shell

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, loadavg } from 'node:os';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { runAll } from './workloads.ts';

const root = new URL('..', import.meta.url).pathname;
const { values: args } = parseArgs({
  options: {
    force: { type: 'boolean', default: false },
    runs: { type: 'string', default: '30' },
    out: { type: 'string', default: join(root, 'bench/results.json') },
  },
});
const runs = Number(args.runs);
if (!Number.isInteger(runs) || runs < 1) throw new RangeError(`--runs must be a positive whole number, got ${args.runs}`);

const behaviour = join(root, 'packages/mini/test/behaviour');
const corpus = readdirSync(behaviour).filter((f) => f.endsWith('.json')).sort()
  .flatMap((f) => JSON.parse(readFileSync(join(behaviour, f), 'utf8')).cases.map((c) => c.src));

const cpuCount = cpus().length;
const loadStart = loadavg();
console.log(`load average (1 min) ${loadStart[0].toFixed(2)} on ${cpuCount} CPUs; ${runs} runs per workload`);

const node = await runAll({ corpus, runs });

const bundle = async (entry, format, globalName) => (await build({
  entryPoints: [join(root, entry)], bundle: true, format, globalName, write: false, target: 'es2022', platform: 'browser',
})).outputFiles[0].text;
const worklet = await bundle('packages/audio-engine/src/worklet.ts', 'esm');
const page = await bundle('bench/workloads.ts', 'iife', 'creamyBench');
const ORIGIN = 'https://creamymusic.test';
const isolated = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };

const browser = await chromium.launch();
let web;
let browserVersion;
try {
  browserVersion = `${browser.browserType().name()} ${browser.version()}`;
  const tab = await browser.newPage();
  await tab.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== ORIGIN) return route.abort(); // no network
    const headers = isolated;
    if (url.pathname === '/worklet.js') return route.fulfill({ contentType: 'text/javascript', headers, body: worklet });
    if (url.pathname === '/page.js') return route.fulfill({ contentType: 'text/javascript', headers, body: page });
    return route.fulfill({ contentType: 'text/html', headers, body: '<!doctype html><script src="/page.js"></script>' });
  });
  await tab.goto(`${ORIGIN}/`);
  if (!(await tab.evaluate(() => globalThis.crossOriginIsolated))) console.warn('warning: the page is not cross-origin isolated');
  web = await tab.evaluate(async ({ corpus, runs }) => {
    // Playwright's routing does not see worklet fetches, so load the module through a blob: URL.
    const code = await (await fetch('/worklet.js')).text();
    const workletUrl = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    return window.creamyBench.runAll({ corpus, runs, workletUrl });
  }, { corpus, runs });
} finally {
  await browser.close();
}

const loadEnd = loadavg();
const loadAverage = Math.max(loadStart[0], loadEnd[0]);
const reliable = loadAverage <= cpuCount;
const judged = reliable || args.force;

const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
const metrics = [['node', node], ['chromium', web]].flatMap(([runtime, workloads]) => workloads.map((w) => {
  const sorted = [...w.samples].sort((a, b) => a - b);
  const p50 = percentile(sorted, 50);
  const p95 = percentile(sorted, 95);
  return { name: `${runtime}.${w.name}`, runtime, p50, p95, target: w.target, pass: judged ? p95 < w.target : null, samples: sorted.length, detail: w.detail };
}));

const ms = (x) => `${x.toFixed(3)} ms`.padStart(11);
for (const m of metrics) {
  const verdict = m.pass === null ? 'not judged' : m.pass ? 'pass' : 'FAIL';
  console.log(`${m.name.padEnd(26)} p50 ${ms(m.p50)}  p95 ${ms(m.p95)}  target p95 < ${m.target} ms  ${verdict}`);
}

const reason = reliable ? null
  : `one-minute load average ${loadAverage.toFixed(2)} is above the ${cpuCount} CPUs, so the timings say more about the other work than about Creamymusic`;
const results = {
  date: new Date().toISOString(),
  reliable,
  reason,
  forced: args.force,
  loadAverage,
  loadAverages: { start: loadStart, end: loadEnd },
  cpus: cpuCount,
  node: process.version,
  browser: browserVersion,
  env: { platform: process.platform, arch: process.arch, cpuModel: cpus()[0]?.model ?? 'unknown', runs },
  metrics,
};
mkdirSync(dirname(args.out), { recursive: true });
writeFileSync(args.out, `${JSON.stringify(results, null, 2)}\n`);
console.log(`node ${process.version}, ${browserVersion}; load average (1 min) ${loadStart[0].toFixed(2)} before, ${loadEnd[0].toFixed(2)} after; wrote ${args.out}`);

if (!judged) {
  console.error(`unreliable: ${reason}; rerun on a quieter machine or pass --force`);
  process.exit(2);
}
const failed = metrics.filter((m) => !m.pass);
if (!reliable) console.warn(`forced: judged anyway, but ${reason}`);
console.log(failed.length ? `${failed.length} of ${metrics.length} targets missed` : `all ${metrics.length} targets met`);
process.exit(failed.length ? 1 : 0);
