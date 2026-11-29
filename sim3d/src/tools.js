// BreedLab 3D tools and machines, modelled in code (original art).
// Copyright (c) 2026 Benjamin Narh-Madey. All rights reserved.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const mats = {};
function mat(key, opts) { return mats[key] || (mats[key] = new THREE.MeshStandardMaterial(opts)); }
export const M = {
  wood: () => mat("wood", { color: "#c08a52", roughness: 0.8 }),
  darkwood: () => mat("dw", { color: "#7a4e25", roughness: 0.85 }),
  orange: () => mat("or", { color: "#f05a28", roughness: 0.6 }),
  blue: () => mat("bl", { color: "#1f77b4", roughness: 0.6 }),
  yellow: () => mat("ye", { color: "#f2c230", roughness: 0.45 }),
  black: () => mat("bk", { color: "#232323", roughness: 0.6 }),
  steel: () => mat("st", { color: "#c4cbd1", roughness: 0.3, metalness: 0.85 }),
  white: () => mat("wh", { color: "#f4efe1", roughness: 0.8 }),
  red: () => mat("rd", { color: "#c7372a", roughness: 0.45, metalness: 0.1 }),
  straw: () => mat("sw", { color: "#e2c06d", roughness: 0.9 }),
  glass: () => mat("gl", { color: "#bcd7e6", roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.55 }),
  tyre: () => mat("ty", { color: "#1d1d1d", roughness: 0.95 }),
};
function mesh(g, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; }

// ---------------------------------------------------------------- small field items
export function pegModel(flag) {
  const g = new THREE.Group();
  const shaft = new THREE.CylinderGeometry(0.035, 0.03, 0.5, 6); shaft.translate(0, 0.2, 0);
  const tip = new THREE.ConeGeometry(0.03, 0.08, 6); tip.rotateX(Math.PI); tip.translate(0, -0.08, 0);
  g.add(mesh(shaft, M.wood()), mesh(tip, M.wood()), mesh(new THREE.BoxGeometry(0.08, 0.07, 0.08), flag === "blue" ? M.blue() : M.orange(), 0, 0.42, 0));
  return g;
}
export function labelTexture(text, bg, fg) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 160; const x = c.getContext("2d");
  x.fillStyle = bg; x.fillRect(0, 0, 256, 160); x.strokeStyle = "#2a1d10"; x.lineWidth = 10; x.strokeRect(5, 5, 246, 150);
  x.fillStyle = fg || "#1F2A24"; x.font = "800 " + (text.length > 2 ? 78 : 96) + "px Inter, system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, 128, 86);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const labelCache = {};
export function stakeModel(text, color) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.05, 1.1, 0.03), M.white(), 0, 0.45, 0));
  const key = text + color; const t = labelCache[key] || (labelCache[key] = labelTexture(text, color));
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.32, 0.03), [M.white(), M.white(), M.white(), M.white(), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 })]);
  board.position.set(0, 1.05, 0.02); board.castShadow = true; g.add(board);
  return g;
}

// ---------------------------------------------------------------- tools on the tray (scaled up when held)
export function toolModel(id) {
  const g = new THREE.Group();
  if (id === "tape") {
    const caseG = new THREE.CylinderGeometry(0.11, 0.11, 0.06, 28); caseG.rotateX(Math.PI / 2);
    g.add(mesh(caseG, M.yellow(), 0, 0.12, 0));
    const hub = new THREE.CylinderGeometry(0.06, 0.06, 0.065, 20); hub.rotateX(Math.PI / 2); g.add(mesh(hub, M.black(), 0, 0.12, 0));
    const crank = new THREE.BoxGeometry(0.015, 0.07, 0.015); const ck = mesh(crank, M.black(), 0.025, 0.145, 0.04); ck.rotation.z = -0.8; g.add(ck);
    const tongue = mesh(new THREE.BoxGeometry(0.22, 0.004, 0.03), mat("tp", { color: "#f7e7a1", roughness: 0.5 }), 0.17, 0.02, 0); g.add(tongue);
    g.add(mesh(new THREE.BoxGeometry(0.01, 0.03, 0.035), M.steel(), 0.28, 0.03, 0));
  } else if (id === "pegs") {
    for (let k = 0; k < 6; k++) { const p = pegModel(); p.position.set(-0.12 + k * 0.05, 0.08, (k % 2) * 0.04); p.rotation.z = 0.08 * (k - 3); g.add(p); }
    const handle = mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.42, 8), M.darkwood(), 0.22, 0.2, 0.05); handle.rotation.z = 0.5; g.add(handle);
    const headG = new THREE.CylinderGeometry(0.06, 0.06, 0.16, 12); headG.rotateZ(Math.PI / 2);
    const head = mesh(headG, mat("mh", { color: "#6b6f73", roughness: 0.6, metalness: 0.4 }), 0.12, 0.38, 0.05); head.rotation.z = 0.5; g.add(head);
  } else if (id === "reel") {
    const disc = new THREE.CylinderGeometry(0.13, 0.13, 0.02, 24); disc.rotateX(Math.PI / 2);
    g.add(mesh(disc, M.wood(), 0, 0.15, -0.06), mesh(disc, M.wood(), 0, 0.15, 0.06));
    const core = new THREE.CylinderGeometry(0.1, 0.1, 0.11, 24); core.rotateX(Math.PI / 2); g.add(mesh(core, M.white(), 0, 0.15, 0));
    const rings = new THREE.TorusGeometry(0.1, 0.004, 4, 24);
    for (let k = -2; k <= 2; k++) { const r = mesh(rings, mat("sr", { color: "#d9d2bd" }), 0, 0.15, k * 0.02); g.add(r); }
    g.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 8), M.darkwood(), 0, 0.33, 0));
  } else if (id === "hat") {
    const pts = []; [[0, 0.24], [0.08, 0.235], [0.13, 0.2], [0.15, 0.12], [0.155, 0.06], [0.16, 0.05], [0.3, 0.035], [0.33, 0.02], [0.3, 0.015], [0.16, 0.03], [0, 0.03]].forEach(p => pts.push(new THREE.Vector2(p[0], p[1])));
    const hat = mesh(new THREE.LatheGeometry(pts, 28), M.straw()); g.add(hat);
    const band = mesh(new THREE.CylinderGeometry(0.153, 0.157, 0.04, 28, 1, true), mat("hb", { color: "#8a3b2b", side: THREE.DoubleSide }), 0, 0.08, 0); g.add(band);
    [[-0.04, 0.27, 0.2], [0.03, 0.28, -0.25]].forEach(([x, y, a]) => { const t = mesh(new THREE.BoxGeometry(0.07, 0.09, 0.004), M.white(), x, y, 0); t.rotation.z = a; g.add(t); });
  } else if (id === "stakes") {
    ["#F2C14E", "#E07A5F", "#81B29A", "#5B8DB8", "#E9ECEF"].forEach((c, k) => { const s = new THREE.Group();
      s.add(mesh(new THREE.BoxGeometry(0.025, 0.55, 0.02), M.white(), 0, 0.27, 0)); s.add(mesh(new THREE.BoxGeometry(0.12, 0.08, 0.02), mat("sk" + c, { color: c, roughness: 0.6 }), 0, 0.52, 0.01));
      s.position.set(-0.12 + k * 0.06, 0, (k % 2) * 0.03); s.rotation.z = 0.06 * (k - 2); g.add(s); });
  }
  return g;
}

// ---------------------------------------------------------------- tractor with disc plough
export function tractorModel() {
  const g = new THREE.Group(); const body = new THREE.Group(); g.add(body);
  body.add(mesh(new THREE.BoxGeometry(2.2, 0.9, 1.1), M.red(), 0.5, 1.15, 0));           // bonnet
  body.add(mesh(new THREE.BoxGeometry(0.35, 0.7, 1.0), mat("gr", { color: "#3a3a3a", roughness: 0.5 }), 1.68, 1.1, 0)); // grille
  body.add(mesh(new THREE.BoxGeometry(1.3, 0.35, 1.5), M.red(), -0.9, 0.95, 0));
  const cab = new THREE.Group(); cab.position.set(-0.85, 1.15, 0); body.add(cab);
  [[-0.55, -0.62], [-0.55, 0.62], [0.5, -0.62], [0.5, 0.62]].forEach(([x, z]) => cab.add(mesh(new THREE.BoxGeometry(0.07, 1.45, 0.07), M.black(), x, 0.72, z)));
  cab.add(mesh(new THREE.BoxGeometry(1.25, 1.35, 1.25), M.glass(), 0, 0.72, 0));
  cab.add(mesh(new THREE.BoxGeometry(1.45, 0.1, 1.5), M.red(), 0, 1.47, 0));
  body.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 8), M.black(), 1.1, 1.9, 0.35));  // exhaust
  const wheels = [];
  function wheel(x, z, r, w) { const wg = new THREE.Group(); wg.position.set(x, r, z);
    const t = new THREE.CylinderGeometry(r, r, w, 22); t.rotateX(Math.PI / 2); wg.add(mesh(t, M.tyre()));
    const hub = new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.02, 16); hub.rotateX(Math.PI / 2); wg.add(mesh(hub, mat("hy", { color: "#e8c547", roughness: 0.4, metalness: 0.2 })));
    for (let k = 0; k < 8; k++) { const lug = mesh(new THREE.BoxGeometry(0.12, 0.08, w + 0.01), M.tyre()); const a = k / 8 * Math.PI * 2; lug.position.set(Math.cos(a) * r, Math.sin(a) * r, 0); lug.rotation.z = a; wg.add(lug); }
    g.add(wg); wheels.push({ g: wg, r }); }
  wheel(-1.0, 0.92, 0.85, 0.5); wheel(-1.0, -0.92, 0.85, 0.5); wheel(1.25, 0.75, 0.45, 0.3); wheel(1.25, -0.75, 0.45, 0.3);
  // three-point hitch and a two-disc plough behind
  const pl = new THREE.Group(); pl.position.set(-2.4, 0, 0); g.add(pl);
  pl.add(mesh(new THREE.BoxGeometry(0.9, 0.12, 0.12), mat("pf", { color: "#3b6ea5", roughness: 0.5, metalness: 0.4 }), 0.35, 0.75, 0));
  pl.add(mesh(new THREE.BoxGeometry(0.12, 0.12, 1.5), mat("pf", {}), 0, 0.7, 0));
  [-0.45, 0.45].forEach(z => { const arm = mesh(new THREE.BoxGeometry(0.08, 0.6, 0.08), mat("pf", {}), 0, 0.4, z); pl.add(arm);
    const d = new THREE.CylinderGeometry(0.33, 0.33, 0.03, 20); d.rotateX(Math.PI / 2); const disc = mesh(d, M.steel(), -0.1, 0.25, z); disc.rotation.y = 0.5; disc.rotation.x = 0.25; pl.add(disc); });
  g.userData.wheels = wheels; g.userData.plough = pl;
  return g;
}

// ---------------------------------------------------------------- a field worker (simple stylised figure)
export function workerModel(shirt) {
  const g = new THREE.Group();
  const skin = mat("sk", { color: "#6b4430", roughness: 0.7 }), cloth = mat("sh" + shirt, { color: shirt, roughness: 0.8 }), trouser = mat("tr", { color: "#3d4a5c", roughness: 0.85 });
  const legG = new THREE.CapsuleGeometry(0.09, 0.7, 4, 8);
  const l1 = mesh(legG, trouser, -0.11, 0.45, 0), l2 = mesh(legG, trouser, 0.11, 0.45, 0); g.add(l1, l2);
  g.add(mesh(new THREE.CapsuleGeometry(0.2, 0.5, 4, 10), cloth, 0, 1.2, 0));
  const armG = new THREE.CapsuleGeometry(0.065, 0.55, 4, 8);
  const a1 = mesh(armG, cloth, -0.28, 1.2, 0), a2 = mesh(armG, cloth, 0.28, 1.2, 0); a1.rotation.z = 0.12; a2.rotation.z = -0.12; g.add(a1, a2);
  g.add(mesh(new THREE.SphereGeometry(0.14, 14, 10), skin, 0, 1.72, 0));
  const capG = new THREE.SphereGeometry(0.15, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2); g.add(mesh(capG, mat("cp", { color: "#2f6b3b" }), 0, 1.75, 0));
  g.add(mesh(new THREE.BoxGeometry(0.18, 0.02, 0.12), mat("cp", {}), 0, 1.76, 0.12));
  g.userData.limbs = { l1, l2, a1, a2 };
  return g;
}

// A maize plant 1 m tall, neutral colour so instance colours tint it: stalk, six leaves and a tassel.
export function maizeGeometry() {
  const parts = [], stalk = new THREE.CylinderGeometry(0.012, 0.02, 1, 5); stalk.translate(0, 0.5, 0); parts.push(stalk);
  for (let i = 0; i < 6; i++) { const leaf = new THREE.BoxGeometry(0.34 - i * 0.03, 0.004, 0.05);
    leaf.translate(0.16 - i * 0.012, 0, 0); leaf.rotateZ(-0.35 - i * 0.04); leaf.rotateY(i * 2.4); leaf.translate(0, 0.22 + i * 0.12, 0); parts.push(leaf); }
  const tassel = new THREE.ConeGeometry(0.03, 0.12, 4); tassel.translate(0, 1.04, 0); parts.push(tassel);
  const g = mergeGeometries(parts.map(p => p.toNonIndexed())); parts.forEach(p => p.dispose()); return g;
}
