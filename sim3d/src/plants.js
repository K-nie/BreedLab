// BreedLab 3D maize plants for the pollination simulation, modelled in code (original art).
// A detailed plant (stalk, arching leaves, tassel, ear shoot with silks, bags) for the plants the
// student works on, and one merged, vertex-coloured geometry for the instanced rows behind them.
// Copyright (c) 2026 Benjamin Narh-Madey. All rights reserved.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const C = { leaf: "#4f8a3a", leaf2: "#5e9a44", stalk: "#6f9a48", tassel: "#cdb56a", husk: "#8fb85a", silk: "#efe2b0", silkPink: "#d9a3a0" };
const matCache = {};
const std = (k, o) => matCache[k] || (matCache[k] = new THREE.MeshStandardMaterial(o));
export const PM = {
  leaf: () => std("leaf", { color: C.leaf, roughness: 0.75, side: THREE.DoubleSide }),
  stalk: () => std("stalk", { color: C.stalk, roughness: 0.7 }),
  tassel: () => std("tassel", { color: C.tassel, roughness: 0.8 }),
  husk: () => std("husk", { color: C.husk, roughness: 0.7 }),
  silk: () => std("silk", { color: C.silk, roughness: 0.9 }),
  glassine: () => std("glassine", { color: "#f6f3ea", roughness: 0.35, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
  kraft: () => std("kraft", { color: "#b98a52", roughness: 0.9, side: THREE.DoubleSide }),
  pollenBag: () => std("pbag", { color: "#c49a5a", roughness: 0.9, side: THREE.DoubleSide }),
  steel: () => std("steel", { color: "#c4cbd1", roughness: 0.3, metalness: 0.85 }),
  handle: () => std("handle", { color: "#2f5d3a", roughness: 0.6 }),
};
function mesh(g, m) { const o = new THREE.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; return o; }

// An arching strap leaf: rises at its base, then droops towards the tip.
export function leafGeometry(L, w, rise, droop) {
  const g = new THREE.PlaneGeometry(w, L, 2, 12), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = Math.min(1, Math.max(0, (p.getY(i) + L / 2) / L)), half = p.getX(i);
    const taper = (1 - Math.pow(t, 1.6) * 0.92) * Math.min(1, 0.45 + t * 4);
    p.setXYZ(i, L * t * 0.92, L * (rise * t - droop * t * t), half * taper + 0.02 * Math.sin(t * 9) * L * 0.1); }
  g.computeVertexNormals(); return g;
}

function tasselGeometry(male) {
  const parts = [], spike = new THREE.CylinderGeometry(0.004, 0.007, 0.34, 5); spike.translate(0, 0.17, 0); parts.push(spike);
  const n = male ? 9 : 6;
  for (let i = 0; i < n; i++) { const b = new THREE.CylinderGeometry(0.0025, 0.004, 0.2 + 0.04 * (i % 3), 4); b.translate(0, 0.1, 0);
    b.rotateZ(0.75 + 0.15 * (i % 2)); b.rotateY(i * 2.39); b.translate(0, 0.02 + i * 0.012, 0); parts.push(b); }
  return mergeGeometries(parts.map(x => x.toNonIndexed()));
}

// Silks: a brush of fine strands. 'out' strands hang loose (exposed silks); otherwise a short even brush.
function silkGeometry(out) {
  const parts = [], r = mulberry(7);
  for (let i = 0; i < 26; i++) { const len = out ? 0.08 + r() * 0.1 : 0.035 + r() * 0.015, s = new THREE.CylinderGeometry(0.0008, 0.0011, len, 3);
    s.translate(0, len / 2, 0); s.rotateZ((r() - 0.5) * (out ? 1.6 : 0.6)); s.rotateX((r() - 0.5) * (out ? 1.2 : 0.5)); if (out) s.rotateX(0.5);
    s.translate((r() - 0.5) * 0.008, 0, (r() - 0.5) * 0.008); parts.push(s); }
  return mergeGeometries(parts.map(x => x.toNonIndexed()));
}
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const LEAVES = [[0.25, 0.55, 0.06], [0.42, 0.7, 0.075], [0.6, 0.85, 0.085], [0.78, 0.92, 0.09], [0.96, 0.95, 0.09], [1.14, 0.9, 0.085], [1.32, 0.82, 0.08], [1.5, 0.7, 0.07], [1.66, 0.55, 0.06], [1.8, 0.4, 0.05]];

// Detailed plant. Returns the group and its parts so the simulation can show bags and animate.
export function plantModel(opts) {
  opts = opts || {}; const male = !!opts.male, r = mulberry(opts.seed || 3), H = male ? 2.05 : 1.95;
  const g = new THREE.Group(), parts = {};
  const stalk = mesh(new THREE.CylinderGeometry(0.011, 0.02, H, 7), PM.stalk()); stalk.position.y = H / 2; g.add(stalk);
  for (let k = 1; k < 9; k++) { const node = mesh(new THREE.TorusGeometry(0.017 - k * 0.0008, 0.003, 4, 10), PM.stalk()); node.rotation.x = Math.PI / 2; node.position.y = k * 0.21; g.add(node); }
  LEAVES.forEach(([y, L, w], i) => { const lf = mesh(leafGeometry(L, w, 0.5 + r() * 0.15, 0.62 + r() * 0.2), PM.leaf());
    lf.position.y = y * H / 1.95; lf.rotation.y = (i % 2 ? Math.PI : 0) + (r() - 0.5) * 0.7; g.add(lf); });
  // tassel
  const tassel = new THREE.Group(); tassel.position.y = H; g.add(tassel); parts.tassel = tassel;
  tassel.add(mesh(tasselGeometry(male), PM.tassel()));
  const tBag = mesh(bagGeometry(0.2, 0.44, 0.11), PM.kraft()); tBag.position.y = 0.2; tBag.visible = false; tassel.add(tBag); parts.tasselBag = tBag;
  // ear shoot in the axil at about 1 m, tilted towards the viewer (+z)
  const ear = new THREE.Group(); ear.position.set(0, male ? 0.92 : 1.0, 0.018); ear.rotation.x = 0.5; g.add(ear); parts.ear = ear;
  const husk = mesh(new THREE.CylinderGeometry(0.012, 0.032, 0.2, 9), PM.husk()); husk.position.y = 0.1; ear.add(husk); parts.husk = husk;
  const tip = mesh(new THREE.ConeGeometry(0.012, 0.05, 8), PM.husk()); tip.position.y = 0.225; ear.add(tip); parts.tip = tip;
  const silksOut = mesh(silkGeometry(true), PM.silk()); silksOut.position.y = 0.245; silksOut.visible = !!opts.silked; ear.add(silksOut); parts.silksOut = silksOut;
  const brush = mesh(silkGeometry(false), PM.silk()); brush.position.y = 0.2; brush.visible = false; ear.add(brush); parts.brush = brush;
  const sBag = mesh(bagGeometry(0.085, 0.27, 0.05), PM.glassine().clone()); sBag.position.y = 0.17; sBag.visible = false; ear.add(sBag); parts.shootBag = sBag;
  const pBag = mesh(bagGeometry(0.2, 0.4, 0.1), PM.kraft()); pBag.position.y = 0.14; pBag.visible = false; ear.add(pBag); parts.pollBag = pBag;
  // hit boxes (invisible) for the ear shoot and tassel
  const hb = (w, hh, d) => new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), new THREE.MeshBasicMaterial({ visible: false }));
  const earHit = hb(0.2, 0.38, 0.2); earHit.position.y = 0.14; ear.add(earHit); parts.earHit = earHit;
  const tHit = hb(0.36, 0.5, 0.36); tHit.position.y = 0.2; tassel.add(tHit); parts.tasselHit = tHit;
  g.userData.parts = parts; return g;
}

// A paper bag: an open-ended tube with a folded, closed top.
export function bagGeometry(w, hh, d) {
  const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 16, 6, true), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), t = y + 0.5, fold = t > 0.85 ? 1 - (t - 0.85) / 0.15 * 0.9 : 1;
    p.setXYZ(i, p.getX(i) * w * (0.96 + 0.04 * Math.sin(y * 9)), y * hh, p.getZ(i) * d * fold); }
  g.computeVertexNormals(); return g;
}

// One merged plant (vertex colours) for the instanced rows.
export function rowPlantGeometry(male) {
  const g = plantModel({ male, seed: male ? 11 : 5 }), parts = [], col = new THREE.Color();
  g.updateMatrixWorld(true);
  g.traverse(o => { if (!o.isMesh || !o.visible || o.material.visible === false) return; let geo = o.geometry.clone().applyMatrix4(o.matrixWorld); if (geo.index) geo = geo.toNonIndexed();
    ["uv", "uv1", "uv2"].forEach(a => geo.deleteAttribute(a)); col.set(o.material.color); col.offsetHSL(0, 0, -0.03);
    const n = geo.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
    geo.setAttribute("color", new THREE.BufferAttribute(c, 3)); parts.push(geo); });
  return mergeGeometries(parts);
}

// An ear of maize for the harvest view: cob and kernels, kernel colours from a list (one per kernel).
export function earModel(colours, rows, perRow) {
  const g = new THREE.Group(), L = 0.19, R = 0.024;
  const cob = mesh(new THREE.CylinderGeometry(R * 0.72, R * 0.8, L, 14), std("cob", { color: "#d9c7a0", roughness: 0.9 })); cob.rotation.z = Math.PI / 2; g.add(cob);
  const kg = new THREE.SphereGeometry(1, 7, 5), km = new THREE.MeshStandardMaterial({ roughness: 0.35 }), inst = new THREE.InstancedMesh(kg, km, rows * perRow);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), cc = new THREE.Color(); let k = 0;
  for (let a = 0; a < rows; a++) for (let b = 0; b < perRow; b++) { const t = (b + 0.5) / perRow, x = -L / 2 + t * L, taper = 1 - 0.35 * Math.pow(Math.abs(t - 0.45) * 1.8, 2.2);
    const ang = (a + (b % 2) * 0.5) / rows * Math.PI * 2, rr = R * taper;
    e.set(ang, 0, 0); q.setFromEuler(e); m.compose(new THREE.Vector3(x, Math.cos(ang) * rr, Math.sin(ang) * rr), q, new THREE.Vector3(L / perRow * 0.55, 0.0042 * taper + 0.001, 0.0052 * taper + 0.001));
    inst.setMatrixAt(k, m); cc.set(colours[k % colours.length]); inst.setColorAt(k, cc); k++; }
  inst.castShadow = true; g.add(inst); return g;
}

// Tools for the tray.
export function shootBagModel() { const g = new THREE.Group(); g.add(mesh(bagGeometry(0.085, 0.27, 0.05), PM.glassine())); return g; }
export function tasselBagModel(pollen) { const g = new THREE.Group(); g.add(mesh(bagGeometry(0.2, 0.44, 0.11), pollen ? PM.pollenBag() : PM.kraft()));
  if (pollen) { const d = mesh(new THREE.SphereGeometry(0.05, 10, 6), std("pollen", { color: "#f3cf3a", roughness: 0.9, emissive: "#5a4200", emissiveIntensity: 0.3 })); d.scale.set(1.4, 0.5, 0.8); d.position.y = -0.17; g.add(d); }
  return g; }
export function knifeModel() { const g = new THREE.Group();
  const blade = new THREE.Shape(); blade.moveTo(0, 0); blade.lineTo(0.13, 0.004); blade.quadraticCurveTo(0.15, 0.012, 0.14, 0.022); blade.lineTo(0, 0.024); blade.lineTo(0, 0);
  const bg = new THREE.ExtrudeGeometry(blade, { depth: 0.003, bevelEnabled: false }); const b = mesh(bg, PM.steel()); b.position.set(0.0, -0.012, -0.0015); g.add(b);
  const hd = mesh(new THREE.BoxGeometry(0.1, 0.028, 0.018), PM.handle()); hd.position.x = -0.05; g.add(hd); g.rotation.z = 0.6; return g; }
