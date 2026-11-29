// BreedLab 3D farmhouse beside the trial field: tool store, office, cold storage room and a
// concrete drying floor in front. Modelled in code (original art).
// Copyright (c) 2026 Benjamin Narh-Madey. All rights reserved.
import * as THREE from "three";
import { h } from "./world.js";

export const FARM = { x: -42, z: 4 };            // centre of the building; the front faces +x (towards the field)
const L = 14, D = 7, HW = 3.1;                   // length (along z), depth (along x), wall height

const cache = {};
const mat = (k, o) => cache[k] || (cache[k] = new THREE.MeshStandardMaterial(o));
const MAT = {
  wall: () => mat("wall", { color: "#efe6cf", roughness: 0.92 }),
  wallIn: () => mat("wallIn", { color: "#f6f1e3", roughness: 0.95 }),
  base: () => mat("base", { color: "#9c968a", roughness: 1 }),
  roof: () => mat("roof", { color: "#9aa6ad", roughness: 0.7, metalness: 0.15, flatShading: true }),
  floor: () => mat("floor", { color: "#b9b4a8", roughness: 0.95 }),
  shelf: () => mat("shelf", { color: "#8a5a32", roughness: 0.8 }),
  metal: () => mat("metal", { color: "#b9c0c6", roughness: 0.35, metalness: 0.7 }),
  green: () => mat("green", { color: "#2f6b3b", roughness: 0.6 }),
  coldDoor: () => mat("coldDoor", { color: "#f4f6f7", roughness: 0.4 }),
  tarp: () => mat("tarp", { color: "#2f6fa8", roughness: 0.7, side: THREE.DoubleSide }),
  grain: () => mat("grain", { color: "#e3b13c", roughness: 0.85 }),
  sack: () => mat("sack", { color: "#efe8d4", roughness: 0.95 }),
  dark: () => mat("dark", { color: "#2b2b2b", roughness: 0.6 }),
};
function box(w, hh, d, m, x, y, z) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; }
export function signTexture(text, bg, fg, w, hh) {
  const c = document.createElement("canvas"); c.width = w || 512; c.height = hh || 128; const x = c.getContext("2d");
  x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); x.fillStyle = fg; x.font = "700 " + Math.round(c.height * 0.46) + "px -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
  x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, c.width / 2, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function sign(text, w, hh, bg, fg) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), new THREE.MeshStandardMaterial({ map: signTexture(text, bg, fg), roughness: 0.6 })); return m; }

// Returns the group plus named spots (in world coordinates) that the simulation uses.
export function buildFarmhouse(scene, tier) {
  const g = new THREE.Group();
  // level base: highest ground under the footprint and the drying floor
  let top = -1e9; for (let x = -D / 2 - 1; x <= D / 2 + 9; x += 1) for (let z = -L / 2 - 1; z <= L / 2 + 1; z += 1) top = Math.max(top, h(FARM.x + x, FARM.z + z));
  const by = top + 0.25; g.position.set(FARM.x, by, FARM.z);
  g.add(box(D + 0.6, 0.6, L + 0.6, MAT.base(), 0, -0.3, 0));                    // plinth
  g.add(box(D, 0.04, L, MAT.floor(), 0, 0.02, 0));
  // walls: back, ends and two partitions (store | office | cold room)
  const fx = D / 2, zs = 1.5, zc = -2;                                         // store bay z 1.5..7, office -2..1.5, cold room -7..-2
  g.add(box(0.2, HW, L, MAT.wall(), -D / 2, HW / 2, 0));
  [-L / 2, L / 2].forEach(z => g.add(box(D, HW, 0.2, MAT.wall(), 0, HW / 2, z)));
  [zs, zc].forEach(z => g.add(box(D, HW, 0.15, MAT.wallIn(), 0, HW / 2, z)));
  // front: store bay is open (two posts and a lintel); office has a door and window; cold room has an open insulated door
  g.add(box(0.25, HW, 0.25, MAT.wall(), fx, HW / 2, L / 2 - 0.12), box(0.25, HW, 0.25, MAT.wall(), fx, HW / 2, zs + 0.12));
  g.add(box(0.2, 0.5, L / 2 - zs, MAT.wall(), fx, HW - 0.25, (L / 2 + zs) / 2));
  g.add(box(0.2, HW, zs - zc - 1.0, MAT.wall(), fx, HW / 2, zs - (zs - zc - 1.0) / 2));       // office front wall beside its door
  g.add(box(0.06, 2.1, 0.95, mat("door", { color: "#6b4426", roughness: 0.7 }), fx + 0.08, 1.05, zc + 0.5));
  g.add(box(0.2, 0.9, 1, MAT.wall(), fx, HW - 0.45, zc + 0.5));
  const coldOpen = [-6.4, -3.2];                                               // door opening in the cold room front
  g.add(box(0.2, HW, coldOpen[0] + L / 2, MAT.wall(), fx, HW / 2, (-L / 2 + coldOpen[0]) / 2));
  g.add(box(0.2, HW, zc - coldOpen[1], MAT.wall(), fx, HW / 2, (coldOpen[1] + zc) / 2));
  g.add(box(0.2, HW - 2.3, coldOpen[1] - coldOpen[0], MAT.wall(), fx, 2.3 + (HW - 2.3) / 2, (coldOpen[0] + coldOpen[1]) / 2));
  const cd = new THREE.Group(); cd.position.set(fx + 0.1, 0, coldOpen[0]); cd.rotation.y = 1.65; g.add(cd);   // door swung open
  cd.add(box(0.14, 2.25, coldOpen[1] - coldOpen[0], MAT.coldDoor(), 0, 1.13, (coldOpen[1] - coldOpen[0]) / 2));
  cd.add(box(0.05, 0.5, 0.06, MAT.metal(), 0.1, 1.1, (coldOpen[1] - coldOpen[0]) - 0.2));
  // cold room lining and the cooling unit on the end wall
  g.add(box(0.05, HW - 0.05, -zc - 0.3 + L / 2 - 0.3 + 0.3, MAT.coldDoor(), -D / 2 + 0.13, HW / 2, (zc - L / 2) / 2));
  g.add(box(0.9, 0.6, 0.3, MAT.coldDoor(), -1.6, 2.2, -L / 2 - 0.27), box(0.6, 0.5, 0.35, mat("acf", { color: "#7d8589", roughness: 0.5 }), 1.2, 0.5, -L / 2 - 0.3));
  g.add(box(D, 0.04, L, MAT.wallIn(), 0, HW - 0.02, 0));                         // ceiling
  // roof: mono-pitch sheet with a front overhang
  const roof = box(D + 2.6, 0.1, L + 1.2, MAT.roof(), 0.6, HW + 0.45, 0); roof.rotation.z = 0.12; g.add(roof);
  for (let k = -6; k <= 6; k++) g.add(box(D + 2.6, 0.03, 0.06, MAT.roof(), 0.6, HW + 0.52 - 0.0, k));
  // signs
  const s1 = sign("Tool store", 2.6, 0.42, "#2f6b3b", "#ffffff"); s1.position.set(fx + 0.12, HW - 0.25, (L / 2 + zs) / 2); s1.rotation.y = Math.PI / 2; g.add(s1);
  const s2 = sign("Cold room", 2.2, 0.42, "#ffffff", "#1d3f6e"); s2.position.set(fx + 0.12, HW - 0.3, (coldOpen[0] + coldOpen[1]) / 2); s2.rotation.y = Math.PI / 2; g.add(s2);
  const s3 = sign("Office", 1.2, 0.32, "#efe6cf", "#333333"); s3.position.set(fx + 0.12, 2.5, -0.6); s3.rotation.y = Math.PI / 2; g.add(s3);
  // tool store: two shelf units along the back wall and a rack on the end wall
  const spots = {};
  [[0.9], [1.65]].forEach(([y]) => g.add(box(0.7, 0.05, 5.0, MAT.shelf(), -D / 2 + 0.45, y, 4.25)));
  [2.0, 4.25, 6.5].forEach(z => g.add(box(0.06, 1.75, 0.06, MAT.shelf(), -D / 2 + 0.75, 0.87, z), box(0.06, 1.75, 0.06, MAT.shelf(), -D / 2 + 0.15, 0.87, z)));
  g.add(box(0.05, 1.2, 2.2, MAT.shelf(), -D / 2 + 0.13, 1.6, 4.25));
  const W = (x, y, z) => new THREE.Vector3(FARM.x + x, by + y, FARM.z + z);
  Object.assign(spots, {
    tape: W(-2.95, 0.93, 2.6), pegs: W(-2.95, 0.93, 3.9), reel: W(-2.95, 0.93, 5.3), watering: W(-2.95, 0.93, 6.4),
    hat: W(-2.95, 1.68, 2.7), cutlass: W(-2.95, 1.68, 4.2), sprayer: W(-2.6, 0.05, 6.4), hoe: W(-1.0, 0.05, 6.75), stakes: W(-2.4, 0.05, 2.1),
    barrow: W(fx + 1.4, -0.1, 8.6) });
  // cold room: metal shelving, 3 levels, along the back wall
  const coldShelves = [];
  [0.45, 1.1, 1.75].forEach(y => { g.add(box(0.6, 0.04, 4.2, MAT.metal(), -D / 2 + 0.55, y, (zc - L / 2) / 2));
    for (let k = 0; k < 10; k++) coldShelves.push(W(-D / 2 + 0.55, y + 0.02, -6.55 + k * 0.45)); });
  [-6.8, -4.6, -2.4].forEach(z => g.add(box(0.04, 1.9, 0.04, MAT.metal(), -D / 2 + 0.85, 0.95, z), box(0.04, 1.9, 0.04, MAT.metal(), -D / 2 + 0.25, 0.95, z)));
  // a temperature and humidity display beside the cold room door
  const dispC = document.createElement("canvas"); dispC.width = 256; dispC.height = 128; const dispT = new THREE.CanvasTexture(dispC); dispT.colorSpace = THREE.SRGBColorSpace;
  const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.25), new THREE.MeshBasicMaterial({ map: dispT })); disp.position.set(fx + 0.12, 1.55, coldOpen[1] + 0.45); disp.rotation.y = Math.PI / 2; g.add(disp);
  function setDisplay(t, rh) { const x = dispC.getContext("2d"); x.fillStyle = "#111"; x.fillRect(0, 0, 256, 128); x.fillStyle = "#7CFC9A"; x.font = "700 46px monospace"; x.textAlign = "center";
    x.fillText(t + " °C", 128, 56); x.font = "600 34px monospace"; x.fillText(rh + "% RH", 128, 104); dispT.needsUpdate = true; }
  setDisplay(27, 78);
  // drying floor in front of the cold room and office: concrete slab with four tarpaulins
  const slab = box(6, 0.12, 8, mat("slab", { color: "#c9c5bb", roughness: 0.95 }), fx + 4.5, -0.2, -2.8); g.add(slab);
  const tarps = [], heaps = [];
  [[fx + 3.0, -5.0], [fx + 6.0, -5.0], [fx + 3.0, -1.0], [fx + 6.0, -1.0]].forEach(([x, z], i) => {
    const t = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 3.2), MAT.tarp()); t.rotation.x = -Math.PI / 2; t.position.set(x, -0.13, z); t.receiveShadow = true; g.add(t); tarps.push(W(x, -0.12, z));
    const hg = new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2); const hm = new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ color: "#e3b13c", roughness: 0.85 }));
    hm.scale.set(0.95, 0.16, 1.3); hm.position.set(x, -0.13, z); hm.castShadow = true; hm.receiveShadow = true; hm.visible = false; g.add(hm); heaps.push(hm);
    const lab = sign("Block " + (i + 1), 0.7, 0.22, "#ffffff", "#222222"); lab.position.set(x + 1.05, 0.25, z + 1.4); lab.rotation.y = Math.PI / 2; g.add(lab); const post = box(0.03, 0.3, 0.03, MAT.shelf(), x + 1.0, 0.0, z + 1.4); g.add(post); });
  const l1 = new THREE.PointLight("#fff1d6", 9, 9, 1.6); l1.position.set(0.5, 2.6, 4.25); g.add(l1);
  const l2 = new THREE.PointLight("#e8f2ff", 7, 8, 1.6); l2.position.set(0.5, 2.5, -4.5); g.add(l2);
  g.traverse(o => { if (o.isMesh) { o.castShadow = o.castShadow && tier.shadows; } });
  scene.add(g);
  return { group: g, spots, coldShelves, tarps, heaps, setDisplay, at: W,
    shots: {
      store: [[FARM.x + 9.0, by + 1.8, FARM.z + 4.4], [FARM.x - 1.8, by + 1.05, FARM.z + 4.3]],
      dry: [[FARM.x + 14.5, by + 6.0, FARM.z - 1.0], [FARM.x + 8.0, by + 0.0, FARM.z - 3.0]],
      cold: [[FARM.x + 7.5, by + 1.7, FARM.z - 4.8], [FARM.x - 2.5, by + 0.9, FARM.z - 4.8]] } };
}

// ---------------------------------------------------------------- items for the store and the cold room
const m2 = (k, o) => mat("i_" + k, o);
function mesh(g, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; return o; }
export function itemModel(id) {
  const g = new THREE.Group(), wood = m2("wood", { color: "#a8743f", roughness: 0.8 }), steel = m2("steel", { color: "#c4cbd1", roughness: 0.35, metalness: 0.8 });
  if (id === "hoe") { const s = mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.3, 8), wood, 0, 0.65, 0); g.add(s);
    g.add(mesh(new THREE.BoxGeometry(0.2, 0.14, 0.012), steel, 0.08, 0.06, 0)); g.rotation.z = 0.22; }
  else if (id === "cutlass") { const blade = new THREE.Shape(); blade.moveTo(0, 0); blade.lineTo(0.48, 0.0); blade.quadraticCurveTo(0.58, 0.03, 0.5, 0.07); blade.lineTo(0, 0.045);
    g.add(mesh(new THREE.ExtrudeGeometry(blade, { depth: 0.004, bevelEnabled: false }), steel)); g.add(mesh(new THREE.BoxGeometry(0.14, 0.035, 0.03), m2("blk", { color: "#2a2a2a" }), -0.07, 0.022, 0.002)); g.rotation.x = -Math.PI / 2; }
  else if (id === "sprayer") { const tank = mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.5, 16), m2("spr", { color: "#e8e3d6", roughness: 0.5 }), 0, 0.25, 0); g.add(tank);
    g.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 12), m2("cap", { color: "#c0392b" }), 0, 0.53, 0));
    const lance = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.7, 6), steel, 0.22, 0.4, 0); lance.rotation.z = 0.35; g.add(lance); }
  else if (id === "watering") { g.add(mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.24, 16), m2("wc", { color: "#4d8b3e", roughness: 0.5 }), 0, 0.12, 0));
    const sp = mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.3, 8), m2("wc", {}), 0.17, 0.2, 0); sp.rotation.z = -1.0; g.add(sp);
    const hd = mesh(new THREE.TorusGeometry(0.08, 0.012, 6, 16, Math.PI), m2("wc", {}), 0, 0.24, 0); g.add(hd); }
  else if (id === "barrow") { const tray = new THREE.CylinderGeometry(0.42, 0.3, 0.3, 4, 1, true); tray.rotateY(Math.PI / 4); const t = mesh(tray, m2("bar", { color: "#2f6b3b", roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide }), 0, 0.55, 0); t.scale.set(1.5, 1, 1); g.add(t);
    g.add(mesh(new THREE.BoxGeometry(0.85, 0.02, 0.55), m2("bar", {}), 0, 0.41, 0));
    const wh = new THREE.CylinderGeometry(0.2, 0.2, 0.08, 16); wh.rotateX(Math.PI / 2); g.add(mesh(wh, m2("tyre", { color: "#1d1d1d" }), 0.75, 0.2, 0));
    [-0.22, 0.22].forEach(z => { const hnd = mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.2, 6), steel, -0.2, 0.5, z); hnd.rotation.z = Math.PI / 2 - 0.25; g.add(hnd);
      g.add(mesh(new THREE.BoxGeometry(0.03, 0.4, 0.03), steel, -0.2, 0.2, z)); }); }
  else if (id === "seedbag") { const b = new THREE.CylinderGeometry(0.08, 0.1, 0.26, 10); const s = mesh(b, MAT.sack(), 0, 0.13, 0); s.scale.set(1, 1, 0.75); g.add(s);
    g.add(mesh(new THREE.CylinderGeometry(0.03, 0.08, 0.06, 10), MAT.sack(), 0, 0.29, 0)); g.add(mesh(new THREE.BoxGeometry(0.07, 0.045, 0.004), m2("tag", { color: "#ffffff" }), 0, 0.17, 0.077)); }
  else if (id === "meter") { g.add(mesh(new THREE.BoxGeometry(0.1, 0.17, 0.05), m2("mt", { color: "#f2c230", roughness: 0.5 }), 0, 0.1, 0));
    g.add(mesh(new THREE.BoxGeometry(0.075, 0.04, 0.004), m2("lcd", { color: "#c8dccb", roughness: 0.3 }), 0, 0.15, 0.027));
    g.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 16), m2("mt2", { color: "#333" }), 0, 0.2, 0)); }
  return g;
}
