/* The research-station farmhouse: tool store, office, cold room, veranda and drying floor.
 * Doors swing on hinges, wall switches light the rooms, the cold room has a working
 * thermostat and refrigeration unit. Copyright (c) 2026 Benjamin Narh-Madey. All rights reserved. */
import * as THREE from "three";
import { pbr, place, boxUV, canvasTex, dimEnv } from "./assets.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { makeProps } from "./props.js";

// building footprint (world): x -3.5..3.5 (front wall at +3.5 faces the field), z -6..6
export const FH = { x0: -3.5, x1: 3.5, z0: -6, z1: 6, h: 3.0, floor: 0.25 };
const T = 0.2;     // wall thickness
const IN = 0.14;   // indoor environment light factor

export function buildFarmhouse(scene, Q, audio) {
  const g = new THREE.Group(); g.name = "farmhouse"; scene.add(g);
  const solids = [];      // 2D boxes for walking collision {x0,x1,z0,z1, door?}
  const interact = [];    // things the farmer can use
  const tick = [];
  const F = FH.floor;
  const block = pbr("concrete_block_wall", 1, 1), plaster = pbr("painted_plaster_wall", 1, 1, { color: 0xf1ece2 });
  const outer = pbr("painted_plaster_wall", 1, 1, { color: 0xf0d9a8 });
  const floorM = pbr("concrete_floor_worn_001", 1, 1); const roofM = pbr("worn_corrugated_iron", 1, 1, { metal: true, color: 0xd8d8d8 });
  const panel = new THREE.MeshStandardMaterial({ color: 0xf0f2f1, roughness: 0.38, metalness: 0.05 });
  const woodM = pbr("plywood", 1, 1), rust = pbr("rusty_metal_02", 1, 1, { metal: true });
  [plaster, floorM, panel].forEach(m => { m.envMapIntensity = IN; });
  const inPlaster = plaster;

  const mesh = (geo, mat, x, y, z, o = {}) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = o.cast ?? true; m.receiveShadow = true; (o.parent || g).add(m); return m; };
  // plinth and floor slab
  mesh(boxUV(7.6, F, 12.6, 2), pbr("concrete_floor_worn_001", 1, 1), 0, F / 2, 0);
  mesh(boxUV(6.8, 0.02, 11.6, 2), floorM, 0, F + 0.01, 0);
  // veranda slab in front and drying floor to the south
  mesh(boxUV(2.6, 0.18, 12.6, 2), pbr("concrete_floor_worn_001", 1, 1), FH.x1 + 1.3, 0.09, 0);
  mesh(boxUV(7, 0.12, 6, 2), pbr("concrete_floor_worn_001", 1, 1, { color: 0xd6d0c4 }), FH.x1 + 4.2, 0.06, -9.5);
  // walls: segments with openings. A wall along z at x = const, or along x at z = const.
  function wallZ(x, z0, z1, openings, matOut, matIn, outPlus = true) {   // runs along z
    const cuts = [z0, ...openings.flatMap(o => [o.a, o.b]), z1];
    for (let i = 0; i < cuts.length; i += 2) { const a = cuts[i], b = cuts[i + 1]; if (b - a < 0.01) continue;
      part(x, (a + b) / 2, b - a, 0, FH.h, matOut, matIn); }
    openings.forEach(o => { if (o.bot > 0) part(x, (o.a + o.b) / 2, o.b - o.a, 0, o.bot, matOut, matIn);
      part(x, (o.a + o.b) / 2, o.b - o.a, o.top, FH.h, matOut, matIn); });
    function part(x, zc, len, y0, y1, mo, mi) { const geo = boxUV(T, y1 - y0, len, 1.2);
      const ii = mi || mo; const m = new THREE.Mesh(geo, [outPlus ? mo : ii, outPlus ? ii : mo, mo, mo, mo, mo]); m.position.set(x, F + (y0 + y1) / 2, zc); m.castShadow = m.receiveShadow = true; g.add(m); }
    solids.push(...segments(cuts, openings).map(([a, b]) => ({ x0: x - T / 2 - 0.05, x1: x + T / 2 + 0.05, z0: a, z1: b })));
  }
  function wallX(z, x0, x1, openings, matOut, matIn, outPlus = true) {   // runs along x
    const cuts = [x0, ...openings.flatMap(o => [o.a, o.b]), x1];
    const part = (xc, len, y0, y1) => { const geo = boxUV(len, y1 - y0, T, 1.2); const mi = matIn || matOut; const m = new THREE.Mesh(geo, [matOut, matOut, matOut, matOut, outPlus ? matOut : mi, outPlus ? mi : matOut]);
      m.position.set(xc, F + (y0 + y1) / 2, z); m.castShadow = m.receiveShadow = true; g.add(m); };
    for (let i = 0; i < cuts.length; i += 2) { const a = cuts[i], b = cuts[i + 1]; if (b - a > 0.01) part((a + b) / 2, b - a, 0, FH.h); }
    openings.forEach(o => { if (o.bot > 0) part((o.a + o.b) / 2, o.b - o.a, 0, o.bot); part((o.a + o.b) / 2, o.b - o.a, o.top, FH.h); });
    solids.push(...segments(cuts, openings).map(([a, b]) => ({ x0: a, x1: b, z0: z - T / 2 - 0.05, z1: z + T / 2 + 0.05 })));
  }
  function segments(cuts, ops) { const s = []; for (let i = 0; i < cuts.length; i += 2) s.push([cuts[i], cuts[i + 1]]);
    ops.filter(o => o.bot > 0).forEach(o => s.push([o.a, o.b])); return s; }
  // rooms along z: store [-6,-2], office [-2,2], cold room [2,6]; doors in the front wall (x = 3.5)
  const D = { store: { a: -4.6, b: -3.5 }, office: { a: -0.55, b: 0.45 }, cold: { a: 3.4, b: 4.5 } };
  const Wn = { store: { a: -2.9, b: -2.3 }, office: { a: 0.9, b: 1.7 } };
  wallZ(FH.x1, FH.z0, FH.z1, [
    { ...D.store, bot: 0, top: 2.15 }, { a: -3.1, b: -2.3, bot: 1.0, top: 2.1 }, { ...D.office, bot: 0, top: 2.1 }, { a: 0.85, b: 1.75, bot: 1.0, top: 2.1 }, { ...D.cold, bot: 0, top: 2.1 }], outer, inPlaster);
  wallZ(FH.x0, FH.z0, FH.z1, [{ a: -4.5, b: -3.7, bot: 1.2, top: 2.1 }, { a: -0.4, b: 0.4, bot: 1.2, top: 2.1 }], outer, inPlaster, false);
  wallX(FH.z0, FH.x0, FH.x1, [], outer, inPlaster, false);
  wallX(FH.z1, FH.x0, FH.x1, [], outer, inPlaster);
  wallX(-2, FH.x0 + 0.1, FH.x1 - 0.1, [], inPlaster, inPlaster);
  wallX(2, FH.x0 + 0.1, FH.x1 - 0.1, [], inPlaster, inPlaster);
  // ceiling and mono-pitch roof falling to the back, overhanging the veranda
  const ceil = new THREE.Mesh(boxUV(7, 0.05, 12, 2), plaster); ceil.position.set(0, F + FH.h + 0.03, 0); ceil.receiveShadow = true; ceil.castShadow = true; g.add(ceil);
  const roofLen = 7 + 2.6 + 0.6, roofW = 13.2, rise = 0.55;
  const rg = boxUV(roofLen, 0.04, roofW, 1); const roof = new THREE.Mesh(rg, roofM);
  roof.position.set(0.6 + 0.4, F + FH.h + 0.45, 0); roof.rotation.z = Math.atan2(rise, roofLen) * 1.0; roof.castShadow = roof.receiveShadow = true; g.add(roof);
  { const y0 = F + FH.h, slope = Math.tan(roof.rotation.z), yAt = x => roof.position.y + (x - roof.position.x) * slope - 0.03;
    for (const z of [FH.z0, FH.z1]) { const sh = new THREE.Shape(); sh.moveTo(FH.x0, y0); sh.lineTo(FH.x1, y0); sh.lineTo(FH.x1, yAt(FH.x1)); sh.lineTo(FH.x0, yAt(FH.x0)); sh.lineTo(FH.x0, y0);
      const gg = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: false }); gg.translate(0, 0, -T / 2); const uvA = gg.attributes.uv; for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i) / 1.2, uvA.getY(i) / 1.2);
      const gm = new THREE.Mesh(gg, outer); gm.position.z = z; gm.castShadow = gm.receiveShadow = true; g.add(gm); }
    const front = new THREE.Mesh(boxUV(T, Math.max(0.05, yAt(FH.x1) - y0), 12.2, 1.2), outer); front.position.set(FH.x1, (y0 + yAt(FH.x1)) / 2, 0); front.castShadow = true; g.add(front);
    const back = new THREE.Mesh(boxUV(T, Math.max(0.05, yAt(FH.x0) - y0), 12.2, 1.2), outer); back.position.set(FH.x0, (y0 + yAt(FH.x0)) / 2, 0); back.castShadow = true; g.add(back); }
  // fascia board, gutter and veranda posts
  mesh(boxUV(0.04, 0.22, roofW, 1), woodM, 5.6, F + FH.h + 0.62, 0);
  const gut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, roofW, 10, 1, true, 0, Math.PI), rust); gut.rotation.x = Math.PI / 2; gut.rotation.y = Math.PI / 2; gut.position.set(5.68, F + FH.h + 0.55, 0); g.add(gut);
  for (const z of [-6, -2, 2, 6]) { mesh(boxUV(0.12, FH.h + 0.55, 0.12, 1), woodM, 5.45, F + (FH.h + 0.55) / 2 - 0.05, z * 0.99); solids.push({ x0: 5.35, x1: 5.55, z0: z - 0.1, z1: z + 0.1 }); }
  const dado = new THREE.MeshStandardMaterial({ color: 0x2f5d45, roughness: 0.7, normalMap: outer.normalMap }); dado.normalMap = outer.normalMap;
  const band = (w, d, x, z) => { const m = new THREE.Mesh(boxUV(w, 0.85, d, 1.2), dado); m.position.set(x, F + 0.425, z); m.receiveShadow = true; g.add(m); };
  [[-6.1, -4.66], [-3.44, -0.61], [0.51, 3.34], [4.56, 6.1]].forEach(([a, b]) => band(0.02, b - a, FH.x1 + 0.11, (a + b) / 2));
  band(0.02, 12.2, FH.x0 - 0.11, 0); band(7.2, 0.02, 0, FH.z0 - 0.11); band(7.2, 0.02, 0, FH.z1 + 0.11);
  // window frames, burglar bars and fly screens
  const barM = new THREE.MeshStandardMaterial({ color: 0x2b2b2b, metalness: 0.8, roughness: 0.5 });
  const screenM = new THREE.MeshStandardMaterial({ color: 0x222222, transparent: true, opacity: 0.35, roughness: 0.9, depthWrite: false });
  function windowAt(x, za, zb, y0, y1) { const zc = (za + zb) / 2, w = zb - za;
    for (let k = 1; k < 5; k++) mesh(new THREE.CylinderGeometry(0.008, 0.008, y1 - y0, 6), barM, x, F + (y0 + y1) / 2, za + w * k / 5, { cast: true });
    const sc = new THREE.Mesh(new THREE.PlaneGeometry(w, y1 - y0), screenM); sc.position.set(x - 0.05, F + (y0 + y1) / 2, zc); sc.rotation.y = Math.PI / 2; g.add(sc);
    mesh(boxUV(0.26, 0.04, w + 0.06, 1), pbr("concrete_floor_worn_001", 1, 1), x + 0.04, F + y0 - 0.02, zc); }
  windowAt(FH.x1, -3.1, -2.3, 1.0, 2.1); windowAt(FH.x1, 0.85, 1.75, 1.0, 2.1); windowAt(FH.x0, -4.5, -3.7, 1.2, 2.1); windowAt(FH.x0, -0.4, 0.4, 1.2, 2.1);

  // ---- doors ----------------------------------------------------------------------------
  const doors = {};
  function door(id, zA, zB, mat, opts = {}) {
    const w = zB - zA, hgt = 2.1, th = opts.thick || 0.045;
    const pivot = new THREE.Group(); pivot.position.set(FH.x1 + 0.02, F, zA); g.add(pivot);
    const slab = new THREE.Mesh(boxUV(th, hgt - 0.02, w - 0.03, 1), mat); slab.position.set(th / 2, hgt / 2, w / 2); slab.castShadow = slab.receiveShadow = true; pivot.add(slab);
    if (opts.planks) for (let k = 0; k < 3; k++) { const bar = new THREE.Mesh(boxUV(0.03, 0.12, w - 0.1, 1), mat); bar.position.set(th + 0.015, 0.35 + k * 0.7, w / 2); bar.castShadow = true; pivot.add(bar); }
    // handle on the outside, turns before the door swings
    const hpiv = new THREE.Group(); hpiv.position.set(th + 0.04, 1.02, w - 0.1); pivot.add(hpiv);
    const steel = new THREE.MeshStandardMaterial({ color: 0xbfc3c7, metalness: 1, roughness: 0.32 });
    const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.13, 10), steel); lever.rotation.x = Math.PI / 2; lever.position.z = -0.06; hpiv.add(lever);
    const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.01, 16), steel); rose.rotation.z = Math.PI / 2; rose.position.x = -0.035; hpiv.add(rose);
    const inner = hpiv.clone(); inner.position.x = -0.04; inner.rotation.y = Math.PI; pivot.add(inner);
    // frame
    const fr = opts.frame || woodM;
    mesh(boxUV(0.08, 2.16, 0.06, 1), fr, FH.x1 + 0.05, F + 1.08, zA - 0.03); mesh(boxUV(0.08, 2.16, 0.06, 1), fr, FH.x1 + 0.05, F + 1.08, zB + 0.03); mesh(boxUV(0.08, 0.06, w + 0.12, 1), fr, FH.x1 + 0.05, F + 2.13, (zA + zB) / 2);
    const d = { id, pivot, hpiv, inner, open: 0, target: 0, w, zA, zB, t: 0, solid: { x0: FH.x1 - 0.1, x1: FH.x1 + 0.15, z0: zA, z1: zB, door: id }, onChange: null };
    solids.push(d.solid); doors[id] = d;
    tick.push(dt => { const before = d.open; d.t += dt;
      const handle = d.target > d.open ? Math.max(0, 1 - Math.abs(d.t - 0.25) / 0.25) : 0; hpiv.rotation.x = -handle * 0.7; inner.rotation.x = handle * 0.7;
      if (d.t > 0.3 || d.target < d.open) d.open += Math.sign(d.target - d.open) * Math.min(Math.abs(d.target - d.open), dt * (opts.heavy ? 0.7 : 1.1));
      pivot.rotation.y = -d.open * 1.75;
      d.solid.x0 = d.open > 0.05 ? 1e6 : FH.x1 - 0.1;
      if (before > 0.001 && d.open <= 0.001 && d.target === 0 && audio) audio.thud(opts.heavy ? 0.9 : 0.5);
    });
    d.toggle = () => { d.target = d.target ? 0 : 1; d.t = 0; if (audio) { if (d.target) audio.creak(opts.heavy ? 0.7 : 1); else if (!opts.heavy) audio.creak(1.3); }
      if (d.onChange) d.onChange(d.target); };
    interact.push({ id: "door:" + id, at: new THREE.Vector3(FH.x1 + 0.6, F + 1, (zA + zB) / 2), r: 1.6,
      label: () => (d.target ? "Close the " : "Open the ") + opts.name, act: d.toggle, door: id, inside: opts.inside,
      grip: who => (who && who.x < FH.x1 ? inner : hpiv).getWorldPosition(new THREE.Vector3()) });
    return d;
  }
  const doorWood = pbr("rough_wood", 1, 1, { color: 0x9a6a46 }), doorMetal = pbr("rusty_painted_metal", 1, 1, { color: 0x4f8fb0, metal: true });
  door("store", D.store.a, D.store.b, doorMetal, { name: "store door", planks: false });
  door("office", D.office.a, D.office.b, doorWood, { name: "office door", planks: true });
  door("cold", D.cold.a, D.cold.b, new THREE.MeshStandardMaterial({ color: 0xf4f5f2, roughness: 0.42, metalness: 0.1 }), { name: "cold-room door", thick: 0.12, heavy: true,
    frame: new THREE.MeshStandardMaterial({ color: 0xc9ccce, metalness: 0.9, roughness: 0.4 }) });
  // door seal gasket for the cold room
  const gasket = new THREE.Mesh(new THREE.TorusGeometry(0.01, 0.01, 4, 4), new THREE.MeshStandardMaterial({ color: 0x111111 })); gasket.visible = false; g.add(gasket);

  // ---- lights and switches ---------------------------------------------------------------
  const rooms = { store: { z: -4, name: "store" }, office: { z: 0, name: "office" }, cold: { z: 4, name: "cold room" } };
  const lightM = () => new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4e0, emissiveIntensity: 0, roughness: 0.3 });
  Object.entries(rooms).forEach(([id, r]) => {
    const tubes = []; const tm = lightM();
    for (const dx of [-1.2, 1.2]) { const fix = new THREE.Group(); fix.position.set(dx * 0.9, F + FH.h - 0.05, r.z); g.add(fix);
      const body = new THREE.Mesh(boxUV(1.24, 0.05, 0.12, 1), new THREE.MeshStandardMaterial({ color: 0xe8e8e4, metalness: 0.3, roughness: 0.5, envMapIntensity: IN })); body.position.y = -0.02; fix.add(body);
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.18, 10), tm); tube.rotation.z = Math.PI / 2; tube.position.y = -0.065; fix.add(tube); tubes.push(tube); }
    const L = new THREE.PointLight(id === "cold" ? 0xe8f2ff : 0xfff1dc, 0, 9, 1.6); L.position.set(0, F + FH.h - 0.35, r.z);
    L.castShadow = Q.high && id !== "office"; L.shadow.mapSize.set(512, 512); L.shadow.bias = -0.002; g.add(L);
    const fill = new THREE.PointLight(0xfff1dc, 0, 6, 2); fill.position.set(-2, F + 1.3, r.z); g.add(fill);
    r.on = false; r.level = 0; r.flick = 0;
    // switch plate inside, next to the door frame
    const sz = id === "store" ? D.store.b + 0.25 : id === "office" ? D.office.a - 0.25 : D.cold.a - 0.25;
    const plate = new THREE.Mesh(boxUV(0.015, 0.11, 0.075, 1), new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.4, envMapIntensity: 0.4 })); plate.position.set(FH.x1 - T / 2 - 0.008, F + 1.25, sz); g.add(plate);
    const rocker = new THREE.Mesh(boxUV(0.012, 0.045, 0.03, 1), new THREE.MeshStandardMaterial({ color: 0xe0ded6, roughness: 0.4 })); rocker.position.set(FH.x1 - T / 2 - 0.02, F + 1.25, sz); g.add(rocker);
    r.toggle = () => { r.on = !r.on; r.flick = r.on ? 0.9 : 0; rocker.rotation.z = r.on ? 0.25 : -0.25; if (audio) { audio.click(); if (r.on && id !== "cold") audio.tubeStart(); } };
    rocker.rotation.z = -0.25;
    interact.push({ id: "switch:" + id, at: new THREE.Vector3(FH.x1 - 0.7, F + 1.25, sz), r: 1.3, inside: id,
      label: () => (r.on ? "Switch off the " : "Switch on the ") + r.name + " light", act: r.toggle, grip: () => rocker.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(-0.03, 0, 0)) });
    tick.push(dt => { let target = r.on ? 1 : 0;
      if (r.on && r.flick > 0) { r.flick -= dt; target = (Math.sin(r.flick * 47) > 0.2 || r.flick < 0.15) ? 1 : 0.05; }
      r.level += (target - r.level) * Math.min(1, dt * 30);
      L.intensity = r.level * (id === "cold" ? 4 : 7); fill.intensity = r.level * 1.2; tm.emissiveIntensity = r.level * 2.2; });
  });

  // ---- cold room: insulated panels, evaporator inside, condenser outside, thermostat ------
  const cr = { T: 29.5, RH: 71, setT: 18, setRH: 60, power: false, comp: false, alarm: false, openSecs: 0, hist: [] };
  const crIn = [0.2, 5.8];  // room z range
  // insulated panel lining
  const lining = (w, h, x, y, z, ry) => { const m = new THREE.Mesh(boxUV(w, h, 0.06, 0.6), panel); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; g.add(m); };
  lining(6.6, FH.h, 0, F + FH.h / 2, 5.87, 0); lining(6.6, FH.h, 0, F + FH.h / 2, 2.13, 0);
  lining(3.6, FH.h, -3.37, F + FH.h / 2, 4, Math.PI / 2);
  // panel seams
  const seamM = new THREE.MeshStandardMaterial({ color: 0xb8bcbf, metalness: 0.6, roughness: 0.5, envMapIntensity: IN });
  for (let x = -3.0; x < 3.4; x += 1.1) mesh(boxUV(0.02, FH.h, 0.012, 1), seamM, x, F + FH.h / 2, 5.83, { cast: false });
  // evaporator unit high on the back wall with a spinning fan and frost
  const evap = new THREE.Group(); evap.position.set(-3.05, F + 2.45, 4); g.add(evap);
  const evBody = new THREE.Mesh(boxUV(0.45, 0.5, 1.4, 1), new THREE.MeshStandardMaterial({ color: 0xe9ecee, metalness: 0.4, roughness: 0.45, envMapIntensity: IN })); evBody.castShadow = true; evap.add(evBody);
  const fins = new THREE.Mesh(boxUV(0.02, 0.38, 1.25, 0.02), new THREE.MeshStandardMaterial({ color: 0x9aa3a8, metalness: 0.9, roughness: 0.35 })); fins.position.x = 0.235; evap.add(fins);
  const frostM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, transparent: true, opacity: 0, envMapIntensity: 0.6 });
  const frost = new THREE.Mesh(boxUV(0.025, 0.39, 1.27, 0.02), frostM); frost.position.x = 0.245; evap.add(frost);
  const evFans = []; for (const dz of [-0.33, 0.33]) { const f = fanMesh(0.15); f.position.set(0.25, 0, dz); f.rotation.z = Math.PI / 2; evap.add(f); evFans.push(f); }
  // cold-room shelving (seed store): labelled seed sacks
  const sackGeo = new RoundedBoxGeometry(0.24, 0.22, 0.2, 4, 0.06); const sackM = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.95, envMapIntensity: IN, normalMap: pbr("denim_fabric", 1, 1).normalMap });
  const tagCache = {}; const seedTag = i => { const k = i % 9; if (tagCache[k]) return tagCache[k]; const e = ["V1", "V2", "V3", "V4", "V5", "V6", "CHK", "L-A", "L-B"][k];
    const t = canvasTex(128, 128, (c, W) => { c.fillStyle = "#e8dcc0"; c.fillRect(0, 0, W, W); c.fillStyle = "#fff"; c.fillRect(22, 24, 84, 62); c.fillStyle = "#1d3a6b"; c.font = "bold 26px sans-serif"; c.fillText(e, 30, 52); c.font = "13px sans-serif"; c.fillText("2025B  11.6%", 28, 74); });
    return (tagCache[k] = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, envMapIntensity: IN })); };
  const shelves = [];
  for (const sx of [-2.4, -0.6, 1.1]) place(g, "steel_frame_shelves_01", { pos: [sx, F, 5.45], height: 2.2, interior: IN, onLoad: m => { shelves.push(m); PR.addSolid(m);
    const bb = new THREE.Box3().setFromObject(m), sz = new THREE.Vector3(); bb.getSize(sz); const levels = [0.08, 0.31, 0.55, 0.78].map(k => bb.min.y + sz.y * k + 0.03);
    levels.forEach((y, li) => { const n = Math.floor(sz.x / 0.3); for (let k = 0; k < n; k++) { if ((k * 7 + li * 3 + Math.round(sx * 10)) % 5 === 0) continue;
      const x = bb.min.x + 0.17 + k * (sz.x - 0.3) / Math.max(1, n - 1), tag = seedTag(li * 10 + k + Math.round(sx * 3));
      const bag = new THREE.Mesh(sackGeo, [sackM, sackM, sackM, sackM, tag, sackM]); bag.position.set(x, y + 0.11, (bb.min.z + bb.max.z) / 2 + (k % 2 ? 0.04 : -0.03)); bag.rotation.y = (k % 3 - 1) * 0.12; bag.castShadow = bag.receiveShadow = true; g.add(bag); } }); } });
  // condenser unit outside on the north end wall
  let condFan = null;
  place(g, "exterior_aircon_unit", { pos: [0.8, 0.12, 6.55], rotY: 0, size: 1.0, onLoad: m => { condFan = m; } });
  const pipes = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.6, 0.6, 6.45), new THREE.Vector3(0.4, 1.2, 6.18), new THREE.Vector3(0.2, 2.6, 6.16), new THREE.Vector3(-0.4, 2.62, 6.16)]), 24, 0.025, 8), new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.7 }));
  pipes.castShadow = true; g.add(pipes);
  // thermostat controller outside the cold-room door
  const disp = canvasTex(512, 320, () => {}); const thermoZ = D.cold.b + 0.45;
  const thermo = new THREE.Group(); thermo.position.set(FH.x1 + T / 2 + 0.02, F + 1.45, thermoZ); g.add(thermo);
  const tb = new THREE.Mesh(boxUV(0.05, 0.2, 0.28, 1), new THREE.MeshStandardMaterial({ color: 0xdadcd8, roughness: 0.5 })); tb.castShadow = true; thermo.add(tb);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.125), new THREE.MeshBasicMaterial({ map: disp, toneMapped: false }));
  screen.position.set(0.026, 0.02, 0); screen.rotation.y = Math.PI / 2; thermo.add(screen);
  for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.008, 12), new THREE.MeshStandardMaterial({ color: [0x3c3c3c, 0x3c3c3c, 0x3c3c3c, 0xb03a2e][k], roughness: 0.4 }));
    b.rotation.z = Math.PI / 2; b.position.set(0.028, -0.07, -0.075 + k * 0.05); thermo.add(b); }
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2200, emissiveIntensity: 0 })); led.position.set(0.028, 0.085, 0.11); thermo.add(led);
  // data logger by the door
  function drawDisp() { const c = disp.userData.ctx, W = 512, H = 320;
    c.fillStyle = cr.power ? "#0d1a12" : "#0b0d0c"; c.fillRect(0, 0, W, H);
    if (!cr.power) { c.fillStyle = "#1d2a22"; c.font = "bold 40px monospace"; c.fillText("OFF", 210, 175); disp.needsUpdate = true; return; }
    c.fillStyle = "#7dffb0"; c.font = "bold 92px monospace"; c.fillText(cr.T.toFixed(1), 30, 115); c.font = "bold 40px monospace"; c.fillText("°C", 250, 70);
    c.font = "bold 54px monospace"; c.fillText(Math.round(cr.RH) + "%", 330, 110); c.font = "24px monospace"; c.fillText("RH", 440, 60);
    c.fillStyle = "#4fb07a"; c.font = "26px monospace"; c.fillText("SET " + cr.setT.toFixed(0) + "°C  " + cr.setRH + "% RH", 30, 170);
    c.fillText(cr.comp ? "COMP ●  FAN ●" : "COMP ○  FAN ●", 30, 205);
    if (cr.alarm) { c.fillStyle = (performance.now() / 400 | 0) % 2 ? "#ff5f4a" : "#5a1a12"; c.fillText("DOOR OPEN", 330, 205); }
    // 7-day style trend of the readings
    c.strokeStyle = "#2c5a40"; c.strokeRect(30, 225, 452, 80); c.strokeStyle = "#7dffb0"; c.lineWidth = 2; c.beginPath();
    cr.hist.forEach((v, i) => { const x = 30 + i / 119 * 452, y = 300 - (v - 0) / 35 * 72; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
    disp.needsUpdate = true; }
  drawDisp();
  interact.push({ id: "thermostat", at: new THREE.Vector3(FH.x1 + 0.7, F + 1.45, thermoZ), r: 1.5, label: () => "Use the cold-room controller", act: () => out.openThermostat && out.openThermostat(), grip: () => thermo.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0.06, -0.06, 0)) });
  let dispT = 0, histT = 0;
  tick.push((dt, sim) => {
    const amb = 29, doorOpen = doors.cold.open > 0.05;
    // refrigeration: compressor cycles with 1 C hysteresis; open door lets warm moist air in
    if (cr.power) { if (cr.T > cr.setT + 1) cr.comp = true; if (cr.T < cr.setT - 0.5) cr.comp = false; } else cr.comp = false;
    const k = sim;   // simulated seconds per real second
    const cool = cr.comp ? 0.0105 : 0, leak = doorOpen ? 0.006 : 0.0004;
    cr.T += (-cool * (cr.T + 12) * 0.08 + leak * (amb - cr.T)) * dt * k / 6;
    const rhTarget = cr.power ? cr.setRH : 72; cr.RH += ((doorOpen ? 74 : rhTarget) - cr.RH) * dt * k / 6 * (cr.comp ? 0.0035 : 0.0012);
    if (doorOpen) cr.openSecs += dt; else cr.openSecs = 0;
    cr.alarm = cr.power && cr.openSecs > 25;
    frostM.opacity = Math.max(0, Math.min(0.85, (12 - cr.T) / 9));
    evFans.forEach(f => { f.rotation.y += dt * (cr.power ? 28 : 0); });
    if (condFan) condFan.traverse(o => { if (/fan|blade|prop/i.test(o.name)) o.rotation.z += dt * (cr.comp ? 30 : 0); });
    led.material.emissiveIntensity = cr.alarm ? ((performance.now() / 300 | 0) % 2 ? 4 : 0) : (cr.comp ? 1.5 : 0);
    if (audio) { audio.compressor(cr.comp); audio.alarm(cr.alarm); }
    histT += dt; if (histT > 0.5) { histT = 0; cr.hist.push(cr.T); if (cr.hist.length > 120) cr.hist.shift(); }
    dispT += dt; if (dispT > 0.25) { dispT = 0; drawDisp(); }
  });

  // ---- tool store contents: a maize breeding station store ----------------------------------
  // Facing in from the door (east wall): the far wall is west, the right wall south, the left wall north.
  const PR = makeProps({ g, solids, interact, IN, F, roomAt: (x, z) => out.roomAt(x, z) }), B = PR.B;
  const items = {};
  const pick = (id, label, model, opts) => { items[id] = { id, label, model: null, taken: false, where: opts.where };
    place(g, model, { ...opts, interior: IN, onLoad: m => { items[id].model = m; } });
    interact.push({ id: "item:" + id, at: new THREE.Vector3(...opts.pos).add(new THREE.Vector3(0, opts.hy || 0.6, 0)), r: 1.35, inside: "store", label: () => "Pick up the " + label,
      act: () => { const it = items[id]; if (it.taken) return; it.taken = true; if (it.model) it.model.visible = false; if (audio) audio.pickup(); out.onPick && out.onPick(id); }, hidden: () => items[id].taken }); };
  const shelf = (x, z, rotY, h = 2.0) => PR.prop("steel_frame_shelves_01", { pos: [x, F, z], rotY, height: h });
  shelf(-3.0, -4.1, Math.PI / 2);          // far wall: safety gear
  shelf(-1.2, -5.55, 0);                   // right wall, far unit: layout kit
  shelf(0.25, -5.55, 0);                   // right wall, near unit: bags, envelopes and tags
  // safety gear (PPE)
  pick("boots", "rubber boots", "rubber_boots", { pos: [-2.75, F + 0.02, -3.45], size: 0.42, rotY: 1.3, hy: 0.25, where: "Rubber boots: on the floor at the foot of the shelf on the far wall of the tool store." });
  pick("gloves", "work gloves", "garden_gloves_01", { pos: [-2.9, F + 0.98, -4.5], size: 0.34, rotY: 0.4, hy: 0.1, where: "Work gloves: middle shelf of the unit on the far wall of the tool store." });
  pick("hat", "sun hat", "fishermans_hat", { pos: [-2.95, F + 1.4, -3.8], size: 0.4, hy: 0.1, where: "Sun hat: top shelf of the unit on the far wall of the tool store." });
  pick("tape", "measuring tape", "measuring_tape_01", { pos: [-1.6, F + 0.98, -5.5], size: 0.2, hy: 0.1, where: "Measuring tape: middle shelf of the far unit on the right wall of the tool store." });
  const lvl = [0.19, 0.65, 1.13, 1.59].map(y => F + y);
  PR.make(gg => B.carton(gg, "masks", [["DUST MASKS", 26], ["FFP2  x20", 24]], 0.26, 0.14, 0.2), { pos: [-2.95, F + 1.4, -4.4], rotY: Math.PI / 2 });
  PR.make(B.goggles, { pos: [-2.9, F + 0.98, -4.05], rotY: Math.PI / 2 });
  PR.make(B.earMuffs, { pos: [-2.9, F + 0.98, -3.75], rotY: Math.PI / 2 });
  PR.make(gg => B.carton(gg, "glv", [["NITRILE GLOVES", 22], ["for seed dressing", 18]], 0.26, 0.12, 0.14), { pos: [-2.95, lvl[0], -4.3], rotY: Math.PI / 2 });
  // right wall, near unit: pollination and harvest supplies
  [["shoot", "SHOOT BAGS", 0xf3efe6, -0.12], ["tassel", "TASSEL BAGS", 0xc9a46b, 0.22], ["poll", "POLLINATION BAGS", 0xe9e4d6, 0.56]].forEach(([k, t, c, x]) => PR.make(gg => B.bagBundle(gg, k, t, c), { pos: [x, lvl[2], -5.52] }));
  PR.make(gg => B.carton(gg, "glass", [["GLASSINE", 24], ["ENVELOPES", 24]], 0.3, 0.18, 0.24), { pos: [-0.05, lvl[3], -5.52] });
  PR.make(gg => B.carton(gg, "env", [["SEED", 24], ["ENVELOPES", 24]], 0.3, 0.18, 0.24), { pos: [0.3, lvl[3], -5.52] });
  PR.make(gg => B.carton(gg, "tags", [["PLOT TAGS", 22], ["& TIE-ONS", 22]], 0.24, 0.16, 0.22), { pos: [0.62, lvl[3], -5.52] });
  PR.make(B.tagRolls, { pos: [0.55, lvl[1], -5.5] });
  PR.make(B.ropeCoil, { pos: [-0.05, lvl[1], -5.5] });
  PR.make(B.tapeReel, { pos: [0.25, lvl[1], -5.5] });
  PR.make(B.tarp, { pos: [0.0, lvl[0], -5.5] });
  PR.make(B.meshBags, { pos: [0.5, lvl[0], -5.5] });
  // right wall, tool rack: hoes, rakes, cutlasses, spade, broom and jab planters lean against the wall
  PR.make(B.rack, { pos: [1.9, F, -5.84], solid: false });
  [[1.4, B.hoe], [1.6, B.hoe], [1.8, B.rake], [2.0, B.rake], [2.4, B.jabPlanter], [2.55, B.jabPlanter]].forEach(([x, f]) => PR.make(gg => { f(gg); gg.rotation.x = -0.16; }, { pos: [x, F, -5.72] }));
  PR.prop("rusted_spade_01", { pos: [2.2, F, -5.75], height: 1.15, rotY: 0.2, onLoad: m => { m.rotation.x = -0.18; } });
  PR.prop("wooden_broom", { pos: [1.2, F, -5.78], height: 1.35, onLoad: m => { m.rotation.x = -0.15; } });
  PR.prop("machete", { pos: [1.7, F + 1.25, -5.8], height: 0.05, solid: false, onLoad: m => { m.rotation.x = Math.PI / 2; } });
  PR.prop("machete", { pos: [2.1, F + 1.25, -5.8], height: 0.05, solid: false, onLoad: m => { m.rotation.x = Math.PI / 2; } });
  PR.prop("machete", { pos: [-1.0, F + 0.56, -5.55], height: 0.05 });
  PR.prop("trowel_01", { pos: [-0.7, F + 0.98, -5.5], size: 0.3 });
  // right wall by the door: knapsack sprayers, watering can
  PR.make(gg => B.sprayer(gg, 0xe8a317), { pos: [2.75, F, -5.65], move: "sprayer1", label: "knapsack sprayer" });
  PR.make(gg => B.sprayer(gg, 0x2f7fc0), { pos: [3.12, F, -5.65], rotY: -0.2, move: "sprayer2", label: "knapsack sprayer" });
  PR.prop("watering_can_metal_01", { pos: [3.1, F, -5.15], size: 0.5, rotY: 0.6, move: "can", label: "watering can" });
  // far corner: fuel and water
  PR.prop("metal_jerrycan", { pos: [-3.05, F, -5.55], height: 0.48, move: "jerry1", label: "fuel can" });
  PR.prop("plastic_jerrycan", { pos: [-2.6, F, -5.6], height: 0.42, rotY: 0.5, move: "jerry2", label: "water can" });
  place(g, "garden_hose_wall_mounted_01", { pos: [-3.1, F + 0.7, -5.2], size: 0.55, rotY: Math.PI / 2, interior: IN });
  // left wall: workbench with the seed lab tools, first-aid kit above
  PR.prop("WoodenTable_03", { pos: [-2.0, F, -2.42], size: 1.33, surface: true });
  const top = F + 0.83;
  PR.make(B.scale, { pos: [-2.45, top, -2.45], move: "scale", label: "bench balance" });
  PR.make(B.seedCounter, { pos: [-2.05, top, -2.42], move: "counter", label: "seed counter" });
  PR.make(B.moistureMeter, { pos: [-1.7, top, -2.45], rotY: 0.3, move: "meter", label: "grain moisture meter" });
  PR.prop("vintage_stapler", { pos: [-1.5, top, -2.55], size: 0.16, rotY: 0.5 });
  PR.prop("stationery_supplies", { pos: [-1.5, top, -2.3], size: 0.2 });
  PR.prop("metal_toolbox", { pos: [-1.75, F, -2.42], size: 0.4, move: "toolbox", label: "toolbox" });
  PR.make(B.platformScale, { pos: [-2.95, F, -3.2], rotY: Math.PI / 2, move: "platform", label: "platform scale", push: true });
  place(g, "medical_box", { pos: [-1.0, F + 1.35, -2.2], size: 0.35, interior: IN });
  { const sgn = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.12), new THREE.MeshStandardMaterial({ map: canvasTex(256, 90, lines => { lines.fillStyle = "#1d8a3a"; lines.fillRect(0, 0, 256, 90); lines.fillStyle = "#fff"; lines.font = "bold 40px Arial"; lines.textAlign = "center"; lines.fillText("FIRST AID", 128, 60); }), roughness: 0.7 }));
    sgn.position.set(-1.0, F + 1.8, -2.09); sgn.rotation.y = Math.PI; g.add(sgn); }
  // left wall: fertiliser on a pallet, seed and compost bags, crates and the hand truck
  PR.make(B.fertStack, { pos: [-0.35, F, -2.66], solid: true });
  PR.make(B.seedBags, { pos: [0.75, F, -2.45], move: "seedbags", label: "maize seed bags" });
  PR.prop("compost_bags", { pos: [1.5, F, -2.5], size: 0.75, rotY: 0.2 });
  PR.prop("plastic_crate_02", { pos: [2.2, F, -2.45], size: 0.5, move: "crate1", label: "plastic crate" });
  PR.prop("plastic_crate_03", { pos: [2.2, F + 0.26, -2.45], size: 0.48, move: "crate2", label: "plastic crate" });
  PR.prop("hand_truck", { pos: [3.0, F, -2.5], height: 1.2, rotY: Math.PI, move: "truck", label: "hand truck", push: true });
  // middle of the floor, clear of the walkway: the wheelbarrow and buckets
  PR.make(B.wheelbarrow, { pos: [0.95, F, -3.4], move: "barrow", label: "wheelbarrow", push: true, tilt: -0.28, tiltLift: 0.17, grips: [[-0.74, 0.58, 0.2], [-0.74, 0.58, -0.2]] });
  PR.make(gg => B.bucket(gg, 0x2a6fb0), { pos: [-1.0, F, -3.05], move: "bucket1", label: "bucket" });
  PR.make(gg => B.bucket(gg, 0xd9a520), { pos: [-0.65, F, -3.15], move: "bucket2", label: "bucket" });
  PR.prop("plastic_crate_01", { pos: [1.95, F, -3.05], size: 0.5, move: "crate3", label: "harvest crate" });
  PR.prop("wooden_ladder", { pos: [-3.2, F, -2.6], height: 2.4, rotY: Math.PI / 2, onLoad: m => { m.rotation.z = 0.12; } });

  // ---- office -----------------------------------------------------------------------------
  PR.prop("metal_office_desk", { pos: [-2.2, F, 0.2], rotY: Math.PI / 2, size: 1.5, surface: true });
  PR.prop("plastic_monobloc_chair_01", { pos: [-1.4, F, 0.3], rotY: -Math.PI / 2, height: 0.82, move: "chair", label: "chair" });
  PR.prop("metal_stool_02", { pos: [-1.2, F, 1.4], height: 0.46, move: "stool", label: "stool" });
  PR.prop("vintage_wooden_drawer_01", { pos: [-3.0, F, -1.3], rotY: Math.PI / 2, size: 1.2 });
  PR.prop("binder_notebook", { pos: [-3.0, F + 1.09, -1.45], size: 0.3 });
  PR.prop("pastic_torch_6v", { pos: [-3.0, F + 1.09, -1.05], size: 0.2 });
  place(g, "medical_box", { pos: [-1.8, F + 1.4, -1.86], size: 0.35, interior: IN });
  PR.prop("korean_fire_extinguisher_01", { pos: [3.05, F, -1.6], height: 0.55, move: "extinguisher", label: "fire extinguisher" });
  place(g, "wall_clock", { pos: [0.0, F + 2.25, -1.88], size: 0.32, interior: IN });
  PR.prop("seeding_tray_01", { pos: [-2.5, F + 0.79, -0.25], size: 0.45, move: "tray", label: "seed tray" });
  items.book = { id: "book", taken: false, model: null, where: "Field book: the clipboard on the office desk, by the far wall of the office (the wooden door in the middle of the veranda)." };
  place(g, "clipboard", { pos: [-2.05, F + 0.76, 0.35], size: 0.32, rotY: 0.3, interior: IN, onLoad: m => { items.book.model = m; } });
  interact.push({ id: "item:book", at: new THREE.Vector3(-2.0, F + 0.9, 0.35), r: 1.3, inside: "office", label: () => "Take the field book",
    act: () => { if (items.book.taken) return; items.book.taken = true; if (items.book.model) items.book.model.visible = false; if (audio) audio.pickup(); out.onPick && out.onPick("book"); }, hidden: () => items.book.taken });
  // notice board with duty roster, calendar and safety notice
  const notice = canvasTex(1024, 640, (c, W, H) => { c.fillStyle = "#b08657"; c.fillRect(0, 0, W, H); for (let i = 0; i < 2400; i++) { c.fillStyle = `rgba(${90 + Math.random() * 60},${60 + Math.random() * 40},30,0.25)`; c.fillRect(Math.random() * W, Math.random() * H, 3, 3); }
    const sheet = (x, y, w, h, r, f) => { c.save(); c.translate(x, y); c.rotate(r); c.fillStyle = "#f6f3ea"; c.shadowColor = "rgba(0,0,0,.35)"; c.shadowBlur = 8; c.fillRect(0, 0, w, h); c.shadowBlur = 0; c.fillStyle = "#222"; f(c); c.fillStyle = "#c0392b"; c.beginPath(); c.arc(w / 2, 10, 7, 0, 7); c.fill(); c.restore(); };
    sheet(40, 40, 300, 380, -0.02, c => { c.font = "bold 26px sans-serif"; c.fillText("DUTY ROSTER", 60, 50); c.font = "20px sans-serif";
      ["Mon  Field C ploughing", "Tue  Harrowing, layout", "Wed  Pegging, labels", "Thu  Planting", "Fri  Cold-room check", "Sat  Records"].forEach((s, i) => c.fillText(s, 22, 100 + i * 42)); });
    sheet(380, 60, 300, 300, 0.03, c => { c.font = "bold 26px sans-serif"; c.fillText("JUNE 2026", 70, 50); c.font = "18px sans-serif";
      for (let d = 1; d <= 30; d++) { const k = d; c.fillText(String(d), 22 + (k % 7) * 38, 95 + Math.floor(k / 7) * 38); } });
    sheet(720, 40, 260, 400, -0.015, c => { c.fillStyle = "#c0392b"; c.font = "bold 28px sans-serif"; c.fillText("SAFETY", 70, 50); c.fillStyle = "#222"; c.font = "19px sans-serif";
      ["Boots and gloves in the", "field at all times.", "Hat and water in the sun.", "No riders on the tractor.", "Lower the implement", "before you leave the seat.", "Cold room: close the", "door behind you."].forEach((s, i) => c.fillText(s, 18, 100 + i * 34)); });
    sheet(100, 460, 520, 150, 0.01, c => { c.font = "bold 22px sans-serif"; c.fillText("FIELD C  Variety trial, 2026 main season", 20, 45); c.font = "19px sans-serif"; c.fillText("7 entries, RCBD, 4 blocks. Plough + harrow before layout.", 20, 85); c.fillText("Seed moisture for storage: 12% or less.", 20, 118); }); });
  const nb = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.875), new THREE.MeshStandardMaterial({ map: notice, roughness: 0.85, envMapIntensity: IN }));
  nb.position.set(1.0, F + 1.55, -1.89); g.add(nb);
  const nbFrame = new THREE.Mesh(boxUV(1.46, 0.93, 0.03, 1), woodM); nbFrame.position.set(1.0, F + 1.55, -1.91); g.add(nbFrame);
  // seed packets on a shelf in the office
  const packet = (txt, i) => canvasTex(256, 360, (c, W, H) => { c.fillStyle = "#efe4cc"; c.fillRect(0, 0, W, H); c.fillStyle = "#2a5d3b"; c.fillRect(0, 0, W, 70); c.fillStyle = "#fff"; c.font = "bold 34px sans-serif"; c.fillText(txt[0], 16, 48);
    c.fillStyle = "#222"; c.font = "22px sans-serif"; txt.slice(1).forEach((s, k) => c.fillText(s, 16, 115 + k * 40)); c.strokeStyle = "#999"; c.strokeRect(6, 6, W - 12, H - 12); });
  PR.prop("steel_frame_shelves_01", { pos: [2.6, F, 1.55], height: 1.8 });
  const entries = ["V1", "V2", "V3", "V4", "V5", "V6", "CHK"];
  entries.forEach((e, i) => { const t = packet([e, "Pedigree: WL" + (230 + i * 7), "Plot: C-" + (101 + i), "Harvest: 14/11/2025", "Moisture: 11.8%", "Wt: 250 g"], i);
    const pk = new THREE.Mesh(boxUV(0.12, 0.17, 0.03, 1), [null, null, null, null, null, null].map((_, f) => new THREE.MeshStandardMaterial({ map: f === 4 ? t : null, color: f === 4 ? 0xffffff : 0xe6dcc4, roughness: 0.9, envMapIntensity: IN })));
    pk.position.set(2.0 + (i % 4) * 0.15, F + 1.25 + Math.floor(i / 4) * 0.45, 1.75); pk.rotation.y = Math.PI + (Math.random() - 0.5) * 0.15; pk.rotation.z = (Math.random() - 0.5) * 0.05; pk.castShadow = true; g.add(pk); });

  // ---- outside: signboard, water tank, windsock, rain gauge, lamps -----------------------
  const sign = canvasTex(1024, 512, (c, W, H) => { c.fillStyle = "#f3f1e8"; c.fillRect(0, 0, W, H); c.fillStyle = "#1f5e3a"; c.fillRect(0, 0, W, 120); c.fillStyle = "#fff"; c.font = "bold 64px sans-serif"; c.fillText("BREEDLAB RESEARCH STATION", 40, 85);
    c.fillStyle = "#222"; c.font = "bold 52px sans-serif"; c.fillText("FIELD C  •  MAIZE VARIETY TRIAL", 40, 210); c.font = "40px sans-serif";
    ["Design: RCBD, 7 entries x 4 blocks", "Plots: 3.75 m x 5 m   Season: 2026 main", "Responsible scientist: Trial Officer"].forEach((s, i) => c.fillText(s, 40, 290 + i * 62));
    c.fillStyle = "rgba(120,90,50,.18)"; for (let i = 0; i < 40; i++) c.fillRect(Math.random() * W, H - 60 + Math.random() * 60, 40 + Math.random() * 90, 6); });
  const sg = new THREE.Group(); sg.position.set(13.2, 0, -4.2); sg.rotation.y = -Math.PI / 2 + 0.25; scene.add(sg);
  const sb = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.0, 0.04), [rust, rust, rust, rust, new THREE.MeshStandardMaterial({ map: sign, roughness: 0.7 }), rust]); sb.position.y = 1.55; sb.castShadow = true; sg.add(sb);
  for (const dx of [-0.85, 0.85]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.1, 10), rust); p.position.set(dx, 1.05, -0.04); p.castShadow = true; sg.add(p); }
  // black polytank on a block stand, typical of Ghanaian stations
  const tank = new THREE.Group(); tank.position.set(-1.5, 0, -8.6); scene.add(tank);
  const stand = new THREE.Mesh(boxUV(1.7, 1.2, 1.7, 0.6), block); stand.position.y = 0.6; stand.castShadow = stand.receiveShadow = true; tank.add(stand);
  const prof = []; for (let i = 0; i <= 24; i++) { const y = i / 24 * 1.55; const r = 0.75 + (i % 4 === 0 ? 0.015 : 0) - (i > 21 ? (i - 21) * 0.08 : 0); prof.push(new THREE.Vector2(Math.max(0.12, r), y)); }
  const tk = new THREE.Mesh(new THREE.LatheGeometry(prof, 40), new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.55 })); tk.position.y = 1.2; tk.castShadow = true; tank.add(tk);
  solids.push({ x0: -2.4, x1: -0.6, z0: -9.5, z1: -7.7 });
  // windsock
  const ws = new THREE.Group(); ws.position.set(10.5, 0, 9); scene.add(ws);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 5, 8), rust); pole.position.y = 2.5; pole.castShadow = true; ws.add(pole);
  const sockG = new THREE.CylinderGeometry(0.18, 0.08, 1.1, 16, 6, true); sockG.rotateZ(Math.PI / 2); sockG.translate(0.55, 0, 0);
  const sockT = canvasTex(256, 64, (c, W, H) => { for (let i = 0; i < 5; i++) { c.fillStyle = i % 2 ? "#f4f4f4" : "#e2561f"; c.fillRect(i * W / 5, 0, W / 5, H); } });
  const sock = new THREE.Mesh(sockG, new THREE.MeshStandardMaterial({ map: sockT, side: THREE.DoubleSide, roughness: 0.8 })); sock.position.y = 4.95; sock.castShadow = true; ws.add(sock);
  const sp = sockG.attributes.position, sp0 = sp.array.slice();
  tick.push((dt, sim, wt) => { sock.rotation.y = -0.4 + Math.sin(wt * 0.21) * 0.25; for (let i = 0; i < sp.count; i++) { const x = sp0[i * 3]; const f = x / 1.1;
      sp.setY(i, sp0[i * 3 + 1] - f * f * 0.35 + Math.sin(wt * 6 + x * 5) * 0.03 * f); sp.setZ(i, sp0[i * 3 + 2] + Math.sin(wt * 5.3 + x * 4) * 0.04 * f); } sp.needsUpdate = true; });
  // rain gauge on a post
  const rgp = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.0, 8), woodM); rgp.position.set(11.6, 0.5, 7.3); rgp.castShadow = true; scene.add(rgp);
  const rgc = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.32, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0xdde6ea, transparent: true, opacity: 0.6, roughness: 0.1, side: THREE.DoubleSide })); rgc.position.set(11.6, 1.16, 7.3); scene.add(rgc);
  place(scene, "security_light", { pos: [FH.x1 + 0.12, F + 2.55, -1.2], size: 0.35, rotY: Math.PI / 2 });
  place(scene, "power_box_01", { pos: [FH.x1 + 0.16, F + 1.2, -1.45], height: 0.4, rotY: Math.PI / 2 });
  place(scene, "metal_trash_can", { pos: [5.0, 0.18, 5.4], height: 0.7, onLoad: m => PR.addSolid(m) });
  place(scene, "old_tyre", { pos: [-4.6, 0, 3.0], size: 0.75, onLoad: m => { m.rotation.z = 1.35; PR.addSolid(m); } });
  // posts and poles are solid too
  [[11.6, 7.3, 0.06], [10.5, 9, 0.06]].forEach(([x, z, r]) => solids.push({ x0: x - r, x1: x + r, z0: z - r, z1: z + r }));
  sg.updateMatrixWorld(true); for (const dx of [-0.85, 0.85]) { const p = sg.localToWorld(new THREE.Vector3(dx, 0, -0.04)); solids.push({ x0: p.x - 0.05, x1: p.x + 0.05, z0: p.z - 0.05, z1: p.z + 0.05 }); }
  solids.push({ x0: FH.x0 - 0.2, x1: FH.x1 - 0.1, z0: FH.z0 - 0.2, z1: FH.z0 + 0.1 });

  const out = { group: g, solids, interact, tick, doors, rooms, cold: cr, items, props: PR, roomAt: (x, z) => {
    if (x < FH.x0 || x > FH.x1 || z < FH.z0 || z > FH.z1) return null; return z < -2 ? "store" : z < 2 ? "office" : "cold"; } };
  return out;
}

export function fanMesh(r) {
  const fan = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color: 0x4a4f53, metalness: 0.5, roughness: 0.5 });
  for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(r, 0.004, r * 0.35), m); b.position.x = r / 2; b.rotation.x = 0.35; const p = new THREE.Group(); p.rotation.y = i * Math.PI / 2; p.add(b); fan.add(p); }
  return fan;
}
