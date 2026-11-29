// BreedLab site data: research stations, season dates, live soil and climate, offline fallback.
// Climate: NASA POWER daily point API (https://power.larc.nasa.gov), the same source GenTriSE uses.
// Soil: ISRIC SoilGrids 2.0 REST point query (https://soilgrids.org), 0-30 cm weighted mean.
// When the network is not available the simulation uses rough zone values and says so.
// Copyright (c) 2026 Benjamin Narh-Madey. All rights reserved.

// Stations: coordinates and main-season dates as in GenTriSE's example site files.
export const STATIONS = [
  { id: "nyankpala", name: "Nyankpala (CSIR-SARI), Ghana", lat: 9.40, lon: -1.00, start: "06-20", end: "10-15", zone: "Guinea savanna, single rainy season" },
  { id: "damongo", name: "Damongo, Savannah Region, Ghana", lat: 9.08, lon: -1.82, start: "06-25", end: "10-20", zone: "Guinea savanna" },
  { id: "wa", name: "Wa, Upper West, Ghana", lat: 10.06, lon: -2.50, start: "06-15", end: "10-05", zone: "Sudan-Guinea savanna, shorter rains" },
  { id: "ejura", name: "Ejura, Ashanti, Ghana", lat: 7.38, lon: -1.36, start: "04-20", end: "08-10", zone: "Forest-savanna transition, major season" },
  { id: "fumesua", name: "Fumesua (CSIR-CRI), Kumasi, Ghana", lat: 6.71, lon: -1.52, start: "04-10", end: "07-31", zone: "Forest zone, major season" },
  { id: "pokuase", name: "Pokuase, Greater Accra, Ghana", lat: 5.70, lon: -0.29, start: "04-15", end: "07-31", zone: "Coastal savanna, major season" },
  { id: "ikenne", name: "IITA Ikenne, Nigeria", lat: 6.87, lon: 3.72, start: "06-05", end: "09-30", zone: "Derived savanna, rainy season" },
  { id: "samaru", name: "Samaru (IAR), Zaria, Nigeria", lat: 11.18, lon: 7.63, start: "06-10", end: "10-10", zone: "Northern Guinea savanna" },
  { id: "kamboinse", name: "Kamboinsé (INERA), Burkina Faso", lat: 12.47, lon: -1.55, start: "06-20", end: "10-10", zone: "Sudan savanna" },
];

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const dayMonth = md => +md.slice(3) + " " + MONTHS[+md.slice(0, 2) - 1];
export function seasonFor(lat, lon) {
  if (lat >= 8) return { start: "06-15", end: "10-10", zone: "Savanna, single rainy season" };
  if (lat >= 4) return { start: "04-15", end: "07-31", zone: "Forest or coastal zone, major season" };
  if (lat >= -4) return { start: "03-20", end: "07-15", zone: "Equatorial, first rains" };
  if (lat > -35) return { start: "11-15", end: "03-31", zone: "Southern hemisphere summer season" };
  return { start: "11-01", end: "03-15", zone: "Southern temperate summer" };
}

// The season used is the last one that is complete in the NASA POWER record.
export function seasonDates(site, today) {
  today = today || new Date();
  let y = today.getUTCFullYear() - 1;
  const crosses = site.end < site.start;
  const start = (crosses ? y - 1 : y) + "-" + site.start, end = y + "-" + site.end;
  return { start, end, year: y };
}

const ymd = s => s.replace(/-/g, "");
function withTimeout(p, ms) { return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]); }

export async function fetchClimate(lat, lon, start, end, fetchFn) {
  fetchFn = fetchFn || fetch;
  const url = "https://power.larc.nasa.gov/api/temporal/daily/point?parameters=PRECTOTCORR,T2M_MAX,T2M_MIN,ALLSKY_SFC_SW_DWN&community=AG" +
    "&longitude=" + lon.toFixed(3) + "&latitude=" + lat.toFixed(3) + "&start=" + ymd(start) + "&end=" + ymd(end) + "&format=JSON";
  const r = await withTimeout(fetchFn(url), 20000); if (!r.ok) throw new Error("POWER " + r.status);
  const js = await r.json(), p = js.properties.parameter, days = Object.keys(p.PRECTOTCORR).sort();
  const v = (k, d) => { const x = p[k][d]; return x === undefined || x <= -990 ? null : x; };
  return summariseClimate(days.map(d => ({ date: d, rain: v("PRECTOTCORR", d), tmax: v("T2M_MAX", d), tmin: v("T2M_MIN", d), rad: v("ALLSKY_SFC_SW_DWN", d) })));
}

export function summariseClimate(daily) {
  const ok = k => daily.map(d => d[k]).filter(x => x !== null && x !== undefined);
  const mean = a => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
  const rain = ok("rain");
  let run = 0, longest = 0; daily.slice(20).forEach(d => { if (d.rain !== null && d.rain < 1) { run++; longest = Math.max(longest, run); } else run = 0; });
  return { days: daily.length, rain: Math.round(rain.reduce((s, x) => s + x, 0)), tmax: +mean(ok("tmax")).toFixed(1), tmin: +mean(ok("tmin")).toFixed(1),
    rad: +mean(ok("rad")).toFixed(1), dryspell: longest, hotDays: daily.filter(d => d.tmax !== null && d.tmax >= 35).length };
}

export async function fetchSoil(lat, lon, fetchFn) {
  fetchFn = fetchFn || fetch;
  const props = ["soc", "phh2o", "clay", "nitrogen"], depths = ["0-5cm", "5-15cm", "15-30cm"];
  const url = "https://rest.isric.org/soilgrids/v2.0/properties/query?lon=" + lon.toFixed(4) + "&lat=" + lat.toFixed(4) +
    props.map(p => "&property=" + p).join("") + depths.map(d => "&depth=" + d).join("") + "&value=mean";
  const r = await withTimeout(fetchFn(url), 20000); if (!r.ok) throw new Error("SoilGrids " + r.status);
  return parseSoil(await r.json());
}

// 0-30 cm thickness-weighted mean. Dividing by d_factor gives SoilGrids target units:
// soc g/kg (shown here as %), pH, clay %, nitrogen g/kg.
export function parseSoil(js) {
  const w = { "0-5cm": 5, "5-15cm": 10, "15-30cm": 15 }, out = {};
  (js.properties.layers || []).forEach(L => { let s = 0, n = 0;
    L.depths.forEach(d => { const v = d.values && d.values.mean; if (v !== null && v !== undefined && w[d.label]) { s += v * w[d.label]; n += w[d.label]; } });
    if (n) out[L.name] = s / n / (L.unit_measure && L.unit_measure.d_factor || 1); });
  if (out.soc === undefined || out.phh2o === undefined) throw new Error("SoilGrids: no data at this point (water, town or outside the map)");
  return { soc: +(out.soc / 10).toFixed(2), ph: +out.phh2o.toFixed(1), clay: out.clay !== undefined ? +out.clay.toFixed(0) : null, n: out.nitrogen !== undefined ? +out.nitrogen.toFixed(2) : null };
}

// Rough values by latitude band in West Africa, used only when live data cannot be fetched.
export function fallbackSite(lat) {
  const z = lat >= 14 ? [420, 35.5, 22.5, 0.4, 6.8, 10] : lat >= 11 ? [650, 33.0, 22.0, 0.5, 6.3, 12] : lat >= 8.5 ? [780, 31.5, 22.0, 0.7, 6.0, 14] :
    lat >= 6.5 ? [620, 31.0, 22.0, 1.1, 5.8, 18] : lat >= 4 ? [700, 30.0, 23.0, 1.3, 5.5, 22] : [600, 29.0, 18.0, 1.0, 6.0, 20];
  return { climate: { rain: z[0], tmax: z[1], tmin: z[2], rad: 18.5, dryspell: 9, hotDays: z[1] > 34 ? 25 : 3, days: 120 }, soil: { soc: z[3], ph: z[4], clay: z[5], n: null } };
}

export async function loadSite(site, opts) {
  opts = opts || {};
  const dates = seasonDates(site, opts.today), fb = fallbackSite(site.lat), res = { site, dates, climate: null, soil: null, sources: {} };
  const [c, s] = await Promise.allSettled([fetchClimate(site.lat, site.lon, dates.start, dates.end, opts.fetch), fetchSoil(site.lat, site.lon, opts.fetch)]);
  if (c.status === "fulfilled") { res.climate = c.value; res.sources.climate = "NASA POWER, " + dates.start + " to " + dates.end; }
  else { res.climate = fb.climate; res.sources.climate = "approximate values for the zone (NASA POWER could not be reached)"; res.approxClimate = true; }
  if (s.status === "fulfilled") { res.soil = s.value; res.sources.soil = "ISRIC SoilGrids 2.0, 0-30 cm"; }
  else { res.soil = fb.soil; res.sources.soil = "approximate values for the zone (SoilGrids could not be reached)"; res.approxSoil = true; }
  return res;
}
