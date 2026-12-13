#!/usr/bin/env node
/* Creamymusic design check (B-014, B-240). Pure Node, no dependencies.
   Reads the design-system tokens from the pinned package @coachsteff/designed-by-coachsteff (its
   tokens/variables.css, as installed by npm ci), resolves docs/design/tokens.json into hexes per theme, then checks:
   [1] the package is installed at the version packages/ui-studio pins, and has every token the formulas name,
   [2] WCAG AA on every text pair (4.5:1) and UI pair (3:1) we ship, in all three themes; the CS-Workx brand
       pairs (white on the blue fill, blue text on any ground) are listed as accepted by Steff, not gated (B-067),
   [3] docs/design/specimen.html declares exactly the resolved hexes,
   [4] every --cm- colour token in docs/design.md names its CS-Workx source and its three hexes,
   [5] packages/ui-studio/src/theme/tokens.css is the generated --app-css, and no --cm-* in the studio's CSS is a
       literal where the package has a rule (only tokens.json "studioOnly" may be literals, each with its reason).
   Run: node scripts/design-check.mjs            (exit 0 = pass)
        node scripts/design-check.mjs --css      (print the theme CSS blocks, as hexes, for the specimen)
        node scripts/design-check.mjs --app-css  (print packages/ui-studio/src/theme/tokens.css)
        node scripts/design-check.mjs --table    (print the token table for docs/design.md)
   Same WCAG 2.x maths as designed-by-coachsteff/scripts/check.mjs. */

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const spec = JSON.parse(readFileSync(join(root, "docs/design/tokens.json"), "utf8"));
const MODE = { light: 0, dark: 1, stage: 1 };
const PKG = "@coachsteff/designed-by-coachsteff";
const studio = join(root, "packages/ui-studio");

/* The design-system tokens, from the installed package (never a sibling checkout). */
const need = createRequire(join(studio, "package.json"));
let varsFile, pkgVersion;
try {
  varsFile = need.resolve(`${PKG}/tokens/variables.css`);
  pkgVersion = JSON.parse(readFileSync(join(dirname(varsFile), "..", "package.json"), "utf8")).version;
} catch {
  console.error(`${PKG} is not installed: run npm ci`);
  process.exit(1);
}
// Every mode, the generators included, runs against the version packages/ui-studio pins, or not at all.
const pin = JSON.parse(readFileSync(join(studio, "package.json"), "utf8")).dependencies?.[PKG] ?? "";
const pinned = pin.match(/#v(\d+\.\d+\.\d+)$/)?.[1];
if (!pinned || pinned !== pkgVersion) {
  console.error(pinned ? `${PKG}: installed ${pkgVersion}, but packages/ui-studio pins ${pinned}: run npm ci`
    : `${PKG}: packages/ui-studio must pin a release tag (github:...#vX.Y.Z), has "${pin}"`);
  process.exit(1);
}
const vars = {};
for (const m of readFileSync(varsFile, "utf8").matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) vars[m[1]] ??= m[2].trim();
const valueOf = (name, mode) => {
  const v = vars[name]; if (!v) return null;
  const alias = v.match(/^var\(\s*(--[\w-]+)\s*\)$/); if (alias) return valueOf(alias[1], mode);
  const hs = [...v.matchAll(/#[0-9a-fA-F]{6}/g)].map((m) => m[0].toUpperCase());
  return /light-dark\(/.test(v) ? hs[mode] : hs[0];
};
const named = new Set();
const base = (f, theme) => {
  const [, pre, name] = f.match(/^(?:(light|dark):)?(--[\w-]+)$/) ?? [];
  if (!name) throw new Error(`bad token ${f}`);
  named.add(name);
  const v = valueOf(name, pre ? (pre === "light" ? 0 : 1) : MODE[theme]);
  if (!v) throw new Error(`${PKG} ${pkgVersion} has no colour token ${name}`);
  return v;
};

const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const hex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();
const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (h) => { const [r, g, b] = rgb(h); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const mix = (a, b, p) => { const A = rgb(a), B = rgb(b); return hex(A.map((v, i) => v + (B[i] - v) * p / 100)); };
const clamp = (v) => Math.max(0, Math.min(255, v));

const resolve = (f, theme) => {
  if (typeof f === "string") {
    if (f.startsWith("#")) return f;
    return base(f, theme);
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
/* The studio's theme CSS: a plain design-system token becomes var() (resolved by the theme's color-scheme, since
   the package writes light-dark()); mixes, steps, other-mode values and the studio's own colours stay hexes. */
// One design-system token, in this theme's own mode (stage-dark is dark): var() reads exactly that value.
const plainRef = (f, th) => {
  const m = typeof f === "string" && f.match(/^(?:(light|dark):)?(--[\w-]+)$/);
  return m && (!m[1] || MODE[th] === (m[1] === "light" ? 0 : 1)) ? m[2] : null;
};
const appCss = () => {
  const out = ["/* Generated by `node scripts/design-check.mjs --app-css` from docs/design/tokens.json (B-240). Do not edit by hand.",
    "   Plain design-system tokens come from @coachsteff/designed-by-coachsteff/tokens/variables.css (imported first, in",
    "   src/index.css); Creamymusic's own colours (tracks, meters, stage-dark, mixes) are hexes. color-scheme picks the",
    "   light or dark side of the package's light-dark() values. B-248: a token that is one package token is var() to",
    "   it, so the package wins; the hexes are mixes, steps and other-mode values the package has no rule for. */"];
  for (const th of spec.themes) {
    out.push(`.theme-${th} {`, `  color-scheme: ${th === "light" ? "light" : "dark"};`);
    for (const [n, t] of Object.entries(spec.tokens)) {
      const f = t[th];
      const ref = plainRef(f, th);
      out.push(`  ${n}: ${ref ? `var(${ref})` : T[th][n]};`);
    }
    out.push("}");
  }
  return out.join("\n") + "\n";
};
if (process.argv.includes("--app-css")) { process.stdout.write(appCss()); process.exit(0); }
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

/* [1] the pinned package ------------------------------------------------ */
console.log(`[1] design-system tokens from ${PKG} (installed package, not a sibling checkout)`);
{
  ok(`packages/ui-studio pins ${pin}`);
  ok(`installed ${pkgVersion} (${varsFile.slice(root.length + 1)})`);
  ok(`every token the formulas name is in the package: ${[...named].sort().join(", ")}`);
}

/* [2] WCAG AA ------------------------------------------------------------- */
console.log("[2] WCAG AA contrast (text ≥ 4.5:1, UI and graphics ≥ 3:1)");
const grounds = ["--cm-bg", "--cm-bg-alt", "--cm-surface", "--cm-raised"];
const pairs = []; // [label, fg, bg, min, brand]
for (const th of spec.themes) {
  const t = T[th], P = (label, fg, bg, min, brand = false) => pairs.push([`${th}: ${label}`, fg, bg, min, brand]);
  for (const g of grounds) {
    P(`fg on ${g}`, t["--cm-fg"], t[g], 4.5);
    P(`fg-soft on ${g}`, t["--cm-fg-soft"], t[g], 4.5);
    P(`blue text (links, eyebrows) on ${g}`, t["--cm-link"], t[g], 4.5, true);
    P(`success on ${g}`, t["--cm-success"], t[g], 4.5);
    P(`error on ${g}`, t["--cm-error"], t[g], 4.5);
  }
  P("fg on accent-soft (sounding token, callout)", t["--cm-fg"], t["--cm-accent-soft"], 4.5);
  P("white on the blue fill (primary button)", t["--cm-on-accent"], t["--cm-accent"], 4.5, true);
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
const accepted = [];
for (const [label, fg, bg, min, brand] of pairs) {
  const r = ratio(fg, bg);
  if (brand) { accepted.push([label, r.toFixed(2)]); console.log(`  · accepted by Steff, 12 Dec 2026: ${label}: ${fg} on ${bg} = ${r.toFixed(2)}:1`); continue; }
  const line = `${label}: ${fg} on ${bg} = ${r.toFixed(2)}:1 (need ${min})`;
  r >= min ? ok(line) : fail(line);
}
console.log("  · stage-dark bg " + T.stage["--cm-bg"] + (lum(T.stage["--cm-bg"]) < lum("#393939") ? " is darker than #393939" : " is NOT darker than #393939"));
if (!(lum(T.stage["--cm-bg"]) < lum("#393939"))) fail("stage-dark must be darker than #393939");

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
  const missing = [...new Set(accepted.map(([, r]) => r))].filter((r) => !md.includes(r + ":1"));
  missing.length ? fail(`design.md lacks accepted brand ratios ${missing.join(", ")}`) : ok(`design.md quotes every accepted brand ratio`);
}
const nonColour = md.split("\n").filter((l) => /^\| `--cm-(font|text|leading|space|row|control|radius|pad|gap|touch|dense)/.test(l));
for (const l of nonColour) /`--(font|text|leading|space|radius|touch|tracking|weight)[\w-]*`/.test(l.split("|").slice(2).join("|")) ? ok(l.split("|")[1].trim()) : fail(`${l.split("|")[1].trim()}: no CS-Workx source`);

/* [5] the studio's CSS follows the package -------------------------------- */
console.log("[5] packages/ui-studio CSS: tokens.css is generated; no --cm-* literal where the package has a rule");
{
  const tokensCss = join(studio, "src/theme/tokens.css");
  rd(tokensCss.slice(root.length + 1)) === appCss() ? ok("src/theme/tokens.css matches --app-css") : fail("src/theme/tokens.css is out of date: node scripts/design-check.mjs --app-css > packages/ui-studio/src/theme/tokens.css");
  // B-248: no --cm-* literal where the package has a rule. Every --cm-* declared in the studio's CSS is var() to a
  // token, a calc() over tokens, or listed in tokens.json "studioOnly" with its reason.
  const cssFiles = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? cssFiles(join(d, e.name)) : e.name.endsWith(".css") ? [join(d, e.name)] : []);
  let literals = 0;
  for (const f of cssFiles(join(studio, "src"))) {
    if (f.endsWith(join("theme", "tokens.css"))) continue;
    for (const m of readFileSync(f, "utf8").matchAll(/(--cm-[\w-]+)\s*:\s*([^;]+);/g)) {
      const [, name, value] = m;
      if (/var\(/.test(value)) continue;
      literals++;
      if (!spec.studioOnly[name]) fail(`${f.slice(studio.length + 1)}: ${name}: ${value.trim()} is a literal with no studioOnly reason; use the package token`);
    }
  }
  ok(`${literals} --cm-* literals in the studio's CSS, each a studioOnly token with its reason`);
  // In tokens.css, a hex only where the formula is not one same-mode package token.
  for (const th of spec.themes) for (const [n, t] of Object.entries(spec.tokens))
    if (plainRef(t[th], th) && !rd(tokensCss.slice(root.length + 1)).includes(`  ${n}: var(${plainRef(t[th], th)});`)) fail(`tokens.css: ${th} ${n} should be var(${plainRef(t[th], th)})`);

}

console.log(`\n${passes} passed, ${fails} failed`);
console.log(fails === 0 ? "RESULT: PASS" : `RESULT: FAIL (${fails})`);
process.exit(fails === 0 ? 0 : 1);
