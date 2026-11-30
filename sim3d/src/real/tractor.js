/* A utility tractor with three-point hitch, disc plough and disc harrow, exhaust smoke, dust,
 * gauges and simple vehicle physics. Original model built in code.
 * Copyright (c) 2026 Benjamin Narh-Madey. All rights reserved. */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { pbr, canvasTex } from "./assets.js";
import { terrainH } from "./ground.js";

function tyreGeo(R, W, lugs, lugH, chevron) {
  const r0 = R - lugH, prof = [];
  for (let i = 0; i <= 16; i++) { const a = -Math.PI / 2 + i / 16 * Math.PI; prof.push(new THREE.Vector2(r0 - 0.1 * W + Math.cos(a) * 0.1 * W + (Math.cos(a) * 0.14 * W), Math.sin(a) * W / 2)); }
  const bead = R * 0.6; prof.unshift(new THREE.Vector2(bead - 0.005, -W * 0.42), new THREE.Vector2(bead + 0.03, -W * 0.47)); prof.push(new THREE.Vector2(bead + 0.03, W * 0.47), new THREE.Vector2(bead - 0.005, W * 0.42));
  const body = new THREE.LatheGeometry(prof, 56); body.rotateZ(Math.PI / 2);
  const parts = [body];
  for (let i = 0; i < lugs; i++) for (const side of [-1, 1]) {
    const lug = new THREE.BoxGeometry(W * 0.5, lugH * 1.2, 0.05); lug.translate(side * W * 0.23, 0, 0); lug.rotateY(side * chevron);
    const a = (i + (side > 0 ? 0.5 : 0)) / lugs * Math.PI * 2; lug.translate(0, r0 + lugH * 0.45, 0); lug.rotateX(a); parts.push(lug); }
  return mergeGeometries(parts.map(p => p.toNonIndexed()));
}
function rimGeo(R, W) { const pr = [[0.02, -W * 0.3], [R * 0.25, -W * 0.3], [R * 0.3, -W * 0.05], [R * 0.95, -W * 0.15], [R, -W * 0.45], [R * 1.02, -W * 0.48], [R * 1.02, W * 0.48], [R, W * 0.45], [R * 0.95, W * 0.15]];
  const g = new THREE.LatheGeometry(pr.map(([r, y]) => new THREE.Vector2(r, y)), 40); g.rotateZ(Math.PI / 2); return g; }
function puffTex() { return canvasTex(128, 128, (c, W) => { const g = c.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, "rgba(255,255,255,0.9)"); g.addColorStop(0.5, "rgba(255,255,255,0.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g; c.fillRect(0, 0, W, W); c.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(0,0,0,${Math.random() * 0.25})`; c.beginPath(); c.arc(Math.random() * W, Math.random() * W, 4 + Math.random() * 14, 0, 7); c.fill(); } }); }

export class Particles {
  constructor(scene, n, tint) { this.tex = puffTex(); this.p = []; for (let i = 0; i < n; i++) { const m = new THREE.SpriteMaterial({ map: this.tex, color: tint, transparent: true, opacity: 0, depthWrite: false });
      const s = new THREE.Sprite(m); s.visible = false; scene.add(s); this.p.push({ s, life: 0, max: 1, v: new THREE.Vector3(), s0: 0.1, s1: 1, a: 0.5, rot: 0 }); } this.i = 0; }
  emit(pos, vel, o) { const q = this.p[this.i = (this.i + 1) % this.p.length]; q.s.position.copy(pos); q.v.copy(vel); q.life = 0; q.max = o.life; q.s0 = o.s0; q.s1 = o.s1; q.a = o.a;
    q.s.material.color.set(o.color); q.s.material.rotation = Math.random() * 6; q.rot = (Math.random() - 0.5) * 0.6; q.s.visible = true; q.drag = o.drag ?? 0.6; q.lift = o.lift ?? 0.4; }
  update(dt, wind) { for (const q of this.p) { if (!q.s.visible) continue; q.life += dt; const t = q.life / q.max; if (t >= 1) { q.s.visible = false; continue; }
      q.v.x += (wind.x - q.v.x) * q.drag * dt; q.v.z += (wind.z - q.v.z) * q.drag * dt; q.v.y += (q.lift - q.v.y) * 0.8 * dt;
      q.s.position.addScaledVector(q.v, dt); const sc = q.s0 + (q.s1 - q.s0) * Math.sqrt(t); q.s.scale.set(sc, sc, 1);
      q.s.material.opacity = q.a * Math.min(1, t * 8) * (1 - t) * (1 - t); q.s.material.rotation += q.rot * dt; } }
}

export function buildTractor(scene, Q, audio) {
  const T = new THREE.Group(); T.name = "tractor"; scene.add(T);
  const paintBase = pbr("rusty_painted_metal", 2, 2, { color: 0xffffff });
  const paint = new THREE.MeshStandardMaterial({ color: 0x9c2219, roughness: 0.42, metalness: 0.35, normalMap: paintBase.normalMap, roughnessMap: paintBase.roughnessMap });
  paint.normalScale.set(0.35, 0.35);
  const iron = new THREE.MeshStandardMaterial({ color: 0x3a3c3e, roughness: 0.55, metalness: 0.75, normalMap: paintBase.normalMap });
  const black = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.5, metalness: 0.2 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x24211e, roughness: 0.93 });
  const rimM = new THREE.MeshStandardMaterial({ color: 0xd9c9a0, roughness: 0.5, metalness: 0.4 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 0.2, metalness: 1 });
  const mud = pbr("brown_mud_dry", 1, 1, { color: 0x8a6a50 });
  const add = (geo, mat, x, y, z, p = T) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; p.add(m); return m; };
  // chassis / transmission and engine block
  add(new RoundedBoxGeometry(0.62, 0.55, 1.5, 3, 0.06), iron, 0, 0.78, 0.35);
  add(new RoundedBoxGeometry(0.58, 0.5, 1.2, 3, 0.05), iron, 0, 0.82, 1.6);
  // bonnet with side vents and a grille
  const bonnet = add(new RoundedBoxGeometry(0.76, 0.62, 1.75, 5, 0.09), paint, 0, 1.33, 1.55);
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) add(new THREE.BoxGeometry(0.01, 0.035, 0.32), black, s * 0.385, 1.33 + 0.12 - k * 0.055, 2.05);
  add(new RoundedBoxGeometry(0.7, 0.58, 0.06, 2, 0.02), black, 0, 1.3, 2.44);
  for (let k = 0; k < 7; k++) add(new THREE.BoxGeometry(0.64, 0.022, 0.02), chrome, 0, 1.08 + k * 0.07, 2.475);
  const lampM = new THREE.MeshStandardMaterial({ color: 0xfafafa, emissive: 0xfff2d0, emissiveIntensity: 0, roughness: 0.1, metalness: 0.2 });
  for (const s of [-1, 1]) { const l = add(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 20), lampM, s * 0.26, 1.48, 2.47); l.rotation.x = Math.PI / 2;
    const ring = add(new THREE.TorusGeometry(0.078, 0.01, 6, 20), chrome, s * 0.26, 1.48, 2.5); }
  // front weights and axle
  for (let k = 0; k < 6; k++) add(new RoundedBoxGeometry(0.1, 0.3, 0.32, 2, 0.02), black, -0.27 + k * 0.108, 0.78, 2.55);
  add(new THREE.BoxGeometry(1.45, 0.12, 0.16), iron, 0, 0.52, 2.3);
  // exhaust stack with rain cap, air precleaner
  const exX = 0.24, exZ = 2.05;
  add(new THREE.CylinderGeometry(0.045, 0.05, 0.55, 14), black, exX, 1.9, exZ);
  add(new THREE.CylinderGeometry(0.08, 0.08, 0.36, 18), black, exX, 1.85, exZ);
  add(new THREE.CylinderGeometry(0.038, 0.04, 0.55, 14), new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.6, metalness: 0.7 }), exX, 2.35, exZ);
  const capPiv = new THREE.Group(); capPiv.position.set(exX - 0.045, 2.63, exZ); T.add(capPiv);
  const cap = add(new THREE.CylinderGeometry(0.05, 0.05, 0.008, 16), black, 0.045, 0, 0, capPiv);
  add(new THREE.CylinderGeometry(0.06, 0.05, 0.35, 16), iron, -0.24, 1.85, 2.05);
  add(new THREE.CylinderGeometry(0.09, 0.07, 0.14, 16), new THREE.MeshStandardMaterial({ color: 0x8b6a3c, transparent: true, opacity: 0.6, roughness: 0.2 }), -0.24, 2.08, 2.05);
  // rear wheels, front wheels
  const rearT = tyreGeo(0.76, 0.42, 22, 0.05, 0.55), frontT = tyreGeo(0.43, 0.2, 16, 0.025, 0.6);
  const wheels = [];
  const wheel = (geo, R, W, x, y, z, front) => { const piv = new THREE.Group(); piv.position.set(x, y, z); T.add(piv); const spin = new THREE.Group(); piv.add(spin);
    const t = new THREE.Mesh(geo, rubber); t.castShadow = t.receiveShadow = true; spin.add(t);
    const rim = new THREE.Mesh(rimGeo(R * 0.6, W * 0.9), rimM); rim.castShadow = true; spin.add(rim);
    for (const sd of [-1, 1]) { const fl = new THREE.Mesh(new THREE.TorusGeometry(R * 0.6, 0.014, 8, 48), rimM); fl.rotation.y = Math.PI / 2; fl.position.x = sd * W * 0.43; spin.add(fl); }
    const centre = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.32, R * 0.32, W * 0.12, 32), new THREE.MeshStandardMaterial({ color: 0xd9c9a0, roughness: 0.5, metalness: 0.4 })); centre.rotation.z = Math.PI / 2; centre.position.x = Math.sign(x) * W * 0.08; spin.add(centre);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.11, R * 0.13, W * 0.4, 20), iron); hub.rotation.z = Math.PI / 2; hub.position.x = Math.sign(x) * W * 0.2; spin.add(hub);
    for (let k = 0; k < 8; k++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 6), chrome); const a = k / 8 * Math.PI * 2; b.rotation.z = Math.PI / 2; b.position.set(Math.sign(x) * W * 0.32, Math.cos(a) * R * 0.18, Math.sin(a) * R * 0.18); spin.add(b); }
    const caked = new THREE.Mesh(new THREE.TorusGeometry(R * 0.86, W * 0.18, 6, 40), mud); caked.rotation.y = Math.PI / 2; caked.scale.set(1, 1, 1.4); spin.add(caked); caked.visible = !front;
    wheels.push({ piv, spin, R, front }); return piv; };
  wheel(rearT, 0.76, 0.42, -0.82, 0.76, 0); wheel(rearT, 0.76, 0.42, 0.82, 0.76, 0);
  wheel(frontT, 0.43, 0.2, -0.68, 0.43, 2.3, true); wheel(frontT, 0.43, 0.2, 0.68, 0.43, 2.3, true);
  // fenders over the rear wheels and platform
  for (const s of [-1, 1]) { const fg = new THREE.CylinderGeometry(0.86, 0.86, 0.5, 30, 1, true, -0.12, Math.PI + 0.3); fg.rotateZ(Math.PI / 2);
    const f = add(fg, paint, s * 0.82, 0.76, 0); f.material = paint.clone(); f.material.side = THREE.DoubleSide;
    add(new THREE.BoxGeometry(0.06, 0.5, 0.9), paint, s * 0.56, 1.25, -0.05); }
  add(new THREE.BoxGeometry(1.08, 0.04, 1.0), pbr("metal_plate", 2, 2, { metal: true, color: 0x777777 }), 0, 1.07, 0.15);
  // steps and grab handle (left side)
  for (const [y, z] of [[0.45, 0.62], [0.76, 0.62]]) add(new THREE.BoxGeometry(0.32, 0.03, 0.16) , iron, -0.66, y, z);
  add(new THREE.BoxGeometry(0.03, 0.62, 0.03), iron, -0.81, 0.6, 0.62);
  const grab = add(new THREE.TorusGeometry(0.12, 0.014, 8, 20, Math.PI), black, -0.62, 1.55, 0.55); grab.rotation.y = Math.PI / 2;
  // seat, steering, dashboard, levers
  add(new RoundedBoxGeometry(0.46, 0.09, 0.44, 3, 0.04), black, 0, 1.47, -0.22);
  add(new RoundedBoxGeometry(0.44, 0.38, 0.08, 3, 0.04), black, 0, 1.72, -0.45).rotation.x = -0.15;
  add(new THREE.CylinderGeometry(0.05, 0.06, 0.38, 10), iron, 0, 1.25, -0.22);
  add(new RoundedBoxGeometry(0.6, 0.4, 0.16, 3, 0.04), paint, 0, 1.35, 0.68);
  const gauge = canvasTex(512, 160, () => {}); const dash = add(new THREE.PlaneGeometry(0.42, 0.13), new THREE.MeshBasicMaterial({ map: gauge, toneMapped: false }), 0, 1.47, 0.595); dash.rotation.y = Math.PI; dash.rotation.x = 0.5;
  const col = add(new THREE.CylinderGeometry(0.028, 0.035, 0.6, 10), black, 0, 1.68, 0.56); col.rotation.x = -0.55;
  const steer = new THREE.Group(); steer.position.set(0, 1.93, 0.42); steer.rotation.x = -0.55 - Math.PI / 2; T.add(steer);
  const sw = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.016, 10, 36), black); sw.castShadow = true; steer.add(sw);
  for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.012, 0.02), iron); sp.position.x = 0.095; const p = new THREE.Group(); p.rotation.z = k / 3 * Math.PI * 2 + 0.5; p.add(sp); steer.add(p); }
  const lever = (x, z, h, c) => { const l = add(new THREE.CylinderGeometry(0.01, 0.01, h, 8), iron, x, 1.07 + h / 2, z); const k = add(new THREE.SphereGeometry(0.025, 10, 8), new THREE.MeshStandardMaterial({ color: c, roughness: 0.4 }), x, 1.07 + h, z); return [l, k]; };
  lever(0.18, 0.45, 0.45, 0x111111); lever(-0.16, 0.42, 0.5, 0x111111); const lift = lever(0.42, -0.1, 0.35, 0xc0392b);
  // ROPS frame behind the seat
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.07, 1.25, 0.07), black, s * 0.52, 1.9, -0.6);
  add(new THREE.BoxGeometry(1.11, 0.07, 0.07), black, 0, 2.52, -0.6);
  // rear lights
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.08, 0.06, 0.04), new THREE.MeshStandardMaterial({ color: 0x8e1b12, emissive: 0x400000, roughness: 0.3 }), s * 0.62, 1.55, -0.38);
  // three-point hitch: lower links and top link; lift arms
  const hitch = new THREE.Group(); hitch.position.set(0, 0.62, -0.5); T.add(hitch);
  const lowL = [-1, 1].map(s => { const piv = new THREE.Group(); piv.position.set(s * 0.32, 0, 0); hitch.add(piv); const b = add(new THREE.BoxGeometry(0.05, 0.06, 0.8), iron, 0, 0, -0.4, piv); return piv; });
  const topL = new THREE.Group(); topL.position.set(0, 0.42, 0); hitch.add(topL); add(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 10), iron, 0, 0, -0.37, topL).rotation.x = Math.PI / 2;
  const tpos = new THREE.Vector3();

  // ---- implements --------------------------------------------------------------------------
  const discM = new THREE.MeshStandardMaterial({ color: 0x9a9690, roughness: 0.3, metalness: 0.95 });
  const implPaint = new THREE.MeshStandardMaterial({ color: 0x2d5ea8, roughness: 0.5, metalness: 0.4, normalMap: paintBase.normalMap });
  const dish = r => { const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector2(t * r, t * t * r * 0.22)); } const g = new THREE.LatheGeometry(pts, 32); g.rotateX(Math.PI / 2); return g; };
  function plough() { const P = new THREE.Group(); P.name = "plough";
    const beam = add(new THREE.BoxGeometry(0.12, 0.12, 1.6), implPaint, 0.45, 0.62, -0.8, P); beam.rotation.y = -0.45;
    add(new THREE.BoxGeometry(0.9, 0.1, 0.1), implPaint, 0, 0.72, 0, P); add(new THREE.BoxGeometry(0.08, 0.5, 0.08), implPaint, 0, 0.95, 0, P);
    const discs = []; for (let k = 0; k < 3; k++) { const st = add(new THREE.BoxGeometry(0.07, 0.42, 0.07), implPaint, 0.15 + k * 0.32, 0.38, -0.4 - k * 0.45, P);
      const d = new THREE.Group(); d.position.set(0.1 + k * 0.32, 0.25, -0.45 - k * 0.45); d.rotation.set(-0.3, 0.75, 0); P.add(d); const m = add(dish(0.33), discM, 0, 0, 0, d); discs.push(m); }
    const gw = new THREE.Group(); gw.position.set(0.95, 0.28, -1.55); P.add(gw); const gwt = add(tyreGeo(0.28, 0.12, 10, 0.02, 0.4), rubber, 0, 0, 0, gw); discs.push(gwt); gwt.userData.wheel = true;
    return { g: P, discs, width: 1.05, depth: 0.25, name: "disc plough", ch: 0, offset: -1.2 }; }
  function harrow() { const H = new THREE.Group(); H.name = "harrow";
    add(new THREE.BoxGeometry(2.3, 0.1, 0.1), implPaint, 0, 0.62, -0.6, H); add(new THREE.BoxGeometry(2.3, 0.1, 0.1), implPaint, 0, 0.62, -1.4, H);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.1, 0.1, 1.2), implPaint, s * 1.1, 0.62, -0.95, H);
    add(new THREE.BoxGeometry(0.08, 0.5, 0.08), implPaint, 0, 0.9, -0.1, H); add(new THREE.BoxGeometry(0.1, 0.1, 0.6), implPaint, 0, 0.72, -0.35, H);
    const discs = []; for (const [z, ang] of [[-0.65, 0.3], [-1.45, -0.3]]) { const gang = new THREE.Group(); gang.position.set(0, 0.24, z); gang.rotation.y = ang; H.add(gang);
      add(new THREE.CylinderGeometry(0.025, 0.025, 2.2, 8), iron, 0, 0, 0, gang).rotation.z = Math.PI / 2;
      for (let k = 0; k < 10; k++) { const d = new THREE.Group(); d.position.x = -1.0 + k * 0.222; d.rotation.y = Math.PI / 2; gang.add(d); discs.push(add(dish(0.23), discM, 0, 0, 0, d)); } }
    return { g: H, discs, width: 2.3, depth: 0.12, name: "disc harrow", ch: 1, offset: -1.0 }; }
  const imps = { plough: plough(), harrow: harrow() };
  let current = imps.plough; hitch.add(current.g); current.g.position.set(0, -0.62, -0.75);
  const parked = imps.harrow; scene.add(parked.g);
  const parkAt = new THREE.Vector3(16, 0, 23.5); parked.g.position.set(parkAt.x, terrainH(parkAt.x, parkAt.z), parkAt.z); parked.g.rotation.y = Math.PI / 2;

  // ---- state and physics ---------------------------------------------------------------
  const smoke = new Particles(scene, Q.high ? 220 : 120, 0x666666), dust = new Particles(scene, Q.high ? 180 : 90, 0x9a7a5a);
  const S = { x: 22, z: 25.5, yaw: Math.PI * 1.5, v: 0, steer: 0, rpm: 0, running: false, starting: 0, lift: 1, liftTarget: 1, load: 0, worked: 0, hours: 1824.6, fuel: 0.72 };
  const keys = { up: 0, down: 0, left: 0, right: 0 };
  const exhaustLocal = new THREE.Vector3(exX, 2.65, exZ), implLocal = new THREE.Vector3();
  let emitAcc = 0, dustAcc = 0, capA = 0, gaugeT = 0;
  function drawGauges() { const c = gauge.userData.ctx; c.fillStyle = "#151515"; c.fillRect(0, 0, 512, 160);
    const dial = (cx, val, lab, red) => { c.strokeStyle = "#d8d8d0"; c.lineWidth = 3; c.beginPath(); c.arc(cx, 85, 56, Math.PI * 0.8, Math.PI * 2.2); c.stroke();
      for (let k = 0; k <= 10; k++) { const a = Math.PI * 0.8 + k / 10 * Math.PI * 1.4; c.beginPath(); c.moveTo(cx + Math.cos(a) * 48, 85 + Math.sin(a) * 48); c.lineTo(cx + Math.cos(a) * 56, 85 + Math.sin(a) * 56); c.strokeStyle = red && k > 8 ? "#d33" : "#d8d8d0"; c.stroke(); }
      const a = Math.PI * 0.8 + val * Math.PI * 1.4; c.strokeStyle = "#ff7a2a"; c.lineWidth = 4; c.beginPath(); c.moveTo(cx, 85); c.lineTo(cx + Math.cos(a) * 46, 85 + Math.sin(a) * 46); c.stroke();
      c.fillStyle = "#d8d8d0"; c.font = "16px sans-serif"; c.fillText(lab, cx - 22, 145); };
    dial(80, S.running ? 0.22 + S.rpm * 0.6 : 0, "RPM x100", true); dial(250, S.fuel, "FUEL"); dial(420, S.running ? 0.45 + S.load * 0.15 : 0.1, "TEMP");
    c.fillStyle = "#9f9"; c.font = "bold 18px monospace"; c.fillText(S.hours.toFixed(1) + " h", 205, 120); gauge.needsUpdate = true; }
  drawGauges();
  const api = { group: T, steerWheel: steer, state: S, keys, imps, get current() { return current; }, parked, parkAt, smoke, dust, wheels, seatLocal: new THREE.Vector3(0, 1.08, -0.2), stepLocal: new THREE.Vector3(-1.05, 0, 0.62), hitchLocal: new THREE.Vector3(0, 0, -1.8),
    solid: () => ({ cx: S.x, cz: S.z, yaw: S.yaw, hl: 2.3, hw: 1.1 }), onWork: null, onStall: null };
  api.start = () => { if (S.running || S.starting > 0) return; S.starting = 1.3; audio && audio.engine.crank(1300); };
  api.stop = () => { if (!S.running) return; S.running = false; audio && audio.engine.stop(); };
  api.toggleLift = () => { S.liftTarget = S.liftTarget ? 0 : 1; audio && audio.click(); };
  api.swap = () => { const old = current, neu = parked === imps.harrow && current === imps.plough ? imps.harrow : imps.plough;
    hitch.remove(old.g); scene.add(old.g); old.g.position.copy(neu.g.position); old.g.rotation.y = neu.g.rotation.y;
    scene.remove(neu.g); hitch.add(neu.g); neu.g.position.set(0, -0.62, -0.75); neu.g.rotation.set(0, 0, 0); current = neu; api.parked = old; };
  const fwd = new THREE.Vector3(), tmp = new THREE.Vector3();
  api.update = (dt, wind, field, inField) => {
    if (S.starting > 0) { S.starting -= dt; if (S.starting <= 0) { S.running = true; S.rpm = 0.05; audio && audio.engine.start();
      // cold-start puff of dark smoke
      for (let i = 0; i < 26; i++) { T.localToWorld(tpos.copy(exhaustLocal)); tpos.y += i * 0.03; smoke.emit(tpos, new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.6 + Math.random() * 0.6, (Math.random() - 0.5) * 0.5), { life: 1.6 + Math.random() * 1.2, s0: 0.25, s1: 2.2, a: 0.3, color: 0x2a2826, lift: 0.35, drag: 0.9 }); } } }
    const thr = S.running ? (keys.up ? 1 : keys.down ? -0.6 : 0) : 0;
    S.steer += ((keys.left ? 1 : keys.right ? -1 : 0) * 0.55 - S.steer) * Math.min(1, dt * 3);
    S.lift += Math.sign(S.liftTarget - S.lift) * Math.min(Math.abs(S.liftTarget - S.lift), dt * 0.8);
    const working = S.lift < 0.3 && inField;
    const vmax = working ? (current.ch === 0 ? 1.7 : 2.4) : 3.2;
    S.v += (thr * vmax - S.v) * Math.min(1, dt * (thr ? 0.9 : 1.6));
    if (!S.running) S.v *= Math.max(0, 1 - dt * 2);
    S.load += ((working ? (current.ch === 0 ? 0.9 : 0.55) * Math.min(1, Math.abs(S.v) / 1.2) : Math.abs(thr) * 0.25) - S.load) * Math.min(1, dt * 2);
    S.rpm += (((S.running ? 0.08 : 0) + Math.abs(thr) * 0.65 + S.load * 0.2) - S.rpm) * Math.min(1, dt * 2.5);
    S.yaw += S.v * Math.tan(S.steer) / 2.3 * dt;
    fwd.set(Math.sin(S.yaw), 0, Math.cos(S.yaw)); S.x += fwd.x * S.v * dt; S.z += fwd.z * S.v * dt;
    if (api.clamp) api.clamp(S);
    // pose on the ground: pitch and roll from terrain under the axles
    const yR = terrainH(S.x, S.z), yF = terrainH(S.x + fwd.x * 2.3, S.z + fwd.z * 2.3);
    const sx = Math.cos(S.yaw), sz = -Math.sin(S.yaw), yL = terrainH(S.x - sx * 0.8, S.z - sz * 0.8), yRt = terrainH(S.x + sx * 0.8, S.z + sz * 0.8);
    const vib = S.running ? (Math.sin(performance.now() * 0.09) * 0.003 + (working ? (Math.random() - 0.5) * 0.008 : 0)) : 0;
    T.position.set(S.x, yR + vib, S.z); T.rotation.set(0, 0, 0); T.rotateY(S.yaw); T.rotateX(-Math.atan2(yF - yR, 2.3)); T.rotateZ(Math.atan2(yRt - yL, 1.6) + vib * 2);
    wheels.forEach(w => { w.spin.rotation.x += S.v * dt / w.R; if (w.front) w.piv.rotation.y = S.steer; });
    steer.rotation.z = -S.steer * 2.2;
    // hitch: lower links swing down, top link follows
    const drop = (1 - S.lift); lowL.forEach(l => { l.rotation.x = -0.45 * drop + 0.15; }); topL.rotation.x = -0.2 * drop;
    current.g.position.y = -0.62 + S.lift * 0.42 - drop * 0.14 - (working ? current.depth : 0) * 0.5; current.g.rotation.x = drop * 0.05;
    lift[1].position.z = -0.1 - S.lift * 0.08;
    current.discs.forEach(d => { if (S.lift < 0.3) d.rotation.y += S.v * dt / (d.userData.wheel ? 0.28 : 0.3); if (d.userData.wheel) d.rotation.x += S.v * dt / 0.28; });
    // rain cap flutters with the exhaust pulses
    capA += ((S.running ? 0.3 + S.rpm * 1.0 + Math.sin(performance.now() * 0.03 * (1 + S.rpm)) * 0.15 * (S.rpm + 0.2) : 0) - capA) * Math.min(1, dt * 12); capPiv.rotation.z = Math.max(0, capA);
    // exhaust smoke: thin grey at idle, thick dark under load and acceleration
    if (S.running) { emitAcc += dt * (5 + S.rpm * 16 + S.load * 14);
      while (emitAcc > 1) { emitAcc--; T.localToWorld(tpos.copy(exhaustLocal)); const heavy = S.load * 0.6 + Math.max(0, thr) * (S.rpm < 0.5 ? 0.6 : 0.2);
        const shade = Math.round(0x80 - heavy * 0x55); smoke.emit(tpos, new THREE.Vector3((Math.random() - 0.5) * 0.25, 1.4 + S.rpm * 1.6, (Math.random() - 0.5) * 0.25).addScaledVector(fwd, S.v * 0.3), { life: 1.8 + heavy * 2.2, s0: 0.12, s1: 0.9 + heavy * 1.6, a: 0.28 + heavy * 0.42, color: (shade << 16) | (shade << 8) | (shade - 4), lift: 0.6 }); } }
    smoke.update(dt, wind);
    // tillage and dust
    if (working && Math.abs(S.v) > 0.15) { T.localToWorld(implLocal.set(0, 0, -0.5 + current.offset - 0.75));
      const gained = field.stamp(implLocal.x, implLocal.z, Math.PI / 2 - S.yaw, current.width, 0.9, current.ch); if (api.onWork) api.onWork(current.ch, gained, implLocal);
      dustAcc += dt * Math.abs(S.v) * (current.ch === 0 ? 9 : 13);
      while (dustAcc > 1) { dustAcc--; const side = (Math.random() - 0.5) * current.width; tmp.set(side, 0.25, -0.5 + current.offset - 1.0); T.localToWorld(tmp);
        dust.emit(tmp, new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.3 + Math.random() * 0.4, (Math.random() - 0.5) * 0.4), { life: 2.5 + Math.random() * 2, s0: 0.3, s1: 2.2, a: 0.22, color: 0x8f7155, lift: 0.15, drag: 0.4 }); } }
    dust.update(dt, wind);
    if (S.running) { S.hours += dt * 0.002; S.fuel = Math.max(0.05, S.fuel - dt * 0.00002 * (1 + S.load * 3)); }
    lampM.emissiveIntensity = S.running ? 1.2 : 0;
    gaugeT += dt; if (gaugeT > 0.15) { gaugeT = 0; drawGauges(); }
    if (audio && S.running) audio.engine.set(S.rpm, S.load);
  };
  T.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return api;
}
