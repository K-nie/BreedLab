/* The researcher as a game character: a MakeHuman body (CC0) on a game-engine skeleton with motion-captured
 * clips from the Quaternius Universal Animation Library (CC0), blended by a small state machine.
 * Same interface as the older procedural figure, so the simulation code does not change.
 * Copyright (c) 2026 Benjamin Narh-Madey. All rights reserved. */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { ASSET_ROOT, model } from "./assets.js";

// speeds (m/s) at which each locomotion clip looks right with no foot sliding
const GAIT = [{ name: "idle", v: 0 }, { name: "walk", v: 1.45 }, { name: "jog", v: 3.4 }, { name: "sprint", v: 6.0 }];

export function buildHuman(scene, onReady) {
  const root = new THREE.Group(); root.name = "researcher"; scene.add(root);
  const f = { root, yaw: 0, vel: 0, phase: 0, sit: 0, ppe: {}, ready: false, lookDown: 0, oneShot: null };
  let mixer = null, actions = {}, bones = {}, hatHolder = null, current = "idle", wheel = { k: 0, steer: 0 };
  const gear = { boots: [], gloves: [], shoes: [] };   // meshes that change with the safety gear he has put on
  const shirtTint = new THREE.Color(0x8fa8c2), trouserTint = new THREE.Color(0x8c9878);
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(ASSET_ROOT.url + "models/researcher.glb").then(g => {
    const m = g.scene; m.traverse(o => { if (o.isBone) bones[o.name] = o;
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
        const n = (o.material.name || o.name).toLowerCase();
        if (n.includes("polo")) o.material.color.copy(shirtTint);           // a pale blue work shirt
        if (n.includes("wool_pants")) o.material.color.copy(trouserTint);   // olive work trousers
        // the exporter marks every MakeHuman material as blended; only the hair cards need alpha, and they use a cut-out
        o.material.transparent = false; o.material.depthWrite = true; o.material.side = THREE.FrontSide;
        if (n.includes("polo") || n.includes("wool_pants")) o.material.side = THREE.DoubleSide;   // no see-through gaps at hems and cuffs
        if (n.includes("eyelash") || n.includes("eyebrow") || n.includes("afro")) { o.material.alphaTest = 0.45; o.material.side = THREE.DoubleSide; }
        if (n.includes("boots")) gear.boots.push(o);
        if (n.includes("gloves")) { gear.gloves.push(o); o.material.color.setHex(0xd8c49a); }   // tan leather work gloves
        if (n.includes("shoes")) gear.shoes.push(o); } });
    root.add(m);
    mixer = new THREE.AnimationMixer(m);
    for (const c of g.animations) { const a = mixer.clipAction(c); a.enabled = true; a.setEffectiveWeight(0); a.play(); actions[c.name] = a; }
    for (const id of ["pickup", "interact", "sit_enter"]) if (actions[id]) { actions[id].setLoop(THREE.LoopOnce, 1); actions[id].clampWhenFinished = true; actions[id].stop(); }
    actions.idle && actions.idle.setEffectiveWeight(1);
    hatHolder = new THREE.Group(); (bones.head || m).add(hatHolder);
    f.ready = true; showGear(); onReady && onReady(f);
  });
  function addHat() { if (!hatHolder || hatHolder.children.length) return;
    model("fishermans_hat").then(h => { const b = new THREE.Box3().setFromObject(h), s = new THREE.Vector3(); b.getSize(s); const k = 0.33 / Math.max(s.x, s.z);
      h.scale.setScalar(k); const b2 = new THREE.Box3().setFromObject(h), c = new THREE.Vector3(); b2.getCenter(c);
      // the head bone points up its own +y; sit the hat on the crown
      h.position.set(-c.x, 0.09 - b2.min.y, -c.z + 0.01); hatHolder.add(h); }); }
  // he starts in ordinary shoes, bare hands and no hat; each item shows only once he has picked it up
  function showGear() { for (const o of gear.boots) o.visible = !!f.ppe.boots; for (const o of gear.shoes) o.visible = !f.ppe.boots;
    for (const o of gear.gloves) o.visible = !!f.ppe.gloves; if (f.ppe.hat) addHat(); else if (hatHolder) hatHolder.clear(); }
  f.wear = id => { f.ppe[id] = true; showGear(); };
  f.setGear = ppe => { f.ppe = { ...(ppe || {}) }; showGear(); };
  f.doReach = () => {};   // reaching is done by f.reach with arm IK
  f.kneel = on => { f.kneeling = on; };
  function playOnce(name, speed = 1) { const a = actions[name]; if (!a) return; a.reset(); a.setEffectiveTimeScale(speed); a.setEffectiveWeight(1); a.play();
    f.oneShot = { name, t: 0, dur: a.getClip().duration / speed }; }
  // smooth weights towards targets each frame (a cheap blend tree)
  const w = {};
  function blendTo(targets, dt, rate = 8) { for (const k in actions) { const want = targets[k] || 0; w[k] = w[k] ?? 0; w[k] += (want - w[k]) * Math.min(1, dt * rate); actions[k].setEffectiveWeight(w[k]); } }
  f.update = (dt, t) => {
    root.rotation.y = f.yaw;
    if (!mixer) return;
    const v = Math.abs(f.vel), T = {};
    if (f.sit > 0.5) { T[wheel.k > 0.5 ? "drive" : "sit"] = 1; }
    else if (f.kneeling) T.kneel = 1;
    else {
      // pick the two gait clips around the current speed and cross-fade between them; scale playback to the speed
      let i = 0; while (i < GAIT.length - 2 && v > GAIT[i + 1].v) i++;
      const a = GAIT[i], b = GAIT[i + 1], k = Math.max(0, Math.min(1, (v - a.v) / (b.v - a.v)));
      T[a.name] = 1 - k; T[b.name] = k;
      for (const g of GAIT) if (g.v > 0 && actions[g.name]) actions[g.name].setEffectiveTimeScale(Math.max(0.6, Math.min(1.6, v / g.v)));
    }
    if (f.crouch > 0.01 && actions.crouch_idle && !(f.sit > 0.5)) { for (const k in T) T[k] *= 1 - f.crouch; T.crouch_idle = (T.crouch_idle || 0) + f.crouch; }
    if (f.oneShot) { f.oneShot.t += dt; const o = f.oneShot, fade = Math.min(1, o.t / 0.15, (o.dur - o.t) / 0.25);
      if (o.t >= o.dur) { actions[o.name].stop(); f.oneShot = null; } else { for (const k in T) T[k] *= 1 - fade * 0.85; T[o.name] = fade; } }
    blendTo(T, dt, f.oneShot ? 30 : f.reachTask ? 10 : 6);
    mixer.update(dt);
    if (f.lookDown && bones.head) bones.head.rotation.x += f.lookDown;
    procedural(dt, t);
  };
  f.actions = () => actions;
  // ---------------------------------------------------------------- procedural layer on top of the clips
  // Two-bone arm IK puts the hands on real grip points (handles, switches, the wheel, a load), fingers close
  // on what they hold, the head turns to what he is about to use, and the spine leans and breathes.
  const V = () => new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), UP = new THREE.Vector3(0, 1, 0);
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qr = new THREE.Quaternion(), rootQ = new THREE.Quaternion();
  const dv = V(), v1 = V(), v2 = V(), v3 = V(), v4 = V(), fw = V(), rt = V(), rp = V();
  const len = {};
  function aim(bone, dir) { bone.updateMatrixWorld(true); bone.getWorldQuaternion(qa); dv.copy(Y).applyQuaternion(qa);
    qb.setFromUnitVectors(dv, dir).multiply(qa); bone.parent.getWorldQuaternion(qa); bone.quaternion.copy(qa.invert().multiply(qb)); bone.updateMatrixWorld(true); }
  function turnWorld(bone, q, k) { // rotate a bone in world space by part k of rotation q
    qr.identity().slerp(q, k); bone.updateMatrixWorld(true); bone.getWorldQuaternion(qa); qb.copy(qr).multiply(qa);
    bone.parent.getWorldQuaternion(qa); bone.quaternion.copy(qa.invert().multiply(qb)); bone.updateMatrixWorld(true); }
  function bodyFrame() { root.updateMatrixWorld(true); root.getWorldQuaternion(rootQ); fw.set(0, 0, 1).applyQuaternion(rootQ); rt.set(-1, 0, 0).applyQuaternion(rootQ); root.getWorldPosition(rp); }
  function armIK(sd, T, wgt) { const ua = bones["upperarm_" + sd], la = bones["lowerarm_" + sd], ha = bones["hand_" + sd]; if (!ua || !la || !ha || wgt <= 0.001) return;
    if (!len[sd]) { ua.updateMatrixWorld(true); const a = ua.getWorldPosition(V()), b = la.getWorldPosition(V()), c = ha.getWorldPosition(V()); len[sd] = [a.distanceTo(b), b.distanceTo(c)]; }
    const [A, B] = len[sd], q0u = ua.quaternion.clone(), q0l = la.quaternion.clone();
    ua.updateMatrixWorld(true); const S = ua.getWorldPosition(v1); const d = v2.copy(T).sub(S); const dist = Math.max(0.08, Math.min((A + B) * 0.995, d.length())); const dir = d.normalize();
    const side = sd === "l" ? -1 : 1;   // l is on the body's left (-right)
    const pole = v3.copy(UP).multiplyScalar(-1).addScaledVector(rt, side * 0.7).addScaledVector(fw, -0.35); pole.addScaledVector(dir, -pole.dot(dir));
    if (pole.lengthSq() < 1e-6) pole.copy(rt).multiplyScalar(side); pole.normalize();
    const cosA = Math.max(-1, Math.min(1, (A * A + dist * dist - B * B) / (2 * A * dist))), sinA = Math.sqrt(1 - cosA * cosA);
    const elbow = v4.copy(S).addScaledVector(dir, A * cosA).addScaledVector(pole, A * sinA);
    aim(ua, dv.copy(elbow).sub(S).normalize()); const hand = V().copy(S).addScaledVector(dir, dist); aim(la, hand.sub(elbow).normalize());
    if (wgt < 0.999) { ua.quaternion.slerpQuaternions(q0u, ua.quaternion.clone(), wgt); la.quaternion.slerpQuaternions(q0l, la.quaternion.clone(), wgt); ua.updateMatrixWorld(true); } }
  // fingers curl about their own x axis
  const FINGERS = ["index", "middle", "ring", "pinky"], curlQ = new THREE.Quaternion();
  function curl(sd, k) { if (k <= 0.01) return; for (const fn of [...FINGERS, "thumb"]) for (let j = 1; j <= 3; j++) { const b = bones[`${fn}_0${j}_${sd}`]; if (!b) continue;
    const ang = (fn === "thumb" ? (j === 1 ? 0.15 : 0.45) : j === 1 ? 0.95 : 1.05) * k * f.curlSign; curlQ.setFromAxisAngle(f.curlAxis, ang); b.quaternion.multiply(curlQ); } }
  f.curlAxis = new THREE.Vector3(1, 0, 0); f.curlSign = 1;
  // reaching for something: turn to it, bend or crouch if it is low, close the hand on it, act, let go
  const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
  f.reach = o => { f.reachTask = { t: 0, gripped: false, ...o, side: null, crouchTo: 0 }; };
  f.busy = () => !!f.reachTask;
  const look = { yaw: 0, pitch: 0 }, lean = { roll: 0, pitch: 0, yaw0: 0, v0: 0 };
  function procedural(dt, t) {
    bodyFrame(); const seated = f.sit > 0.5;
    // reach task
    const R = f.reachTask; let reachW = 0, reachT = null, reachSide = null;
    if (R) { R.t += dt; const T = R.at(); const tR = R.dur || 0.42, tHold = 0.1, tFollow = R.follow ?? 0.2, tRel = 0.38;
      if (!R.side) { const rel = v1.copy(T).sub(rp); R.side = rel.dot(rt) >= 0 ? "r" : "l"; const h = T.y - rp.y; R.crouchTo = h < 0.75 ? Math.min(0.8, (0.95 - h) / 0.6) : 0; R.bend = h < 1.15 && h >= 0.75 ? (1.15 - h) / 0.4 : 0; }
      if (!seated) { const want = Math.atan2(T.x - rp.x, T.z - rp.z); let d = want - f.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; if (R.t < tR) f.yaw += d * Math.min(1, dt * 8) * (Math.abs(d) > 0.5 ? 1 : 0.6); }
      if (R.t < tR) reachW = ease(R.t / tR); else if (R.t < tR + tHold + tFollow) reachW = 1; else reachW = 1 - ease((R.t - tR - tHold - tFollow) / tRel);
      if (!R.gripped && R.t >= tR + tHold * 0.5) { R.gripped = true; R.onGrip && R.onGrip(bones["hand_" + R.side]); }
      if (R.t >= tR + tHold + tFollow + tRel) { f.reachTask = null; R.onDone && R.onDone(); }
      reachT = T; reachSide = R.side; f.crouch = (R.crouchTo || 0) * Math.min(1, reachW * 1.4); }
    else if (!f.lowering) f.crouch = Math.max(0, (f.crouch || 0) - dt * 3);
    // posture: lean into turns and speed changes, breathe when still, bend the back to reach mid-height things
    const sp = bones.spine_01, sp2 = bones.spine_02, sp3 = bones.spine_03;
    if (sp && sp2 && sp3 && !seated) { let yr = f.yaw - lean.yaw0; while (yr > Math.PI) yr -= 2 * Math.PI; while (yr < -Math.PI) yr += 2 * Math.PI; lean.yaw0 = f.yaw;
      const v = Math.abs(f.vel), acc = (v - lean.v0) / Math.max(dt, 1e-3); lean.v0 = v;
      lean.roll += (Math.max(-0.14, Math.min(0.14, -yr / Math.max(dt, 1e-3) * 0.035 * Math.min(1, v / 2))) - lean.roll) * Math.min(1, dt * 5);
      lean.pitch += (Math.max(-0.08, Math.min(0.1, acc * 0.02)) - lean.pitch) * Math.min(1, dt * 4);
      const breathe = Math.sin(t * 1.7) * 0.018 * (1 - Math.min(1, v));
      const bend = (R && R.bend ? R.bend * reachW * 0.45 : 0) + (f.carry === "hold" ? -0.06 : f.carry === "push" ? 0.12 : 0);
      qr.setFromAxisAngle(fw, lean.roll); turnWorld(sp, qr, 1);
      qr.setFromAxisAngle(rt, lean.pitch + bend * 0.5 + breathe); turnWorld(sp2, qr, 1); qr.setFromAxisAngle(rt, bend * 0.5 - breathe * 0.5); turnWorld(sp3, qr, 1); }
    // head looks at the thing in hand, else the thing ahead he could use
    const tgt = reachT || f.lookAt; const head = bones.head, neck = bones.neck_01;
    if (head && neck) { let wy = 0, wp = 0;
      if (tgt) { head.updateMatrixWorld(true); const hp = head.getWorldPosition(v1), d = v2.copy(tgt).sub(hp); const lx = d.dot(rt), lz = d.dot(fw), ly = d.y;
        wy = Math.max(-1.1, Math.min(1.1, Math.atan2(-lx, lz))); wp = Math.max(-0.55, Math.min(0.45, Math.atan2(ly, Math.hypot(lx, lz)))); if (lz < -0.2 && Math.abs(lx) < 0.3) wy = 0; }
      else if (seated && wheel.k > 0.5) wy = wheel.steer * 0.5;
      look.yaw += (wy - look.yaw) * Math.min(1, dt * 5); look.pitch += (wp - look.pitch) * Math.min(1, dt * 5);
      const dir = v3.copy(fw).applyAxisAngle(UP, look.yaw); const ax = v4.crossVectors(dir, UP).normalize(); dir.applyAxisAngle(ax, look.pitch);
      qb.setFromUnitVectors(fw, dir); const qq = qb.clone(); turnWorld(neck, qq, 0.4); turnWorld(head, qq, 0.6 / 1.0); }
    // hands: driving, carrying, reaching
    const grips = { l: null, r: null }, gw = { l: 0, r: 0 };
    if (seated && wheel.k > 0.5 && f.wheelGrips) { const [gl, gr] = f.wheelGrips(); grips.l = gl; grips.r = gr; gw.l = gw.r = 1; }
    else if (f.carry && f.carryGrips) { const [gl, gr] = f.carryGrips(); grips.l = gl; grips.r = gr; gw.l = gw.r = 1; }
    if (reachT) { grips[reachSide] = reachT; gw[reachSide] = reachW; }
    for (const sd of ["l", "r"]) if (grips[sd]) armIK(sd, grips[sd], gw[sd]);
    for (const sd of ["l", "r"]) curl(sd, sd === reachSide && R ? (R.gripped ? reachW : reachW * 0.3) : gw[sd] && (f.carry || seated) ? 0.9 : 0);
  }
  f.setArmsWheel = (k, steer) => { wheel.k = k; wheel.steer = steer; };
  // the climbing code raises the right arm; keep a harmless stand-in
  f.arms = [{ sh: new THREE.Object3D() }, { sh: new THREE.Object3D() }]; f.legs = [];
  return f;
}
