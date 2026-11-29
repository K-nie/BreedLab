// node test/engine.test.mjs
import assert from "node:assert/strict";
import { siteYield, harvest, toCsv, quickSummary, ENTRIES } from "../src/engine.js";
import { parseSoil, summariseClimate, seasonDates, fallbackSite, loadSite, STATIONS } from "../src/site.js";

const wet = { rain: 780, tmax: 31.5, tmin: 22, rad: 18.5, dryspell: 9, hotDays: 3 }, soil = { soc: 0.7, ph: 6.0, clay: 14 };
const dry = { ...wet, rain: 300, dryspell: 24, tmax: 35.5, hotDays: 40 };
const a = siteYield(wet, soil), b = siteYield(dry, soil);
assert.ok(a.mean > 4 && a.mean < 7, "good season gives 4-7 t/ha: " + a.mean);
assert.ok(b.mean < a.mean * 0.5, "drought season much lower: " + b.mean);
assert.ok(siteYield(wet, { soc: 0.7, ph: 4.5, clay: 14 }).mean < a.mean, "acid soil lowers yield");

const plots = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) plots.push({ plot: r * 7 + c + 1, rep: r + 1, row: r + 1, col: c + 1, x: -13 + c * 4.25, z: -10 + r * 6, entry: ENTRIES[(c + r) % 7] });
const site = { climate: wet, soil }, h1 = harvest(plots, site, { seed: 5, env: "Nyankpala" }), h2 = harvest(plots, site, { seed: 5, env: "Nyankpala" });
assert.deepEqual(h1, h2, "same seed, same data");
assert.equal(h1.length, 28); assert.deepEqual(Object.keys(h1[0]), ["env", "plot", "rep", "row", "col", "genotype", "yield", "plant_height", "days_anthesis", "asi"]);
const q = quickSummary(h1); assert.equal(q.means.length, 7);
// drought-tolerant V4 should gain rank under drought relative to drought-sensitive V5
const rank = (rows, g) => quickSummary(rows).means.findIndex(m => m.g === g);
const hd = harvest(plots, { climate: dry, soil }, { seed: 5 });
assert.ok(rank(hd, "V4") < rank(hd, "V5"), "V4 beats V5 under drought");
assert.ok(toCsv(h1).startsWith("env,plot,rep"), "csv header");

// SoilGrids parsing with unit factors
const js = { properties: { layers: [
  { name: "soc", unit_measure: { d_factor: 10 }, depths: [{ label: "0-5cm", values: { mean: 120 } }, { label: "5-15cm", values: { mean: 80 } }, { label: "15-30cm", values: { mean: 50 } }] },
  { name: "phh2o", unit_measure: { d_factor: 10 }, depths: [{ label: "0-5cm", values: { mean: 60 } }, { label: "5-15cm", values: { mean: 60 } }, { label: "15-30cm", values: { mean: 60 } }] },
  { name: "clay", unit_measure: { d_factor: 10 }, depths: [{ label: "0-5cm", values: { mean: 150 } }, { label: "5-15cm", values: { mean: 150 } }, { label: "15-30cm", values: { mean: 150 } }] } ] } };
const s = parseSoil(js); assert.equal(s.ph, 6); assert.equal(s.clay, 15); assert.equal(s.soc, +((120 * 5 + 80 * 10 + 50 * 15) / 30 / 10 / 10).toFixed(2));
const c = summariseClimate([{ rain: 0, tmax: 36, tmin: 22, rad: 20 }, { rain: 10, tmax: 30, tmin: 20, rad: 18 }]);
assert.equal(c.rain, 10); assert.equal(c.hotDays, 1);
assert.deepEqual(seasonDates(STATIONS[0], new Date("2026-11-29")), { start: "2025-06-20", end: "2025-10-15", year: 2025 });
// offline: fetch fails -> approximate values, clearly flagged
const off = await loadSite(STATIONS[0], { fetch: () => Promise.reject(new Error("offline")) });
assert.ok(off.approxClimate && off.approxSoil && /approximate/.test(off.sources.climate));
assert.equal(fallbackSite(9.4).climate.rain, 780);
console.log("engine tests passed", a.mean, b.mean, q.means.map(m => m.g + " " + m.m.toFixed(2)).join(", "));
