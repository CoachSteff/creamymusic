#!/usr/bin/env node
/* Creamymusic design check (B-014). Pure Node, no dependencies.
   Resolves docs/design/tokens.json into hexes per theme, then checks:
   [1] the recorded CS-Workx base values match the local ui-design-system (skipped if absent),
   [2] WCAG AA on every text pair (4.5:1) and UI pair (3:1) we ship, in all three themes,
   [3] docs/design/specimen.html declares exactly the resolved hexes,
   [2b] B-064: the CS-Workx brand rules as written (reported) and the compliant options (gated),
   [4] every --cm- colour token in docs/design.md names its CS-Workx source and its three hexes.
   Run: node scripts/design-check.mjs            (exit 0 = pass)
        node scripts/design-check.mjs --css      (print the theme CSS blocks for the specimen)
        node scripts/design-check.mjs --table    (print the token table for docs/design.md)
   Same WCAG 2.x maths as ui-design-system/scripts/check.mjs. */

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { homedir } from "node:os";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const spec = JSON.parse(readFileSync(join(root, "docs/design/tokens.json"), "utf8"));
const MODE = { light: 0, dark: 1, stage: 1 };

const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const hex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();
const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (h) => { const [r, g, b] = rgb(h); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const mix = (a, b, p) => { const A = rgb(a), B = rgb(b); return hex(A.map((v, i) => v + (B[i] - v) * p / 100)); };
const clamp = (v) => Math.max(0, Math.min(255, v));

const resolve = (f, theme) => {
  if (typeof f === "string") {
    const b = spec.base[f];
    if (!b) throw new Error(`unknown base token ${f}`);
    return b[MODE[theme]];
  }
  if (f.mix) return mix(resolve(f.mix[0], theme), resolve(f.mix[1], theme), f.mix[2]);
  if (f.step) {
    const A = rgb(resolve(f.step[0], theme)), B = rgb(resolve(f.step[1], theme)), n = f.step[2];
    return hex(B.map((v, i) => clamp(v + n * (v - A[i]))));
  }
  throw new Error("bad formula " + JSON.stringify(f));
};
const describe = (f) => {
  if (typeof f === "string") return "`" + f.replace(/^(light|dark):/, "") + "`" + (/^(light|dark):/.test(f) ? ` (${f.split(":")[0]})` : "");
  if (f.mix) return `${typeof f.mix[0] === "string" ? describe(f.mix[0]) : `(${describe(f.mix[0])})`} + ${f.mix[2]}% ${describe(f.mix[1])}`;
  if (f.step) return `${describe(f.step[1])} stepped ${f.step[2]}× further from ${describe(f.step[0])}`;
};

const T = {}; // T[theme][name] = hex
for (const th of spec.themes) {
  T[th] = {};
  for (const [name, t] of Object.entries(spec.tokens)) T[th][name] = resolve(t[th], th);
}
const clipTint = (th, n) => mix(T[th]["--cm-surface"], T[th][`--cm-track-${n}`], 20);

if (process.argv.includes("--css")) {
  for (const th of spec.themes) {
    console.log(`.theme-${th} {`);
    for (const [n, v] of Object.entries(T[th])) console.log(`  ${n}: ${v};`);
    console.log("}");
  }
  process.exit(0);
}
if (process.argv.includes("--table")) {
  console.log("| Token | Role | Derived from (CS-Workx) | Light | Dark | Stage-dark |\n|---|---|---|---|---|---|");
  for (const [n, t] of Object.entries(spec.tokens)) {
    const from = spec.themes.map((th) => describe(t[th]));
    const same = from.every((x) => x === from[0]);
    const src = same ? from[0] : `light ${from[0]}; dark ${from[1]}; stage ${from[2]}`;
    console.log(`| \`${n}\` | ${t.role} | ${src} | \`${T.light[n]}\` | \`${T.dark[n]}\` | \`${T.stage[n]}\` |`);
  }
  process.exit(0);
}

let fails = 0, passes = 0;
const ok = (m) => { console.log("  ✓ " + m); passes++; };
const fail = (m) => { console.log("  ✗ " + m); fails++; };

/* [1] base values against the CS-Workx master ----------------------------- */
console.log("[1] CS-Workx base values match ui-design-system/tokens/variables.css");
const dsPath = process.env.CSWORKX_DS || join(homedir(), "Developer/ui-design-system");
const varsFile = join(dsPath, "tokens/variables.css");
if (!existsSync(varsFile)) console.log("  · skipped: ui-design-system not found (set CSWORKX_DS)");
else {
  const css = readFileSync(varsFile, "utf8");
  const vars = {};
  for (const m of css.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) vars[m[1]] = m[2];
  const valueOf = (name, mode) => {
    const v = vars[name]; if (!v) return null;
    const alias = v.match(/^var\(\s*(--[\w-]+)\s*\)$/); if (alias) return valueOf(alias[1], mode);
    const hs = [...v.matchAll(/#[0-9a-fA-F]{6}/g)].map((m) => m[0].toUpperCase());
    return /light-dark\(/.test(v) ? hs[mode] : hs[0];
  };
  for (const [key, pair] of Object.entries(spec.base)) {
    const [, pre, name] = key.match(/^(?:(light|dark):)?(--[\w-]+)$/);
    const want = pre ? [valueOf(name, pre === "light" ? 0 : 1)] : [valueOf(name, 0), valueOf(name, 1)];
    const have = pre ? [pair[0]] : pair;
    want.every((w, i) => w === have[i]) ? ok(`${key} = ${have.join(" / ")}`) : fail(`${key}: recorded ${have.join(" / ")}, master has ${want.join(" / ")}`);
  }
}

/* [2] WCAG AA ------------------------------------------------------------- */
console.log("[2] WCAG AA contrast (text ≥ 4.5:1, UI and graphics ≥ 3:1)");
const grounds = ["--cm-bg", "--cm-bg-alt", "--cm-surface", "--cm-raised"];
const pairs = []; // [label, fg, bg, min]
for (const th of spec.themes) {
  const t = T[th], P = (label, fg, bg, min) => pairs.push([`${th}: ${label}`, fg, bg, min]);
  for (const g of grounds) {
    P(`fg on ${g}`, t["--cm-fg"], t[g], 4.5);
    P(`fg-soft on ${g}`, t["--cm-fg-soft"], t[g], 4.5);
    if (g !== "--cm-surface") P(`link on ${g}`, t["--cm-link"], t[g], 4.5);
    P(`success on ${g}`, t["--cm-success"], t[g], 4.5);
    P(`error on ${g}`, t["--cm-error"], t[g], 4.5);
  }
  P("link-card on --cm-surface", t["--cm-link-card"], t["--cm-surface"], 4.5);
  P("fg on accent-soft (sounding token, callout)", t["--cm-fg"], t["--cm-accent-soft"], 4.5);
  P("on-accent on accent (primary button)", t["--cm-on-accent"], t["--cm-accent"], 4.5);
  P("bg on fg (pressed toggle, mute/solo)", t["--cm-bg"], t["--cm-fg"], 4.5);
  for (let n = 1; n <= 8; n++) P(`fg on track-${n} clip tint`, t["--cm-fg"], clipTint(th, n), 4.5);
  P("meter scale label (fg-soft) on surface", t["--cm-fg-soft"], t["--cm-surface"], 4.5);
  for (const g of ["--cm-bg", "--cm-bg-alt", "--cm-surface"]) {
    P(`fg-faint (ticks, slider track) on ${g}`, t["--cm-fg-faint"], t[g], 3);
    P(`playhead and focus edge on ${g}`, t["--cm-playhead"], t[g], 3);
    P(`slider thumb (fg) on ${g}`, t["--cm-fg"], t[g], 3);
    for (let n = 1; n <= 8; n++) P(`track-${n} stripe on ${g}`, t[`--cm-track-${n}`], t[g], 3);
  }
  P("unlit CLIP lamp label (fg-faint) on meter-well", t["--cm-fg-faint"], t["--cm-meter-well"], 4.5);
  P("lit CLIP lamp label (meter-peak) on meter-hot", t["--cm-meter-peak"], t["--cm-meter-hot"], 4.5);
  for (const m of ["safe", "warn", "hot", "peak"]) P(`meter-${m} on meter-well`, t[`--cm-meter-${m}`], t["--cm-meter-well"], 3);
}
for (const [label, fg, bg, min] of pairs) {
  const r = ratio(fg, bg);
  const line = `${label}: ${fg} on ${bg} = ${r.toFixed(2)}:1 (need ${min})`;
  r >= min ? ok(line) : fail(line);
}
console.log("  · stage-dark bg " + T.stage["--cm-bg"] + (lum(T.stage["--cm-bg"]) < lum("#393939") ? " is darker than #393939" : " is NOT darker than #393939"));
if (!(lum(T.stage["--cm-bg"]) < lum("#393939"))) fail("stage-dark must be darker than #393939");

/* [2b] B-064: the CS-Workx brand rules, restored or proven impossible --- */
console.log("[2b] B-064 brand rules and options (rule rows are reported; option rows are gated)");
const B = spec.base, sig = B["--color-signature"][0], strong = B["--color-signature-strong"][0], white = "#FFFFFF";
const lp = B["--color-paper"][0], lpa = B["--color-paper-alt"][0], ls = B["--color-surface"][0], ink = B["--color-ink"][0];
const dp = B["--color-paper"][1], dpa = B["--color-paper-alt"][1], dsf = B["--color-surface"][1], draised = B["--surface-raised"][1];
const dInk = B["--color-ink"][1], dSoft = B["--color-signature-soft"][0];
const brand = [
  // [id, label, fg, bg, min or null (null = the CS-Workx rule as written, reported only)]
  ["1 rule", "white on #00BFFF fill", white, sig, null],
  ["1 rule", "white on --color-signature-strong (hover token)", white, strong, null],
  ["1A", "ink (--color-on-sunflower) on #00BFFF fill", ink, sig, 4.5],
  ["1B", "white on --color-signature + 40% --color-ink (#0B7DA2, new shade)", white, mix(sig, ink, 40), 4.5],
  ["1C", "white on ink fill", white, ink, 4.5],
  ["1C", "blue inset bar on ink fill (non-text)", sig, ink, 3],
  ["2 rule", "#00BFFF text on light paper", sig, lp, null],
  ["2 rule", "#00BFFF text on light paper-alt", sig, lpa, null],
  ["2 rule", "#00BFFF text on white surface", sig, ls, null],
  ["2 rule", "--color-signature-strong text on light paper", strong, lp, null],
  ["2A", "ink link text on light paper", ink, lp, 4.5],
  ["2A", "ink link text on light paper-alt", ink, lpa, 4.5],
  ["2A", "blue underline on light paper (decorative, reported)", sig, lp, null],
  ["2B", "--color-signature + 50% --color-ink (#0E6D8B) on light paper", mix(sig, ink, 50), lp, 4.5],
  ["2B", "--color-signature + 50% --color-ink (#0E6D8B) on light paper-alt", mix(sig, ink, 50), lpa, 4.5],
  ["2B", "--color-signature + 50% --color-ink (#0E6D8B) on white", mix(sig, ink, 50), ls, 4.5],
  ["2C", "ink label on --color-signature-soft badge", ink, dSoft, 4.5],
  ["2C", "ink-soft eyebrow on light paper, blue marker beside it", B["--color-ink-soft"][0], lp, 4.5],
  ["3 rule", "#00BFFF link on dark paper (restored)", sig, dp, 4.5],
  ["3 rule", "#00BFFF link on dark paper-alt (restored)", sig, dpa, 4.5],
  ["3 rule", "#00BFFF link on dark --surface-raised (restored)", sig, draised, 4.5],
  ["3 rule", "#00BFFF link on dark surface (cards)", sig, dsf, null],
  ["3A", "dark ink link text on dark surface", dInk, dsf, 4.5],
  ["3A", "blue underline on dark surface (non-text)", sig, dsf, 3],
  ["3B", "--color-signature + 15% paper (#26C8FE) on dark surface, new shade", mix(sig, lp, 15), dsf, 4.5],
  ["3C", "#00BFFF link on a card set in --surface-raised", sig, draised, 4.5],
];
const brandRatios = [];
for (const [id, label, fg, bg, min] of brand) {
  const r = ratio(fg, bg), line = `${id}: ${label}: ${fg} on ${bg} = ${r.toFixed(2)}:1`;
  brandRatios.push([id, r.toFixed(2)]);
  if (min === null) console.log(`  · ${line} (reported${r >= 4.5 ? ", passes 4.5" : r >= 3 ? ", passes 3:1 only" : ", fails even 3:1"})`);
  else r >= min ? ok(`${line} (need ${min})`) : fail(`${line} (need ${min})`);
}

/* [3] specimen declares the resolved hexes -------------------------------- */
console.log("[3] docs/design/specimen.html uses the resolved tokens");
const rd = (f) => (existsSync(join(root, f)) ? readFileSync(join(root, f), "utf8") : "");
const html = rd("docs/design/specimen.html");
for (const th of spec.themes) {
  const block = html.match(new RegExp(`\\.theme-${th}\\s*\\{([^}]*)\\}`));
  if (!block) { fail(`no .theme-${th} block`); continue; }
  const bad = Object.entries(T[th]).filter(([n, v]) => !new RegExp(`${n}:\\s*${v};`, "i").test(block[1]));
  bad.length ? fail(`${th}: ${bad.map(([n, v]) => `${n} should be ${v}`).join(", ")}`) : ok(`${th}: all ${Object.keys(T[th]).length} colour tokens match`);
}
if (/(src|href)\s*=\s*["']https?:|url\(\s*["']?https?:|@import/i.test(html)) fail("specimen makes a network request");
else ok("specimen makes no network requests");

const opts = rd("docs/design/brand-options.html");
if (!opts) fail("docs/design/brand-options.html missing");
else {
  /(src|href)\s*=\s*["']https?:|url\(\s*["']?https?:|@import/i.test(opts) ? fail("brand-options makes a network request") : ok("brand-options makes no network requests");
  const missing = brandRatios.filter(([, r]) => !opts.includes(r + ":1"));
  missing.length ? fail(`brand-options lacks ratios ${missing.map(([i, r]) => `${i} ${r}`).join(", ")}`) : ok(`brand-options quotes all ${brandRatios.length} computed ratios`);
}

/* [4] design.md names a CS-Workx source and the hexes for every token ----- */
console.log("[4] docs/design.md: every token names its CS-Workx source");
const md = rd("docs/design.md");
for (const n of Object.keys(spec.tokens)) {
  const row = md.split("\n").find((l) => l.startsWith(`| \`${n}\` |`));
  if (!row) { fail(`${n} missing from the table`); continue; }
  const named = /`--(color|surface)-[\w-]+`/.test(row);
  const hexes = spec.themes.every((th) => row.toUpperCase().includes(T[th][n]));
  named && hexes ? ok(`${n}`) : fail(`${n}: ${named ? "" : "no CS-Workx source "}${hexes ? "" : "hexes differ from tokens.json"}`);
}
{
  const missing = brandRatios.filter(([, r]) => !md.includes(r + ":1"));
  missing.length ? fail(`design.md lacks B-064 ratios ${missing.map(([i, r]) => `${i} ${r}`).join(", ")}`) : ok(`design.md quotes all ${brandRatios.length} B-064 ratios`);
}
const nonColour = md.split("\n").filter((l) => /^\| `--cm-(font|text|leading|space|row|control|radius|pad|gap|touch|dense)/.test(l));
for (const l of nonColour) /`--(font|text|leading|space|radius|touch|tracking|weight)[\w-]*`/.test(l.split("|").slice(2).join("|")) ? ok(l.split("|")[1].trim()) : fail(`${l.split("|")[1].trim()}: no CS-Workx source`);

console.log(`\n${passes} passed, ${fails} failed`);
console.log(fails === 0 ? "RESULT: PASS" : `RESULT: FAIL (${fails})`);
process.exit(fails === 0 ? 0 : 1);
