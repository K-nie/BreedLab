/* Three-point-linkage implements for the station tractor: disc plough, disc harrow, rotavator,
 * ridger, boom sprayer and slasher. Each is modelled in code from its real parts (headstock, frame,
 * dished discs of real thickness, bearings, scrapers, gearboxes, PTO shafts) and works the way the
 * real one does: discs roll on their own axles and throw soil, the rotavator rotor is driven by the
 * PTO, the ridger draws ridges, the sprayer unfolds its booms and sprays, the slasher cuts grass.
 * Local frame of every implement: origin on the ground under the lower-link pins, +z towards the
 * tractor, +x to the tractor's left, y up.
 * Copyright (c) 2026 Benjamin Narh-Madey. All rights reserved. */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { terrainH } from "./ground.js";

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// soil clods and grass clippings: small solid bits that fly, land on the ground and settle in
export class Bits {
  constructor(scene, n = 220) {
    const geo = new THREE.DodecahedronGeometry(1, 0);
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), n);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.castShadow = true; this.mesh.frustumCulled = false; scene.add(this.mesh);
    this.p = Array.from({ length: n }, () => ({ on: false, pos: new THREE.Vector3(), v: new THREE.Vector3(), s: 0.05, flat: 1, rest: 0, rot: new THREE.Euler(), spin: 0 }));
    this.i = 0; this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.sc = new THREE.Vector3(); this.c = new THREE.Color();
    for (let k = 0; k < n; k++) { this.mesh.setMatrixAt(k, this.m.makeScale(0, 0, 0)); this.mesh.setColorAt(k, this.c.set(0x5a4030)); }
  }
  emit(pos, vel, size, color, flat = 1) { const b = this.p[this.i]; this.mesh.setColorAt(this.i, this.c.set(color).offsetHSL(0, 0, (Math.random() - 0.5) * 0.08)); this.mesh.instanceColor.needsUpdate = true;
    this.i = (this.i + 1) % this.p.length; b.on = true; b.pos.copy(pos); b.v.copy(vel); b.s = size; b.flat = flat; b.rest = 0; b.rot.set(Math.random() * 6, Math.random() * 6, 0); b.spin = (Math.random() - 0.5) * 12; }
  update(dt) { let k = 0; for (const b of this.p) { if (b.on) {
      const g = terrainH(b.pos.x, b.pos.z) + 0.1;
      if (b.rest === 0) { b.v.y -= 9.8 * dt * (b.flat < 1 ? 0.35 : 1); if (b.flat < 1) b.v.multiplyScalar(1 - dt * 1.5); b.pos.addScaledVector(b.v, dt); b.rot.x += b.spin * dt; b.rot.z += b.spin * 0.7 * dt;
        if (b.pos.y < g) { b.pos.y = g; b.rest = 0.0001; } }
      else { b.rest += dt; if (b.rest > 2.5) b.pos.y -= dt * 0.05; if (b.rest > 4) b.on = false; }
      const s = b.on ? b.s * (b.rest > 2.5 ? Math.max(0, 1 - (b.rest - 2.5) / 1.5) : 1) : 0;
      this.m.compose(b.pos, this.q.setFromEuler(b.rot), this.sc.set(s, s * b.flat, s * (b.flat < 1 ? 1.6 : 0.8))); this.mesh.setMatrixAt(k, this.m); }
      else if (b.wasOn !== false) this.mesh.setMatrixAt(k, this.m.makeScale(0, 0, 0));
      b.wasOn = b.on; k++; }
    this.mesh.instanceMatrix.needsUpdate = true; }
}

export function buildImplements(kit) {
  const { iron, rubber, black, chrome, normalMap, tyreGeo } = kit;
  const paint = new THREE.MeshStandardMaterial({ color: 0x2d5ea8, roughness: 0.5, metalness: 0.4, normalMap }); paint.normalScale.set(0.4, 0.4);
  const orange = new THREE.MeshStandardMaterial({ color: 0xd9741e, roughness: 0.5, metalness: 0.35, normalMap }); orange.normalScale.set(0.4, 0.4);
  const steelBright = new THREE.MeshStandardMaterial({ color: 0xc4c1ba, roughness: 0.26, metalness: 1 });
  const steelBack = new THREE.MeshStandardMaterial({ color: 0x4a3f37, roughness: 0.68, metalness: 0.55, normalMap }); steelBack.normalScale.set(0.6, 0.6);
  const zinc = new THREE.MeshStandardMaterial({ color: 0x9fa3a6, roughness: 0.45, metalness: 0.9 });
  const poly = new THREE.MeshStandardMaterial({ color: 0xece9e0, roughness: 0.55, metalness: 0.0, transparent: true, opacity: 0.97 });
  const hoseM = new THREE.MeshStandardMaterial({ color: 0x1d1d1f, roughness: 0.7 });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xe0b22a, roughness: 0.5, metalness: 0.2 });
  const add = (geo, mat, x, y, z, p) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; p.add(m); return m; };
  // a square tube or plate between two points
  const bar = (a, b, w, h, mat, p) => { const d = b.clone().sub(a), L = d.length(); const m = add(new THREE.BoxGeometry(w, h, L), mat, 0, 0, 0, p);
    m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(Z, d.normalize()); return m; };
  const rod = (a, b, r, mat, p, seg = 10) => { const d = b.clone().sub(a), L = d.length(); const m = add(new THREE.CylinderGeometry(r, r, L, seg), mat, 0, 0, 0, p);
    m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(Y, d.normalize()); return m; };
  const bolt = (x, y, z, p, axis = "x") => { const b = add(new THREE.CylinderGeometry(0.011, 0.011, 0.03, 6), zinc, x, y, z, p); if (axis === "x") b.rotation.z = Math.PI / 2; else if (axis === "z") b.rotation.x = Math.PI / 2; return b; };

  // a dished disc with real thickness: polished working face, darker back, bevelled edge, optional notches.
  // The disc axis is local +x and the concave face looks along +x.
  const discCache = {};
  function discGeos(R, notches) { const key = R + ":" + notches; if (discCache[key]) return discCache[key];
    const d = R * 0.19, th = 0.007, N = 14, top = [], bot = [];
    for (let i = N; i >= 0; i--) { const t = i / N; top.push(new THREE.Vector2(Math.max(0.002, t * R), d * t * t)); }
    for (let i = 0; i <= N; i++) { const t = i / N; bot.push(new THREE.Vector2(Math.max(0.002, t * R * 0.995), d * t * t - th)); }
    const edge = new THREE.Vector2(R + 0.004, d - th * 0.6); top.unshift(edge.clone()); bot.push(edge.clone());
    const mk = prof => { const g = new THREE.LatheGeometry(prof, 40);
      if (notches) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z); if (r < R * 0.7) continue;
        const a = Math.atan2(z, x), n = Math.pow(Math.max(0, Math.cos(a * notches)), 6), k = Math.min(1, (r - R * 0.7) / (R * 0.3)); const nr = r - n * k * R * 0.11; p.setX(i, x / r * nr); p.setZ(i, z / r * nr); } }
      g.rotateZ(-Math.PI / 2); return g; };
    return (discCache[key] = { face: mk(top), back: mk(bot), d }); }
  function disc(R, p, notches = 0) { const G = discGeos(R, notches), g = new THREE.Group(); p.add(g);
    add(G.face, steelBright, 0, 0, 0, g); add(G.back, steelBack, 0, 0, 0, g);
    const hub = add(new THREE.CylinderGeometry(0.075, 0.085, 0.05, 20), iron, -0.032, 0, 0, g); hub.rotation.z = Math.PI / 2;
    for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; bolt(0.004, Math.cos(a) * 0.055, Math.sin(a) * 0.055, g); }
    const nut = add(new THREE.CylinderGeometry(0.028, 0.028, 0.025, 6), zinc, 0.01, 0, 0, g); nut.rotation.z = Math.PI / 2;
    return g; }
  // lower-link pins, top-link mast and a parking stand that folds up once hitched
  function headstock(g, mat, w = 0.72, h = 0.45, standAt = [0.42, -0.25]) {
    for (const s of [-1, 1]) { add(new THREE.BoxGeometry(0.016, 0.16, 0.13), mat, s * (w / 2 - 0.03), 0.55, 0, g); add(new THREE.BoxGeometry(0.016, 0.16, 0.13), mat, s * (w / 2 - 0.09), 0.55, 0, g);
      const pin = add(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 12), chrome, s * (w / 2 + 0.01), 0.55, 0, g); pin.rotation.z = Math.PI / 2;
      const lp = add(new THREE.TorusGeometry(0.028, 0.005, 6, 14), zinc, s * (w / 2 + 0.08), 0.55, 0, g); lp.rotation.y = Math.PI / 2; }
    add(new THREE.BoxGeometry(w - 0.06, 0.1, 0.1), mat, 0, 0.55, -0.04, g);
    for (const s of [-1, 1]) bar(V(s * 0.2, 0.55, -0.02), V(s * 0.04, 0.55 + h, -0.02), 0.07, 0.016, mat, g).rotation.z += 0;
    for (const s of [-1, 1]) bar(V(s * 0.2, 0.55, -0.06), V(s * 0.04, 0.55 + h - 0.03, -0.3), 0.05, 0.05, mat, g);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.014, 0.12, 0.1), mat, s * 0.045, 0.55 + h, -0.02, g);
    const tp = add(new THREE.CylinderGeometry(0.019, 0.019, 0.14, 10), chrome, 0, 0.55 + h, 0, g); tp.rotation.z = Math.PI / 2;
    const st = new THREE.Group(); st.position.set(standAt[0], 0.5, standAt[1]); g.add(st);
    add(new THREE.BoxGeometry(0.05, 0.5, 0.05), mat, 0, -0.25, 0, st); add(new THREE.BoxGeometry(0.16, 0.012, 0.16), mat, 0, -0.495, 0, st);
    const sp = add(new THREE.CylinderGeometry(0.009, 0.009, 0.1, 6), zinc, 0, -0.06, 0, st); sp.rotation.z = Math.PI / 2;
    return { stand: st, topPin: V(0, 0.55 + h, 0) }; }
  function base(id, name, extra) { const g = new THREE.Group(); g.name = id;
    return Object.assign({ id, name, g, spin: [], pto: false, width: 1, depth: 0, ch: null, offset: -1.2, len: 2, speed: 2.4, load: 0.5, topPin: V(0, 1.0, 0), stand: null, ptoIn: null, update: null }, extra, { g }); }
  // telescopic PTO shaft: guarded tube from the tractor's PTO stub to the implement gearbox
  function ptoShaft(I, input) { const s = new THREE.Group(); I.g.add(s); const guard = new THREE.MeshStandardMaterial({ color: 0xe0b22a, roughness: 0.45 });
    const outer = add(new THREE.CylinderGeometry(0.045, 0.045, 1, 12, 1, true), guard, 0, 0.5, 0, s); outer.material.side = THREE.DoubleSide; const inner = add(new THREE.CylinderGeometry(0.03, 0.03, 1, 10), iron, 0, 0.5, 0, s);
    const yk = [0, 1].map(e => { const y = add(new THREE.TorusGeometry(0.035, 0.012, 6, 12, Math.PI), iron, 0, e, 0, s); return y; });
    I.ptoIn = input; I.ptoShaft = { s, outer, inner, yk }; }

  // ---------------- disc plough: three 26-inch discs on tilted standards, rear furrow wheel
  function plough() { const I = base("plough", "disc plough", { width: 1.05, depth: 0.24, ch: 0, offset: -1.05, len: 2.4, speed: 1.7, load: 0.9 }), g = I.g;
    const hs = headstock(g, paint, 0.72, 0.5, [0.45, -0.25]); I.stand = hs.stand; I.topPin = hs.topPin;
    const A = V(0.48, 0.66, -0.12), B = V(-0.62, 0.66, -1.95); bar(A, B, 0.12, 0.12, paint, g);
    bar(V(0.32, 0.55, -0.05), V(0.38, 0.66, -0.25), 0.1, 0.1, paint, g); bar(V(-0.3, 0.55, -0.05), V(0.05, 0.66, -0.75), 0.1, 0.1, paint, g);
    bar(V(0, 1.0, -0.02), V(-0.1, 0.72, -0.85), 0.06, 0.06, paint, g);
    const lerp = t => A.clone().lerp(B, t), dir = V(-0.62, 0.34, 0.71).normalize();
    I.discs = [];
    [0.18, 0.48, 0.78].forEach((t, k) => { const top = lerp(t), hub = top.clone().add(V(0.06, -0.33, 0.05));
      bar(top.clone().add(V(0, -0.05, 0)), top.clone().add(V(0.02, -0.2, 0.02)), 0.09, 0.09, paint, g);
      bar(top.clone().add(V(0.02, -0.2, 0.02)), hub.clone().add(dir.clone().multiplyScalar(-0.09)), 0.075, 0.075, paint, g);
      for (let b = 0; b < 2; b++) bolt(top.x + (b ? 0.07 : -0.07), top.y + 0.065, top.z, g, "y");
      const o = new THREE.Group(); o.position.copy(hub); o.quaternion.setFromUnitVectors(X, dir); g.add(o);
      const brg = add(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 16), iron, -0.1, 0, 0, o); brg.rotation.z = Math.PI / 2;
      add(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 8), zinc, -0.1, 0.07, 0, o);
      const sp = new THREE.Group(); o.add(sp); disc(0.33, sp); I.spin.push({ o: sp, r: 0.33, k: 0.55 });
      // scraper on an arm, riding just off the concave face
      const arm = bar(V(-0.1, 0.04, 0.0), V(0.12, 0.2, 0.12), 0.025, 0.012, iron, o);
      const scr = add(new THREE.BoxGeometry(0.012, 0.22, 0.06), steelBright, 0.105, 0.17, 0.12, o); scr.rotation.x = 0.6;
      I.discs.push(o); });
    // rear furrow wheel: angled steel wheel on a sprung crank
    const cr = V(-0.6, 0.66, -1.95); bar(cr, V(-0.75, 0.42, -2.2), 0.07, 0.07, paint, g);
    const coil = new THREE.CatmullRomCurve3(Array.from({ length: 60 }, (_, i) => { const a = i / 59 * Math.PI * 14; return V(-0.62 + Math.cos(a) * 0.04, 0.75 + i / 59 * 0.28, -1.95 + Math.sin(a) * 0.04); }));
    add(new THREE.TubeGeometry(coil, 200, 0.008, 6), yellow, 0, 0, 0, g); rod(V(-0.62, 0.66, -1.95), V(-0.62, 1.1, -1.95), 0.012, zinc, g);
    const fw = new THREE.Group(); fw.position.set(-0.8, 0.3, -2.25); fw.rotation.set(0, 0.35, -0.3); g.add(fw);
    const wsp = new THREE.Group(); fw.add(wsp); const rimG = new THREE.CylinderGeometry(0.3, 0.3, 0.09, 30, 1, true); rimG.rotateZ(Math.PI / 2);
    const wr = add(rimG, iron, 0, 0, 0, wsp); wr.material = iron.clone(); wr.material.side = THREE.DoubleSide;
    const fl = add(new THREE.TorusGeometry(0.32, 0.018, 8, 30), steelBright, 0.04, 0, 0, wsp); fl.rotation.y = Math.PI / 2;
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; rod(V(0, 0, 0), V(0, Math.cos(a) * 0.29, Math.sin(a) * 0.29), 0.012, iron, wsp); }
    const wh = add(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 12), iron, 0, 0, 0, wsp); wh.rotation.z = Math.PI / 2;
    I.spin.push({ o: wsp, r: 0.3, k: 1 });
    I.throwAt = I.discs.map(o => o.position); I.throwDir = V(-1, 0.6, 0.2);
    return I; }

  // ---------------- tandem disc harrow: four half-gangs of discs on square gang bolts with spools
  function harrow() { const I = base("harrow", "disc harrow", { width: 2.3, depth: 0.1, ch: 1, offset: -1.0, len: 2.1, speed: 2.4, load: 0.55 }), g = I.g;
    const hs = headstock(g, paint, 0.72, 0.5, [0.5, -0.35]); I.stand = hs.stand; I.topPin = hs.topPin;
    bar(V(-1.2, 0.62, -0.42), V(1.2, 0.62, -0.42), 0.1, 0.1, paint, g); bar(V(-1.2, 0.62, -1.5), V(1.2, 0.62, -1.5), 0.1, 0.1, paint, g);
    for (const s of [-1, 1]) bar(V(s * 1.15, 0.62, -0.42), V(s * 1.15, 0.62, -1.5), 0.1, 0.1, paint, g);
    for (const s of [-1, 1]) bar(V(s * 0.3, 0.55, -0.02), V(s * 0.3, 0.62, -0.42), 0.09, 0.09, paint, g);
    bar(V(0, 1.0, -0.02), V(0, 0.66, -1.0), 0.06, 0.06, paint, g); bar(V(0, 0.62, -0.42), V(0, 0.62, -1.5), 0.08, 0.08, paint, g);
    I.gangs = [];
    for (const [cx, z, ang, flip, notch] of [[0.6, -0.62, -0.3, 0, 9], [-0.6, -0.62, 0.3, 1, 9], [0.6, -1.36, 0.3, 1, 0], [-0.6, -1.36, -0.3, 0, 0]]) {
      const gang = new THREE.Group(); gang.position.set(cx, 0.235, z); gang.rotation.y = ang; g.add(gang);
      const shaft = new THREE.Group(); gang.add(shaft);
      const sq = add(new THREE.BoxGeometry(1.12, 0.032, 0.032), iron, 0, 0, 0, shaft);
      for (let k = 0; k < 5; k++) { const x = -0.44 + k * 0.22; const dg = new THREE.Group(); dg.position.x = x; if (flip) dg.rotation.y = Math.PI; shaft.add(dg); disc(0.23, dg, notch);
        if (k < 4) { const spool = add(new THREE.CylinderGeometry(0.05, 0.05, 0.17, 14), iron, x + 0.11, 0, 0, shaft); spool.rotation.z = Math.PI / 2; } }
      for (const e of [-0.56, 0.56]) { const nut = add(new THREE.CylinderGeometry(0.04, 0.04, 0.035, 6), zinc, e, 0, 0, shaft); nut.rotation.z = Math.PI / 2; }
      for (const hx of [-0.33, 0.33]) { bar(V(hx, 0.39, 0), V(hx, 0.05, 0), 0.06, 0.05, paint, gang); const b = add(new THREE.BoxGeometry(0.1, 0.1, 0.1), iron, hx, 0, 0, gang); }
      // scraper bar with a blade behind each disc
      bar(V(-0.56, 0.3, flip ? 0.2 : -0.2), V(0.56, 0.3, flip ? 0.2 : -0.2), 0.04, 0.04, iron, gang);
      for (let k = 0; k < 5; k++) { const x = -0.44 + k * 0.22 + (flip ? -0.06 : 0.06); const s = add(new THREE.BoxGeometry(0.01, 0.2, 0.05), steelBright, x, 0.17, flip ? 0.17 : -0.17, gang); s.rotation.x = flip ? -0.5 : 0.5; }
      I.spin.push({ o: shaft, r: 0.23, k: 0.4 * (flip ? -1 : 1) }); I.gangs.push(gang); }
    I.throwAt = I.gangs.map(x => x.position); I.throwDir = V(0, 0.5, -0.4);
    return I; }

  // ---------------- rotavator: PTO-driven rotor with L-blades under a hood, rear levelling board
  function rotavator() { const I = base("rotavator", "rotavator", { width: 1.8, depth: 0.12, ch: 1, offset: -0.85, len: 1.6, speed: 1.2, load: 0.8, pto: true }), g = I.g;
    const hs = headstock(g, orange, 0.72, 0.42, [0.0, -0.05]); I.stand = hs.stand; I.topPin = hs.topPin; hs.stand.visible = false;
    for (const s of [-1, 1]) bar(V(s * 0.33, 0.55, -0.04), V(s * 0.25, 0.64, -0.45), 0.08, 0.08, orange, g);
    bar(V(-0.95, 0.66, -0.5), V(0.95, 0.66, -0.5), 0.12, 0.12, orange, g);
    const gb = add(new RoundedBoxGeometry(0.3, 0.32, 0.3, 3, 0.04), orange, 0, 0.8, -0.5, g); const gbc = add(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 14), iron, 0, 0.78, -0.3, g); gbc.rotation.x = Math.PI / 2;
    const hood = new THREE.CylinderGeometry(0.4, 0.4, 1.82, 30, 1, true, 0, Math.PI * 0.95); hood.rotateZ(Math.PI / 2); hood.rotateX(-0.25);
    const h = add(hood, orange, 0, 0.3, -0.82, g); h.material = orange.clone(); h.material.side = THREE.DoubleSide;
    for (const s of [-1, 1]) { const side = add(new THREE.CylinderGeometry(0.42, 0.42, 0.02, 28), orange, s * 0.92, 0.3, -0.82, g); side.rotation.z = Math.PI / 2;
      add(new THREE.BoxGeometry(0.04, 0.05, 0.6), iron, s * 0.95, 0.02, -0.82, g); }
    add(new RoundedBoxGeometry(0.1, 0.6, 0.36, 2, 0.03), orange, 0.98, 0.45, -0.72, g); // chain case
    const flap = new THREE.Group(); flap.position.set(0, 0.42, -1.2); g.add(flap); const fp = add(new THREE.BoxGeometry(1.8, 0.4, 0.012), orange, 0, -0.2, 0, flap); flap.rotation.x = 0.35;
    for (const s of [-1, 1]) { const sp = new THREE.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => { const a = i / 39 * Math.PI * 10; return V(s * 0.6 + Math.cos(a) * 0.025, 0.72 - i / 39 * 0.2, -1.1 + Math.sin(a) * 0.025); }));
      add(new THREE.TubeGeometry(sp, 120, 0.006, 5), yellow, 0, 0, 0, g); }
    const rotor = new THREE.Group(); rotor.position.set(0, 0.24, -0.82); g.add(rotor);
    const rs = add(new THREE.CylinderGeometry(0.04, 0.04, 1.78, 12), iron, 0, 0, 0, rotor); rs.rotation.z = Math.PI / 2;
    const bladeG = mergeGeometries([new THREE.BoxGeometry(0.012, 0.16, 0.045).translate(0, 0.1, 0).toNonIndexed(), new THREE.BoxGeometry(0.07, 0.012, 0.045).translate(0.035, 0.18, 0).toNonIndexed()]);
    for (let k = 0; k < 8; k++) { const x = -0.8 + k * 0.229; const fl = add(new THREE.CylinderGeometry(0.075, 0.075, 0.015, 14), iron, x, 0, 0, rotor); fl.rotation.z = Math.PI / 2;
      for (let b = 0; b < 6; b++) { const bl = add(bladeG, steelBright, x, 0, 0, rotor); bl.rotation.x = b / 6 * Math.PI * 2 + k * 0.5; bl.scale.x = b % 2 ? 1 : -1; } }
    I.spin.push({ o: rotor, pto: 22 }); ptoShaft(I, V(0, 0.78, -0.24));
    I.throwAt = [V(0.5, 0.2, -1.1), V(-0.5, 0.2, -1.1), V(0, 0.2, -1.1)]; I.throwDir = V(0, 1.2, -1.6);
    return I; }

  // ---------------- ridger: toolbar with three mouldboard ridging bodies and depth wheels
  function ridger() { const I = base("ridger", "ridger", { width: 2.25, depth: 0.16, ch: 2, offset: -0.6, len: 1.2, speed: 2.0, load: 0.7 }), g = I.g;
    const hs = headstock(g, paint, 0.72, 0.5, [0.38, -0.12]); I.stand = hs.stand; I.topPin = hs.topPin;
    bar(V(-1.25, 0.6, -0.22), V(1.25, 0.6, -0.22), 0.1, 0.1, paint, g); for (const s of [-1, 1]) bar(V(s * 0.33, 0.55, -0.04), V(s * 0.33, 0.6, -0.22), 0.08, 0.08, paint, g);
    bar(V(0, 1.0, -0.02), V(0, 0.65, -0.22), 0.06, 0.06, paint, g);
    const wing = new THREE.CylinderGeometry(0.26, 0.26, 0.28, 16, 4, true, 0, 1.25);
    for (const x of [-0.75, 0, 0.75]) { add(new THREE.BoxGeometry(0.16, 0.16, 0.16), iron, x, 0.6, -0.22, g); for (const s of [-1, 1]) bolt(x + s * 0.05, 0.69, -0.22, g, "y");
      const sh = bar(V(x, 0.6, -0.3), V(x, 0.12, -0.42), 0.04, 0.09, paint, g);
      const pt = add(new THREE.ConeGeometry(0.05, 0.22, 4), steelBright, x, 0.06, -0.24, g); pt.rotation.x = Math.PI / 2 + 0.35;
      for (const s of [-1, 1]) { const w = add(wing, steelBright, x, 0.14, -0.48, g); w.material = steelBright.clone(); w.material.side = THREE.DoubleSide; w.rotation.set(0.2, s > 0 ? -0.15 : Math.PI + 0.15 - 1.25 + 0, s * 0.25); w.scale.set(1, 1, 1); } }
    for (const s of [-1, 1]) { bar(V(s * 1.15, 0.6, -0.22), V(s * 1.15, 0.2, -0.55), 0.05, 0.05, paint, g); const wl = new THREE.Group(); wl.position.set(s * 1.18, 0.2, -0.6); g.add(wl);
      const t = add(tyreGeo(0.2, 0.1, 12, 0.015, 0.4), rubber, 0, 0, 0, wl); const hb = add(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 16), zinc, 0, 0, 0, wl); hb.rotation.z = Math.PI / 2; I.spin.push({ o: wl, r: 0.2, k: 1 }); }
    I.throwAt = [V(-0.75, 0.1, -0.5), V(0, 0.1, -0.5), V(0.75, 0.1, -0.5)]; I.throwDir = V(1, 0.4, -0.1); I.both = true;
    return I; }

  // ---------------- boom sprayer: 400-litre tank, pump, folding booms with nozzles every half metre
  function sprayer() { const I = base("sprayer", "boom sprayer", { width: 9, depth: 0, ch: null, offset: -0.9, len: 1.3, speed: 2.2, load: 0.25, pto: true, spray: true }), g = I.g;
    const hs = headstock(g, paint, 0.72, 0.62, [0.4, -0.15]); I.stand = hs.stand; I.topPin = hs.topPin;
    for (const s of [-1, 1]) { bar(V(s * 0.4, 0.55, -0.05), V(s * 0.4, 0.3, -0.25), 0.06, 0.06, paint, g); bar(V(s * 0.4, 0.3, -0.25), V(s * 0.4, 0.3, -1.05), 0.06, 0.06, paint, g); bar(V(s * 0.4, 0.3, -1.05), V(s * 0.4, 1.3, -1.05), 0.06, 0.06, paint, g); }
    bar(V(-0.4, 1.3, -1.05), V(0.4, 1.3, -1.05), 0.06, 0.06, paint, g); bar(V(-0.4, 0.3, -0.25), V(0.4, 0.3, -0.25), 0.06, 0.06, paint, g);
    const tank = add(new RoundedBoxGeometry(0.76, 0.78, 0.62, 5, 0.14), poly, 0, 0.75, -0.6, g); const lid = add(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 24), yellow, 0, 1.17, -0.6, g);
    const lvl = add(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 8), new THREE.MeshStandardMaterial({ color: 0x9ad0ff, transparent: true, opacity: 0.6, roughness: 0.1 }), 0.39, 0.76, -0.35, g);
    for (let k = 0; k < 5; k++) add(new THREE.BoxGeometry(0.005, 0.004, 0.04), black, 0.395, 0.52 + k * 0.12, -0.35, g);
    const pump = add(new RoundedBoxGeometry(0.2, 0.18, 0.18, 2, 0.03), new THREE.MeshStandardMaterial({ color: 0xb02a1d, roughness: 0.4, metalness: 0.4 }), 0, 0.42, -0.2, g);
    const ctl = add(new RoundedBoxGeometry(0.2, 0.16, 0.08, 2, 0.02), black, -0.3, 1.18, -0.25, g); const gauge = add(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 20), zinc, -0.3, 1.27, -0.23, g); gauge.rotation.x = Math.PI / 2;
    rod(V(0, 0.42, -0.3), V(-0.3, 1.1, -0.27), 0.012, hoseM, g); ptoShaft(I, V(0, 0.42, -0.1));
    // booms: a truss either side, hinged at the frame; folded up for transport, swung out to spray
    I.booms = []; I.nozzles = [];
    for (const s of [-1, 1]) { const hinge = new THREE.Group(); hinge.position.set(s * 0.45, 0.55, -1.1); g.add(hinge); const L = 4.0;
      bar(V(0, 0, 0), V(s * L, 0, 0), 0.04, 0.04, paint, hinge); bar(V(0, 0.28, 0), V(s * L * 0.7, 0.05, 0), 0.03, 0.03, paint, hinge);
      for (let k = 1; k < 7; k++) { const x = s * k * L / 7; bar(V(x, 0, 0), V(x - s * 0.3, Math.max(0.04, 0.28 * (1 - k / 7 * 1.4)), 0), 0.02, 0.02, paint, hinge); }
      rod(V(0, -0.04, 0.03), V(s * L, -0.04, 0.03), 0.01, hoseM, hinge);
      for (let k = 0; k < 8; k++) { const x = s * (0.25 + k * 0.5); add(new THREE.CylinderGeometry(0.012, 0.009, 0.09, 8), yellow, x, -0.09, 0.03, hinge); I.nozzles.push({ hinge, p: V(x, -0.14, 0.03) }); }
      add(new THREE.BoxGeometry(0.04, 0.25, 0.04), paint, s * L, -0.1, 0, hinge);
      I.booms.push({ hinge, s }); }
    I.fold = 0;  // 0 folded, 1 open
    return I; }

  // ---------------- slasher: rotary mower deck, gearbox on top, safety chains, tail wheel
  function slasher() { const I = base("slasher", "slasher", { width: 1.5, depth: 0, ch: null, offset: -0.9, len: 2.0, speed: 2.6, load: 0.45, pto: true, cut: true }), g = I.g;
    const hs = headstock(g, orange, 0.72, 0.55, [0, 0]); I.stand = hs.stand; I.topPin = hs.topPin; hs.stand.visible = false;
    const deck = add(new THREE.CylinderGeometry(0.78, 0.78, 0.04, 40), orange, 0, 0.32, -0.95, g);
    const skirt = new THREE.CylinderGeometry(0.78, 0.78, 0.2, 40, 1, true); const sk = add(skirt, orange, 0, 0.22, -0.95, g); sk.material = orange.clone(); sk.material.side = THREE.DoubleSide;
    for (const s of [-1, 1]) { add(new THREE.BoxGeometry(0.06, 0.06, 0.9), iron, s * 0.8, 0.12, -0.95, g); bar(V(s * 0.33, 0.55, -0.04), V(s * 0.2, 0.36, -0.55), 0.07, 0.07, orange, g); }
    bar(V(0, 0.97, -0.02), V(0, 0.36, -0.75), 0.07, 0.07, orange, g);
    const gb = add(new RoundedBoxGeometry(0.26, 0.24, 0.26, 3, 0.04), orange, 0, 0.47, -0.95, g); const gin = add(new THREE.CylinderGeometry(0.05, 0.06, 0.12, 14), iron, 0, 0.47, -0.78, g); gin.rotation.x = Math.PI / 2;
    for (let k = 0; k < 14; k++) { const x = -0.65 + k * 0.1; for (let c = 0; c < 4; c++) { const l = add(new THREE.TorusGeometry(0.018, 0.005, 4, 8), iron, x, 0.3 - c * 0.04, -0.15 - 0.0, g); l.rotation.y = c % 2 ? Math.PI / 2 : 0; } }
    const tw = new THREE.Group(); tw.position.set(0, 0.17, -1.95); g.add(tw); bar(V(0, 0.32 - 0.17, 0.25), V(0, 0.32 - 0.17 + 0.2, 0), 0.06, 0.06, iron, tw);
    const twh = new THREE.Group(); tw.add(twh); add(tyreGeo(0.17, 0.1, 10, 0.012, 0.3), rubber, 0, 0, 0, twh); bar(V(0, 0.32 - 0.17, 0.2), V(0, 0.32 - 0.17, -0.0), 0.05, 0.05, orange, g);
    bar(V(0, 0.34, -1.72), V(0, 0.34, -1.95), 0.06, 0.06, orange, g); I.spin.push({ o: twh, r: 0.17, k: 1 });
    const blade = new THREE.Group(); blade.position.set(0, 0.12, -0.95); g.add(blade); add(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 16), iron, 0, 0, 0, blade);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.6, 0.012, 0.1), steelBright, s * 0.42, -0.02, 0, blade);
    I.blade = blade; I.spin.push({ o: blade, pto: 30, axis: "y" }); ptoShaft(I, V(0, 0.47, -0.72));
    return I; }

  return { plough: plough(), harrow: harrow(), rotavator: rotavator(), ridger: ridger(), sprayer: sprayer(), slasher: slasher() };
}

// per-frame running of the hitched implement: parts turn, soil flies, booms swing out and spray
export function runImplement(I, dt, c) {
  const { v, running, lowered, working, bits, mist, cutGrass } = c, pto = running && lowered && I.pto;
  for (const s of I.spin) { const o = s.o, a = s.axis || "x";
    if (s.pto) o.rotation[a] += (pto ? s.pto : 0) * dt * (a === "y" ? 1 : -1);
    else if (lowered && (working || !I.ch) && s.k) o.rotation[a] += v * dt / s.r * s.k; }
  if (I.ptoShaft) I.ptoShaft.s.visible = !!(c.hitched && c.ptoLocal);
  if (I.ptoShaft && c.hitched && c.ptoLocal) { const P = I.ptoShaft, tg = c.ptoLocal, a = I.ptoIn, d = tg.clone().sub(a), L = d.length();
    P.s.position.copy(a); P.s.quaternion.setFromUnitVectors(Y, d.normalize()); P.outer.scale.y = L * 0.55; P.outer.position.y = L * 0.28; P.inner.scale.y = L * 0.9; P.inner.position.y = L * 0.55; P.yk[1].position.y = L;
    P.s.rotateY(0); if (pto) { P.yk.forEach(y => y.rotation.y += dt * 30); P.inner.rotation.y += dt * 30; } }
  if (I.booms) { I.fold += ((lowered ? 1 : 0) - I.fold) * Math.min(1, dt * 1.2); const f = I.fold;
    I.booms.forEach(b => { b.hinge.rotation.z = b.s * (1 - f) * 1.45; b.hinge.rotation.y = b.s * (1 - f) * 0.12; }); }
  if (I.stand) I.stand.rotation.x = c.hitched ? -1.35 : 0;
  // soil and grass thrown by working parts
  if (working && Math.abs(v) > 0.2 && I.throwAt && bits) { I._acc = (I._acc || 0) + dt * Math.abs(v) * (I.id === "rotavator" ? 30 : I.id === "plough" ? 30 : 16);
    while (I._acc > 1) { I._acc--; const at = I.throwAt[Math.floor(Math.random() * I.throwAt.length)], p = I.g.localToWorld(at.clone().add(V((Math.random() - 0.5) * 0.25, 0, (Math.random() - 0.5) * 0.2))); p.y = Math.max(p.y, terrainH(p.x, p.z) + 0.05);
      const dl = I.throwDir.clone(); if (I.both && Math.random() < 0.5) dl.x *= -1; dl.x += (Math.random() - 0.5) * 0.5; dl.y += Math.random() * 0.6; dl.z += (Math.random() - 0.5) * 0.4;
      const dw = dl.transformDirection(I.g.matrixWorld).multiplyScalar(0.8 + Math.random() * 1.2 + (I.id === "rotavator" ? 1 : 0));
      bits.emit(p, dw, (I.id === "rotavator" || I.id === "harrow" ? 0.03 : 0.05) + Math.random() * 0.05, Math.random() < 0.5 ? 0x4f3726 : 0x6a4c34); } }
  if (I.cut && pto && Math.abs(v) > 0.2 && bits && cutGrass) { I._acc = (I._acc || 0) + dt * Math.abs(v) * 30;
    while (I._acc > 1) { I._acc--; const a = Math.random() * Math.PI * 2, p = I.g.localToWorld(V(Math.cos(a) * 0.7, 0.12, -0.95 + Math.sin(a) * 0.7)); const dw = V(Math.cos(a), 0.8 + Math.random(), Math.sin(a)).transformDirection(I.g.matrixWorld).multiplyScalar(1.5 + Math.random());
      dw.y = Math.abs(dw.y) + 0.8; bits.emit(p, dw, 0.03 + Math.random() * 0.03, Math.random() < 0.5 ? 0x6f8a3a : 0x9aa05a, 0.12); } }
  if (I.spray && pto && I.fold > 0.95 && mist) { I._sacc = (I._sacc || 0) + dt * 120;
    while (I._sacc > 1) { I._sacc--; const n = I.nozzles[Math.floor(Math.random() * I.nozzles.length)], p = n.hinge.localToWorld(n.p.clone());
      mist.emit(p, V((Math.random() - 0.5) * 0.5, -1.6 - Math.random() * 0.6, (Math.random() - 0.5) * 0.5), { life: 0.8 + Math.random() * 0.6, s0: 0.08, s1: 0.75, a: 0.38, color: 0xeef4f8, lift: -0.6, drag: 1.5 }); } }
}
