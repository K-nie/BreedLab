// BreedLab trial engine: turns the site (climate, soil), the field and the student's layout into
// plot data. Pure JavaScript with no graphics, so it can be tested on its own (node test/engine.test.mjs).
// The model is deliberately simple and transparent; every factor is listed in siteYield().factors.
// Copyright (c) 2026 Benjamin Narh-Madey. All rights reserved.

export const ENTRIES = ["V1", "V2", "V3", "V4", "V5", "V6", "CHK"];
// Variety profiles: yield potential relative to the check, drought tolerance (0-1), days to anthesis offset, height (cm).
export const VARIETIES = {
  V1: { gain: 0.12, dt: 0.2, dta: 3, ht: 215 }, V2: { gain: 0.03, dt: 0.85, dta: -4, ht: 190 }, V3: { gain: 0.08, dt: 0.5, dta: 0, ht: 205 },
  V4: { gain: -0.02, dt: 0.9, dta: -6, ht: 180 }, V5: { gain: 0.10, dt: 0.1, dta: 4, ht: 225 }, V6: { gain: 0.05, dt: 0.6, dta: 1, ht: 200 },
  CHK: { gain: 0, dt: 0.4, dta: 0, ht: 195 } };

export function rng(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function normal(r) { let u = 0, v = 0; while (u === 0) u = r(); while (v === 0) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Attainable on-station yield (t/ha at 15% moisture) for an improved maize check at the recommended fertiliser rate.
export function siteYield(climate, soil) {
  const R = climate.rain;
  let water = clamp(R / 550, 0.25, 1); if (R > 1100) water *= 1 - 0.15 * Math.min(1, (R - 1100) / 600);
  const dry = 1 - clamp((climate.dryspell - 10) * 0.012, 0, 0.25);
  const heat = 1 - 0.06 * Math.max(0, climate.tmax - 33) - 0.004 * Math.max(0, climate.hotDays - 5);
  const tmean = (climate.tmax + climate.tmin) / 2, cold = 1 - 0.05 * Math.max(0, 18 - tmean);
  const light = clamp(climate.rad / 20, 0.7, 1.05);
  const nut = 0.75 + 0.25 * clamp((soil.soc - 0.4) / 1.2, 0, 1);
  const ph = 1 - 0.12 * Math.max(0, 5.3 - soil.ph) - 0.06 * Math.max(0, soil.ph - 7.8);
  const factors = { water, dry, heat, cold, light, nut, ph };
  const mean = clamp(7.5 * water * dry * heat * cold * light * nut * ph, 0.6, 8.5);
  return { mean: +mean.toFixed(2), stress: clamp(1 - water * dry, 0, 1), tmean, factors };
}

// Within-field pattern: the slope (wetter and deeper soil at the bottom) and a wet patch near the stream.
// In a dry season the bottom of the slope yields more; in a very wet season waterlogging there costs yield.
export function fieldEffect(x, z, climate, fieldDepth) {
  const wetSeason = climate.rain > 1000 ? -1 : 1;
  const slope = 0.9 * (z / fieldDepth), patch = Math.hypot(x - 12, (z - 13.5) * 1.6) < 6 ? 0.25 : 0;
  return wetSeason * (slope + patch) + 0.08 * Math.sin(0.25 * x + 3);
}

// plots: [{ plot, rep, row, col, x, z, entry }] (x, z = plot centre in metres)
export function harvest(plots, site, opts) {
  opts = opts || {}; const r = rng(opts.seed || 1), sy = siteYield(site.climate, site.soil), depth = opts.fieldDepth || 36;
  const gdd = 1000, dta0 = Math.round(gdd / Math.max(8, sy.tmean - 10));
  return plots.map(p => {
    const v = VARIETIES[p.entry], gxe = 1 - sy.stress * (0.5 - v.dt) * 0.6;
    const fe = fieldEffect(p.x, p.z, site.climate, depth) * 0.14 * sy.mean;
    const y = sy.mean * (1 + v.gain) * gxe + fe + normal(r) * 0.085 * sy.mean;
    const stressAsi = sy.stress * (1 - v.dt) * 6;
    return { env: opts.env || "BreedLab", plot: p.plot, rep: p.rep, row: p.row, col: p.col, genotype: p.entry,
      yield: +Math.max(0.2, y).toFixed(2), plant_height: Math.round(v.ht * (0.75 + 0.25 * Math.min(1, y / sy.mean)) + normal(r) * 8),
      days_anthesis: Math.round(dta0 + v.dta + normal(r) * 1.2), asi: +Math.max(0, stressAsi + 1 + normal(r) * 0.8).toFixed(1) };
  });
}

export function toCsv(rows) {
  const cols = Object.keys(rows[0]);
  return cols.join(",") + "\n" + rows.map(r => cols.map(c => typeof r[c] === "string" ? '"' + r[c].replace(/"/g, '""') + '"' : r[c]).join(",")).join("\n") + "\n";
}

// One-way summary for the notebook (the full analysis is done in GenTriSE).
export function quickSummary(rows) {
  const by = {}; rows.forEach(r => { (by[r.genotype] = by[r.genotype] || []).push(r.yield); });
  const means = Object.keys(by).map(g => ({ g, m: by[g].reduce((a, b) => a + b, 0) / by[g].length })).sort((a, b) => b.m - a.m);
  const all = rows.map(r => r.yield), gm = all.reduce((a, b) => a + b, 0) / all.length;
  return { means, grand: gm };
}
