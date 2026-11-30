/* The farmer / researcher: an articulated figure with a walk cycle, reach, climb and seated poses.
 * Clothing uses photo-scanned fabric textures; boots, gloves and hat appear when picked up.
 * Copyright (c) 2026 Benjamin Narh-Madey. All rights reserved. */
import * as THREE from "three";
import { pbr, model, canvasTex } from "./assets.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
const joint = (r, mat) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mat); m.castShadow = true; return m; };

function limb(len, r0, r1, mat, segs = 14) {   // tapered limb hanging down from its joint (origin)
  const pts = []; const n = 12;
  for (let i = 0; i <= n; i++) { const t = i / n; const r = r0 + (r1 - r0) * t; const cap = Math.sin(Math.min(1, Math.min(t, 1 - t) * 8) * Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(0.001, r * (0.35 + 0.65 * cap) * (1 + 0.06 * Math.sin(t * Math.PI))), -t * len)); }
  pts.reverse(); const g = new THREE.LatheGeometry(pts, segs); const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m;
}
/* Skinned limb: one continuous tube along -y over a bone chain, so knees and elbows bend smoothly
 * with no visible ball joints. joints = distances of each bone from the top; prof(t) gives radius. */
function skinLimb(total, prof, mat, bones, joints, from = 0, to = total, segs = 18, blend = 0.05) {
  const pts = [], n = 28;
  for (let i = 0; i <= n; i++) { const t = i / n, d = from + (to - from) * t; const cap = Math.sin(Math.min(1, Math.min(t, 1 - t) * 10) * Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(0.001, prof(d / total) * (0.3 + 0.7 * cap)), -d)); }
  pts.reverse(); const g = new THREE.LatheGeometry(pts, segs); const pos = g.attributes.position, N = pos.count;
  const si = new Uint16Array(N * 4), sw = new Float32Array(N * 4);
  for (let v = 0; v < N; v++) { const d = -pos.getY(v); let a = 0, b = 0, w = 0;
    for (let j = 0; j < joints.length; j++) { const J = joints[j];
      if (d >= J + blend) { a = j + 1; b = j + 1; w = 0; }
      else if (d > J - blend) { const x = (d - (J - blend)) / (2 * blend), sm = x * x * (3 - 2 * x); a = j; b = j + 1; w = sm; break; }
      else break; }
    si[v * 4] = a; si[v * 4 + 1] = b; sw[v * 4] = 1 - w; sw[v * 4 + 1] = w; }
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
  const m = new THREE.SkinnedMesh(g, mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m;
}
function boneChain(parent, joints) { const bs = [new THREE.Bone()]; parent.add(bs[0]); let prev = 0;
  joints.forEach(J => { const b = new THREE.Bone(); b.position.y = -(J - prev); bs[bs.length - 1].add(b); bs.push(b); prev = J; }); return bs; }
export function buildFarmer(scene) {
  const skin = new THREE.MeshStandardMaterial({ color: 0x5b3a29, roughness: 0.52 });
  const plaid = canvasTex(256, 256, (c, W) => { c.fillStyle = "#4f6f8f"; c.fillRect(0, 0, W, W);
    for (let i = 0; i < W; i += 32) { c.fillStyle = "rgba(240,236,220,.35)"; c.fillRect(i, 0, 6, W); c.fillRect(0, i, W, 6); c.fillStyle = "rgba(30,40,60,.35)"; c.fillRect(i + 14, 0, 10, W); c.fillRect(0, i + 14, W, 10); }
    for (let i = 0; i < 4000; i++) { c.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`; c.fillRect(Math.random() * W, Math.random() * W, 2, 1); } });
  plaid.wrapS = plaid.wrapT = THREE.RepeatWrapping; plaid.repeat.set(3, 3);
  const shirt = pbr("denim_fabric", 4, 4, { color: 0xffffff }); shirt.map = plaid; shirt.normalScale.set(0.5, 0.5);
  const jeans = pbr("denim_fabric", 3, 6, { color: 0x8a8f9a });
  const shoe = new THREE.MeshStandardMaterial({ color: 0x5c4a3a, roughness: 0.8 }), boot = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.35 });
  const glove = pbr("fabric_leather_01", 2, 2, { color: 0xd8c27a }); glove.roughness = 0.85;
  const hair = new THREE.MeshStandardMaterial({ color: 0x111010, roughness: 0.95 });

  const root = new THREE.Group(); root.name = "farmer"; scene.add(root);
  const hips = new THREE.Group(); hips.position.y = 0.93; root.add(hips);
  const pelvis = limb(0.2, 0.165, 0.16, jeans, 18); pelvis.scale.set(1.05, 1, 0.72); pelvis.position.y = 0.11; hips.add(pelvis);
  const spine = new THREE.Group(); spine.position.y = 0.08; hips.add(spine);
  const torsoPts = [[0.001, 0], [0.152, 0.01], [0.158, 0.12], [0.172, 0.28], [0.19, 0.4], [0.188, 0.46], [0.15, 0.515], [0.075, 0.55], [0.001, 0.56]].map(([r, y]) => new THREE.Vector2(r, y));
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPts, 22), shirt); torso.scale.set(1.12, 1, 0.66); torso.castShadow = true; spine.add(torso);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.018, 6, 28), new THREE.MeshStandardMaterial({ color: 0x2a1d14, roughness: 0.5 })); belt.rotation.x = Math.PI / 2; belt.scale.set(1.1, 0.68, 1); belt.position.y = 0.02; spine.add(belt);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.02, 6, 18), shirt); collar.rotation.x = Math.PI / 2; collar.position.y = 0.55; spine.add(collar);
  // shirt details: placket, buttons, chest pocket
  const placket = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.46, 0.006), shirt); placket.position.set(0, 0.29, 0.125); placket.rotation.x = -0.06; spine.add(placket);
  const btnM = new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.35 });
  for (let k = 0; k < 5; k++) { const bt = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 10), btnM); bt.rotation.x = Math.PI / 2; bt.position.set(0, 0.1 + k * 0.09, 0.129 - Math.max(0, k - 2) * 0.004); spine.add(bt); }
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.095, 0.008), shirt); pocket.position.set(0.075, 0.38, 0.122); pocket.rotation.set(-0.12, 0.25, 0); spine.add(pocket);
  const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.06, 6), new THREE.MeshStandardMaterial({ color: 0x1a3d8f, roughness: 0.3 })); pen.position.set(0.09, 0.43, 0.125); spine.add(pen);
  const neck = new THREE.Group(); neck.position.y = 0.55; spine.add(neck);
  const neckM = limb(0.09, 0.052, 0.048, skin); neckM.rotation.x = Math.PI; neck.add(neckM);
  const head = new THREE.Group(); head.position.y = 0.075; neck.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.105, 28, 22), skin); skull.scale.set(0.9, 1.08, 1.0); skull.position.set(0, 0.11, 0.0); skull.castShadow = true; head.add(skull);
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.078, 20, 14), skin); jaw.scale.set(0.92, 0.85, 0.9); jaw.position.set(0, 0.06, 0.012); head.add(jaw);
  const lips = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.005, 6, 14), new THREE.MeshStandardMaterial({ color: 0x3e2219, roughness: 0.5 })); lips.scale.set(1.3, 0.5, 1); lips.position.set(0, 0.06, 0.087); head.add(lips);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.045, 10), skin); nose.position.set(0, 0.1, 0.11); nose.rotation.x = Math.PI / 2.3; head.add(nose);
  for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), skin); ear.scale.set(0.45, 1, 0.8); ear.position.set(s * 0.093, 0.105, -0.005); head.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), new THREE.MeshStandardMaterial({ color: 0x0c0a09, roughness: 0.15 })); eye.position.set(s * 0.034, 0.125, 0.096); head.add(eye);
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 10), new THREE.MeshStandardMaterial({ color: 0xe9e2d6, roughness: 0.2 })); white.scale.set(1.2, 0.75, 0.6); white.position.set(s * 0.034, 0.125, 0.088); head.add(white);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.005, 0.026, 3, 6), hair); brow.rotation.z = Math.PI / 2 + s * 0.12; brow.position.set(s * 0.035, 0.146, 0.097); head.add(brow);
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), skin); lid.scale.set(1.15, 0.8, 0.8); lid.position.set(s * 0.034, 0.128, 0.087); head.add(lid); }
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.108, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), hair); hairCap.scale.set(0.92, 1.05, 1.02); hairCap.position.set(0, 0.125, -0.008); head.add(hairCap);
  const hatHolder = new THREE.Group(); hatHolder.position.set(0, 0.19, 0); head.add(hatHolder);
  // arms: shoulder -> elbow -> wrist, sleeve rolled just below the elbow, bare forearm
  const arms = [-1, 1].map(s => { const sh = new THREE.Group(); sh.position.set(s * 0.2, 0.47, 0); spine.add(sh);
    const delt = new THREE.Mesh(new THREE.SphereGeometry(0.062, 18, 14), shirt); delt.scale.set(0.9, 0.78, 0.95); delt.position.set(-s * 0.015, -0.005, 0); sh.add(delt);
    const J = [0.3, 0.57], bs = boneChain(sh, J), skel = new THREE.Skeleton(bs);
    const armR = t => { const d = t * 0.57; return 1.14 * (d < 0.3 ? 0.056 - 0.012 * d / 0.3 + 0.006 * Math.sin(d / 0.3 * Math.PI) : 0.043 - 0.013 * (d - 0.3) / 0.27 + 0.005 * Math.sin(Math.min(1, (d - 0.3) / 0.12) * Math.PI / 2) * (1 - (d - 0.3) / 0.27)); };
    const sleeve = skinLimb(0.57, t => armR(t) + 0.006, shirt, bs, J, 0, 0.35); sh.add(sleeve); sleeve.bind(skel);
    const fore = skinLimb(0.57, armR, skin, bs, J, 0.31, 0.575); sh.add(fore); fore.bind(skel);
    const el = bs[1], wr = bs[2];
    const roll = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.015, 8, 22), shirt); roll.rotation.x = Math.PI / 2; roll.position.y = -0.045; roll.scale.set(1, 1, 1.3); el.add(roll);
    // hand: palm, four fingers in two segments, thumb
    const palm = new THREE.Mesh(new RoundedBoxGeometry(0.028, 0.08, 0.072, 3, 0.012), skin); palm.position.y = -0.04; wr.add(palm);
    const hand = [palm];
    for (let k = 0; k < 4; k++) { const z = 0.026 - k * 0.017, L = [0.042, 0.047, 0.044, 0.036][k];
      const f1 = limb(L, 0.0085, 0.0075, skin, 8); f1.position.set(0, -0.078, z); f1.rotation.x = 0.06 * (k - 1.5); f1.rotation.z = -s * 0.15; wr.add(f1);
      const f2 = limb(L * 0.75, 0.0075, 0.006, skin, 8); f2.position.y = -L; f2.rotation.z = -s * 0.35; f1.add(f2); hand.push(f1, f2); }
    const thumb = limb(0.055, 0.011, 0.008, skin, 8); thumb.position.set(-s * 0.006, -0.025, 0.036); thumb.rotation.set(0.5, 0, s * 0.35); wr.add(thumb); hand.push(thumb);
    return { sh, el, wr, hand }; });
  // legs: hip -> knee -> ankle in one continuous trouser leg
  const legs = [-1, 1].map(s => { const hp = new THREE.Group(); hp.position.set(s * 0.09, 0.02, 0); hips.add(hp);
    const J = [0.45, 0.87], bs = boneChain(hp, J), skel = new THREE.Skeleton(bs);
    const legR = t => { const d = t * 0.87; return 1.1 * (d < 0.45 ? 0.098 - 0.03 * d / 0.45 : 0.066 - 0.012 * Math.sin(Math.min(1, (d - 0.45) / 0.42) * Math.PI) * 0.6 + 0.004 * (d - 0.45) / 0.42); };
    const trouser = skinLimb(0.87, legR, jeans, bs, J, -0.04, 0.88, 20, 0.07); hp.add(trouser); trouser.bind(skel);
    const kn = bs[1], an = bs[2];
    const shoeG = new THREE.Group(); an.add(shoeG);
    const sole = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.035, 0.28, 2, 0.012), new THREE.MeshStandardMaterial({ color: 0x2b2420, roughness: 0.9 })); sole.position.set(0, -0.05, 0.05); shoeG.add(sole);
    const upper = new THREE.Mesh(new THREE.SphereGeometry(0.06, 18, 12), shoe); upper.scale.set(0.84, 0.62, 2.0); upper.position.set(0, -0.02, 0.05); shoeG.add(upper);
    const bootM = limb(0.32, 0.06, 0.057, boot); bootM.position.y = 0.3; bootM.visible = false; an.add(bootM);
    return { hp, kn, an, upper, bootM }; });
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

  const f = { root, head, yaw: 0, vel: 0, phase: 0, sit: 0, reach: 0, reachT: 0, climb: -1, ppe: {}, pose: "walk" };
  f.wear = id => { f.ppe[id] = true;
    if (id === "boots") legs.forEach(l => { l.bootM.visible = true; l.upper.material = boot; });
    if (id === "gloves") arms.forEach(a => { a.hand.forEach(m => { m.material = glove; }); const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.07, 16, 1, true), glove); cuff.material.side = THREE.DoubleSide; cuff.position.y = -0.0; a.wr.add(cuff); });
    if (id === "hat") model("fishermans_hat").then(h => { const b = new THREE.Box3().setFromObject(h), s = new THREE.Vector3(); b.getSize(s); const k = 0.34 / Math.max(s.x, s.z);
      h.scale.setScalar(k); const b2 = new THREE.Box3().setFromObject(h); const c = new THREE.Vector3(); b2.getCenter(c); h.position.set(-c.x, -b2.min.y - 0.06, -c.z); hatHolder.add(h); }); };
  f.doReach = () => { f.reachT = 0.7; };
  f.update = (dt, t) => {
    const speed = Math.abs(f.vel); f.phase += speed * dt * 2.6;
    const k = Math.min(1, speed / 1.4) * (1 - f.sit), run = Math.max(0, speed - 1.6) / 2;
    const p = f.phase, br = Math.sin(t * 1.6) * 0.01;
    if (f.reachT > 0) f.reachT -= dt; const rc = Math.max(0, Math.sin(Math.max(0, f.reachT) / 0.7 * Math.PI));
    hips.position.y = 0.93 - Math.abs(Math.cos(p)) * 0.028 * k + 0.012 * k - f.sit * 0.42;
    hips.rotation.y = Math.sin(p) * 0.08 * k; spine.rotation.y = -Math.sin(p) * 0.14 * k; spine.rotation.x = 0.05 * k + run * 0.15 + br + f.sit * -0.05;
    legs.forEach((l, i) => { const ph = p + i * Math.PI, sw = Math.sin(ph);
      const walkT = -sw * 0.5 * k, walkK = Math.max(0, Math.sin(ph + 1.4)) * 0.85 * k + 0.04;
      l.hp.rotation.x = walkT * (1 - f.sit) - f.sit * 1.45; l.kn.rotation.x = walkK * (1 - f.sit) + f.sit * 1.5;
      l.an.rotation.x = (-Math.max(0, -Math.sin(ph + 0.3)) * 0.35 * k + Math.max(0, Math.sin(ph - 0.6)) * 0.25 * k) * (1 - f.sit) - f.sit * 0.1; l.hp.rotation.z = (i ? -1 : 1) * 0.02; });
    arms.forEach((a, i) => { const ph = p + (i ? 0 : Math.PI), sw = Math.sin(ph);
      let shX = sw * 0.42 * k, elX = -(0.18 + Math.max(0, sw) * 0.35 * k), shZ = (i ? -1 : 1) * 0.06;
      if (f.sit > 0) { shX = shX * (1 - f.sit) - f.sit * 0.85; elX = elX * (1 - f.sit) - f.sit * 0.55; }
      if (i === 1) { shX = shX * (1 - rc) - rc * 1.25; elX = elX * (1 - rc) - rc * 0.25; }
      a.sh.rotation.x = shX + br; a.el.rotation.x = elX; a.sh.rotation.z = shZ + (i ? -1 : 1) * f.sit * 0.12; a.wr.rotation.x = -0.1; });
    head.rotation.y = -spine.rotation.y * 0.6; head.rotation.x = -0.04 + (f.lookDown || 0);
    root.rotation.y = f.yaw;
  };
  f.setArmsWheel = (k, steer) => { arms.forEach((a, i) => { a.sh.rotation.x = -0.95 * k; a.el.rotation.x = -0.75 * k; a.sh.rotation.z = (i ? -1 : 1) * (0.25 + steer * (i ? 1 : -1) * 0.25) * k; }); };
  f.arms = arms; f.legs = legs; f.hips = hips; f.spine = spine;
  return f;
}
