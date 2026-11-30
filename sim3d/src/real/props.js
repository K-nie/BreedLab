/* Furniture and stock for the farmhouse rooms: every standing object is solid, and loose items can be
 * picked up, carried and put down anywhere there is room. Also builds the equipment a maize breeding
 * station keeps in its store that has no ready-made model (bags, sprayers, scales, planters...).
 * Copyright (c) 2026 Benjamin Narh-Madey. All rights reserved. */
import * as THREE from "three";
import { place, canvasTex, dimEnv } from "./assets.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export function makeProps({ g, solids, interact, IN, F, roomAt }) {
  const movables = {}, pending = {};
  const box3 = new THREE.Box3();
  function footprint(obj, pad = 0.03) { obj.updateMatrixWorld(true); box3.setFromObject(obj);
    return { x0: box3.min.x - pad, x1: box3.max.x + pad, z0: box3.min.z - pad, z1: box3.max.z + pad, y0: box3.min.y, top: box3.max.y }; }
  // a standing object blocks walking; small things on shelves and tables do not
  function addSolid(obj, o = {}) { const s = footprint(obj); if (o.solid === false || s.y0 > F + 0.35 || s.top - s.y0 < 0.12) return null;
    s.obj = obj; s.surface = !!o.surface; solids.push(s); return s; }
  function register(obj, o) { obj.userData.label = o.label; const s = addSolid(obj, o);
    if (o.move) movable(o.move, o.label, obj, s, o); return obj; }
  /* a Poly Haven model, solid, optionally movable */
  async function prop(id, o) { const m = await place(g, id, { ...o, interior: o.interior ?? IN }); return register(m, o); }
  /* a procedural object built by fn(group) */
  function make(fn, o) { const grp = new THREE.Group(); fn(grp); grp.traverse(k => { if (k.isMesh) { k.castShadow = true; k.receiveShadow = true; } });
    dimEnv(grp, o.interior ?? IN); grp.rotation.y = o.rotY || 0; g.add(grp);
    const b = footprint(grp, 0); grp.position.set(o.pos[0], o.pos[1] - b.y0, o.pos[2]); return register(grp, o); }

  function movable(id, label, obj, solid, o) { const b = footprint(obj, 0);
    const it = movables[id] = { id, label, obj, solid, push: !!o.push, grips: o.grips ? o.grips.map(p => new THREE.Vector3(...p)) : null, tilt: o.tilt || 0, tiltLift: o.tiltLift || 0, lift: o.lift ?? Math.max(0.5, 1.12 - (b.top - b.y0) / 2), bottom: obj.position.y - b.y0,
      half: Math.max(b.x1 - b.x0, b.z1 - b.z0) / 2, home: [obj.position.x, obj.position.y, obj.position.z, obj.rotation.y], carried: false };
    interact.push({ id: "move:" + id, get at() { return new THREE.Vector3(obj.position.x, Math.min(obj.position.y + 0.3, F + 1.6), obj.position.z); },
      r: 1.2 + Math.min(0.5, it.half), get inside() { return roomAt(obj.position.x, obj.position.z) || undefined; },
      label: () => (it.push ? "Take hold of the " : "Pick up the ") + label, hidden: () => it.carried, low: true });
    if (pending[id]) { setAt(it, pending[id]); delete pending[id]; }
    return it; }
  function setAt(it, [x, y, z, ry]) { it.obj.position.set(x, y, z); it.obj.rotation.y = ry; if (it.solid) { const i = solids.indexOf(it.solid); if (i >= 0) solids.splice(i, 1); }
    it.solid = addSolid(it.obj, {}); }
  function lift(id) { const it = movables[id]; if (!it) return null; it.carried = true; if (it.solid) { const i = solids.indexOf(it.solid); if (i >= 0) solids.splice(i, 1); it.solid = null; } return it; }
  /* try to put the carried item down where it is; returns null on success or the reason it cannot go there */
  function drop(it, floorY, keepClear) {
    const fp = footprint(it.obj, 0), cx = (fp.x0 + fp.x1) / 2, cz = (fp.z0 + fp.z1) / 2;
    const hits = solids.filter(s => fp.x0 < s.x1 && fp.x1 > s.x0 && fp.z0 < s.z1 && fp.z1 > s.z0);
    for (const k of keepClear) if (fp.x0 < k.x1 && fp.x1 > k.x0 && fp.z0 < k.z1 && fp.z1 > k.z0) return "Keep the doorway clear so the door can swing and people can pass.";
    const surf = hits.length === 1 && hits[0].surface && cx > hits[0].x0 && cx < hits[0].x1 && cz > hits[0].z0 && cz < hits[0].z1 ? hits[0] : null;
    if (hits.length && !surf) return "There is no room there. Turn to face a clear patch of floor or a table, then put it down.";
    return { y: (surf ? surf.top : floorY) + it.bottom, surf }; }
  // finish putting an item down once the researcher has lowered it into place
  function settle(it, res) { it.obj.rotation.z = 0; it.obj.position.y = res.y; it.carried = false; it.solid = res.surf ? null : addSolid(it.obj, {}); }
  const dump = () => Object.fromEntries(Object.values(movables).filter(it => Math.hypot(it.obj.position.x - it.home[0], it.obj.position.z - it.home[2], it.obj.position.y - it.home[1]) > 0.02)
    .map(it => [it.id, [it.obj.position.x, it.obj.position.y, it.obj.position.z, it.obj.rotation.y].map(v => +v.toFixed(3))]));
  const load = o => Object.entries(o || {}).forEach(([id, v]) => { if (movables[id]) setAt(movables[id], v); else pending[id] = v; });

  // ---------------------------------------------------------------- materials and printed labels
  const M = (color, rough = 0.7, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const txCache = {};
  const printed = (key, w, h, draw) => txCache[key] || (txCache[key] = new THREE.MeshStandardMaterial({ map: canvasTex(w, h, draw), roughness: 0.85 }));
  const lines = (bg, fg, rows, opt = {}) => (c, W, H) => { c.fillStyle = bg; c.fillRect(0, 0, W, H); if (opt.band) { c.fillStyle = opt.band; c.fillRect(0, 0, W, H * 0.28); }
    c.textAlign = "center"; rows.forEach(([t, size, col], i) => { c.fillStyle = col || fg; c.font = `bold ${size}px Arial`; c.fillText(t, W / 2, (opt.y0 || H * 0.22) + i * (opt.dy || H * 0.2)); }); };
  const boxWith = (w, h, d, side, front) => { const geo = new THREE.BoxGeometry(w, h, d); return new THREE.Mesh(geo, [side, side, side, side, front, side]); };

  // sack with a printed face (fertiliser, seed, maize grain)
  const sackGeoC = {}; const sackGeo = (w, h, d) => sackGeoC[w + "," + h + "," + d] || (sackGeoC[w + "," + h + "," + d] = new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.3));
  function sack(grp, x, y, z, ry, label, w = 0.62, h = 0.16, d = 0.42) { const m = new THREE.Mesh(sackGeo(w, h, d), [label.side, label.side, label.face, label.side, label.side, label.side]);
    m.position.set(x, y + h / 2, z); m.rotation.y = ry; grp.add(m); return m; }
  const sackLabel = (key, bg, rows, band) => ({ side: M(bg, 0.95), face: printed(key, 256, 180, lines(bg, "#222", rows, { band, y0: 40, dy: 44 })) });
  const NPK = sackLabel("npk", "#f2f2ee", [["NPK 15-15-15", 30, "#fff"], ["COMPOUND", 26], ["FERTILISER 50 kg", 24]], "#1f7a3a");
  const UREA = sackLabel("urea", "#f4f6f8", [["UREA 46% N", 30, "#fff"], ["TOP DRESSING", 24], ["50 kg", 26]], "#2a5aa8");
  const SOA = sackLabel("soa", "#f3efe2", [["SULPHATE OF", 26, "#fff"], ["AMMONIA 21% N", 26], ["50 kg", 26]], "#a0522d");
  const SEED = sackLabel("seed", "#e9dcc0", [["MAIZE SEED", 30, "#fff"], ["TRIAL ENTRIES", 22], ["Treated. Do not eat.", 20, "#a02020"]], "#6b4a1f");

  // ---------------------------------------------------------------- equipment builders
  const B = {
    pallet(grp) { const w = M(0xa0774c, 0.9); for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.022, 0.12), w); s.position.set(0, 0.13, -0.4 + i * 0.2); grp.add(s); }
      for (const z of [-0.4, 0, 0.4]) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.1, 0.1), w); b.position.set(0, 0.07, z); grp.add(b); } },
    fertStack(grp) { B.pallet(grp); const L = [NPK, NPK, UREA, UREA, SOA, NPK]; let k = 0;
      for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 2; i++) sack(grp, (i - 0.5) * 0.6, 0.14 + layer * 0.16, (layer % 2 ? 0.05 : -0.05), (layer % 2 ? 0.04 : -0.03), L[k++ % L.length], 0.58, 0.16, 0.78); },
    seedBags(grp) { for (let i = 0; i < 3; i++) sack(grp, 0, i * 0.15, 0, (i - 1) * 0.08, SEED, 0.55, 0.15, 0.36); },
    sprayer(grp, col = 0xe8a317) { const tank = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.5, 0.2, 3, 0.07), M(col, 0.5)); tank.position.y = 0.3; grp.add(tank);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 16), M(0x222222, 0.6)); lid.position.set(0, 0.57, 0); grp.add(lid);
      const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.12), printed("spr", 128, 80, lines("#fff", "#222", [["16 L", 26], ["KNAPSACK", 15], ["SPRAYER", 15]], { y0: 28, dy: 22 }))); lab.position.set(0, 0.32, 0.101); grp.add(lab);
      const strap = M(0x1b1b1b, 0.8); for (const x of [-0.1, 0.1]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.012), strap); s.position.set(x, 0.32, -0.11); grp.add(s); }
      const lance = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.7, 6), M(0x9aa0a4, 0.4, 0.8)); lance.position.set(0.2, 0.38, 0.04); lance.rotation.z = 0.12; grp.add(lance);
      const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.45, 6), M(0x333333, 0.5)); lever.position.set(-0.2, 0.3, 0); grp.add(lever); },
    wheelbarrow(grp) { const green = M(0x2f6b3a, 0.55, 0.4); green.side = THREE.DoubleSide;
      const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.29, 0.26, 4, 1, true), green); tray.rotation.y = Math.PI / 4; tray.scale.set(1.25, 1, 0.85); tray.position.set(0.05, 0.6, 0); grp.add(tray);
      const bottom = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.35), green); bottom.position.set(0.05, 0.475, 0); grp.add(bottom);
      const rimM = M(0x24552d, 0.5, 0.5), tx = 0.5 * Math.SQRT1_2 * 1.25 * 1.414, tz = 0.5 * Math.SQRT1_2 * 0.85 * 1.414;
      for (const [x, z, len, rx] of [[0, tz, 2 * tx, 0], [0, -tz, 2 * tx, 0], [tx, 0, 2 * tz, 1], [-tx, 0, 2 * tz, 1]]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, len, 8), rimM);
        r.rotation.z = Math.PI / 2; if (rx) r.rotation.y = Math.PI / 2; r.position.set(0.05 + x, 0.73, z); grp.add(r); }
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.05, 10, 24), M(0x1a1a1a, 0.9)); wheel.position.set(0.62, 0.2, 0); grp.add(wheel);
      const steel = M(0x3a3a3a, 0.5, 0.7);
      for (const z of [-0.2, 0.2]) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.45, 8), steel); h.rotation.z = Math.PI / 2 - 0.25; h.position.set(0.05, 0.38, z); grp.add(h);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.47, 8), steel); leg.position.set(-0.35, 0.235, z); grp.add(leg);
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.16, 8), M(0x111111, 0.9)); grip.rotation.z = Math.PI / 2 - 0.25; grip.position.set(-0.72, 0.575, z); grp.add(grip); }
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 6), steel); axle.rotation.x = Math.PI / 2; axle.position.set(0.62, 0.2, 0); grp.add(axle); },
    hoe(grp) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 1.3, 8), M(0x9b7a4c, 0.85)); h.position.y = 0.65; grp.add(h);
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.15, 0.012), M(0x5d5d5d, 0.5, 0.8)); bl.position.set(0, 0.08, 0.05); bl.rotation.x = 0.5; grp.add(bl); },
    rake(grp) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.4, 8), M(0x9b7a4c, 0.85)); h.position.y = 0.72; grp.add(h);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.025, 0.025), M(0x4a4a4a, 0.5, 0.8)); bar.position.y = 0.04; grp.add(bar);
      for (let i = 0; i < 12; i++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.07, 4), bar.material); t.position.set(-0.19 + i * 0.0345, 0.0, 0.0); grp.add(t); } },
    jabPlanter(grp) { const w = M(0x8a6a40, 0.85), s = M(0x6d6d6d, 0.5, 0.8);
      for (const x of [-0.05, 0.05]) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.95, 8), w); h.position.set(x, 0.55, 0); h.rotation.z = x * 1.2; grp.add(h); }
      const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 4), s); jaw.rotation.x = Math.PI; jaw.position.y = 0.07; grp.add(jaw);
      const hop = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.08), M(0x2b6cb0, 0.5)); hop.position.set(0, 0.62, 0.05); grp.add(hop); },
    ropeCoil(grp) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 8, 28), M(0xe9e0c0, 0.95)); r.rotation.x = Math.PI / 2; r.position.y = 0.035; grp.add(r);
      for (let i = 0; i < 6; i++) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 5), M(0xc0392b, 0.7)); const a = i / 6 * Math.PI * 2; k.position.set(Math.cos(a) * 0.16, 0.05, Math.sin(a) * 0.16); grp.add(k); } },
    tapeReel(grp) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 20), M(0xf2c21b, 0.5)); c.rotation.x = Math.PI / 2; c.position.y = 0.12; grp.add(c);
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.03), M(0x222222, 0.6)); h.position.set(0, 0.02, 0); grp.add(h); },
    bucket(grp, col = 0x2a6fb0) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.3, 20, 1, true), M(col, 0.5)); b.material.side = THREE.DoubleSide; b.position.y = 0.15; grp.add(b);
      const base = new THREE.Mesh(new THREE.CircleGeometry(0.12, 20), b.material); base.rotation.x = -Math.PI / 2; base.position.y = 0.005; grp.add(base); },
    carton(grp, key, rows, w = 0.34, h = 0.22, d = 0.26, bg = "#c9a46b") { const side = M(0xc9a46b, 0.9); const f = printed(key, 256, 160, lines(bg, "#222", rows, { y0: 46, dy: 40 }));
      const b = boxWith(w, h, d, side, f); b.position.y = h / 2; grp.add(b); },
    bagBundle(grp, key, title, col) { const paper = M(col, 0.95); for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.012, 0.36), paper); s.position.y = 0.006 + i * 0.012; s.rotation.y = (i % 3 - 1) * 0.03; grp.add(s); }
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.265, 0.075, 0.08), printed(key, 256, 80, lines("#fdfbf4", "#222", [[title, 30]], { y0: 52 }))); band.position.y = 0.037; grp.add(band); },
    scale(grp) { const base = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.3), M(0xe6e6e2, 0.4)); base.position.y = 0.03; grp.add(base);
      const pan = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.012, 0.26), M(0xbfc3c7, 0.3, 0.9)); pan.position.y = 0.066; grp.add(pan);
      const dsp = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.035), printed("scaled", 128, 40, (c, W, H) => { c.fillStyle = "#9fd8a0"; c.fillRect(0, 0, W, H); c.fillStyle = "#123"; c.font = "bold 30px monospace"; c.fillText("0.000 kg", 6, 31); }));
      dsp.position.set(0, 0.032, 0.151); grp.add(dsp); },
    platformScale(grp) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 0.5), M(0x4d5459, 0.5, 0.6)); p.position.y = 0.035; grp.add(p);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.85, 8), M(0x777777, 0.4, 0.8)); col.position.set(0, 0.49, -0.22); grp.add(col);
      const head = boxWith(0.24, 0.14, 0.06, M(0xdedede, 0.5), printed("plat", 128, 80, lines("#dedede", "#222", [["150 kg", 22], ["0.00", 30, "#0a4"]], { y0: 28, dy: 36 }))); head.position.set(0, 0.95, -0.22); grp.add(head); },
    seedCounter(grp) { const b = boxWith(0.32, 0.16, 0.26, M(0xf0f0ec, 0.45), printed("ctr", 160, 100, (c, W, H) => { c.fillStyle = "#f0f0ec"; c.fillRect(0, 0, W, H); c.fillStyle = "#111"; c.fillRect(20, 18, 120, 40); c.fillStyle = "#ff5a3c"; c.font = "bold 34px monospace"; c.fillText("0000", 34, 50); c.fillStyle = "#333"; c.font = "bold 14px Arial"; c.fillText("SEED COUNTER", 28, 86); }));
      b.position.y = 0.08; grp.add(b); const hop = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.025, 0.12, 16, 1, true), M(0xbad4ea, 0.2)); hop.material.side = THREE.DoubleSide; hop.position.set(0, 0.22, -0.04); grp.add(hop); },
    moistureMeter(grp) { const b = boxWith(0.09, 0.04, 0.2, M(0xe2b21c, 0.5), M(0xe2b21c, 0.5)); b.position.y = 0.02; grp.add(b);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.04), printed("mm", 96, 64, (c, W, H) => { c.fillStyle = "#aad6a6"; c.fillRect(0, 0, W, H); c.fillStyle = "#123"; c.font = "bold 26px monospace"; c.fillText("12.4%", 6, 42); }));
      scr.rotation.x = -Math.PI / 2; scr.position.set(0, 0.041, -0.04); grp.add(scr);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.07, 16), M(0x666b70, 0.4, 0.8)); cup.position.set(0, 0.035, 0.15); grp.add(cup); },
    tagRolls(grp) { for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.07, 16), M([0xf6f6f2, 0xf3d34a, 0xf0a0a0][i], 0.7)); r.rotation.x = Math.PI / 2; r.position.set(-0.11 + i * 0.11, 0.05, 0); grp.add(r); } },
    tarp(grp) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, 0.45), M(0x2a5fae, 0.8)); t.position.y = 0.06; grp.add(t); },
    meshBags(grp) { for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.015, 0.5), M(0xd8622a, 0.95)); s.position.y = 0.008 + i * 0.016; grp.add(s); } },
    goggles(grp) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.05, 0.06), new THREE.MeshStandardMaterial({ color: 0xcfe8f0, roughness: 0.1, transparent: true, opacity: 0.7 })); l.position.y = 0.03; grp.add(l);
      const s = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.006, 4, 16, Math.PI), M(0x222222)); s.rotation.x = -Math.PI / 2; s.position.set(0, 0.03, -0.03); grp.add(s); },
    earMuffs(grp) { const c = M(0xe3c21a, 0.5); for (const x of [-0.07, 0.07]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 14), c); e.rotation.z = Math.PI / 2; e.position.set(x, 0.05, 0); grp.add(e); }
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.008, 4, 16, Math.PI), M(0x222222)); band.position.y = 0.05; grp.add(band); },
    rainCoat(grp) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 0.06), M(0xd8c21a, 0.6)); c.position.y = 0.45; grp.add(c); },
    rack(grp) { const w = M(0x7a5a3a, 0.85); const r = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.04), w); r.position.set(0, 1.35, 0); grp.add(r);
      for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.12, 6), M(0x333333, 0.5, 0.8)); p.rotation.x = Math.PI / 2; p.position.set(-0.5 + i * 0.2, 1.33, 0.06); grp.add(p); } },
  };

  return { prop, make, B, movables, lift, drop, settle, dump, load, footprint, addSolid };
}
