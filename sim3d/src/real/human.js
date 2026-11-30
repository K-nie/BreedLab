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
  const shirtTint = new THREE.Color(0x8fa8c2), trouserTint = new THREE.Color(0x8c9878);
  new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(ASSET_ROOT.url + "models/researcher.glb").then(g => {
    const m = g.scene; m.traverse(o => { if (o.isBone) bones[o.name] = o;
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
        const n = (o.material.name || o.name).toLowerCase();
        if (n.includes("polo")) o.material.color.copy(shirtTint);           // a pale blue work shirt
        if (n.includes("wool_pants")) o.material.color.copy(trouserTint);   // olive work trousers
        // the exporter marks every MakeHuman material as blended; only the hair cards need alpha, and they use a cut-out
        o.material.transparent = false; o.material.depthWrite = true; o.material.side = THREE.FrontSide;
        if (n.includes("eyelash") || n.includes("eyebrow") || n.includes("afro")) { o.material.alphaTest = 0.45; o.material.side = THREE.DoubleSide; }
        if (n.includes("boots")) o.userData.boots = true; } });
    root.add(m);
    mixer = new THREE.AnimationMixer(m);
    for (const c of g.animations) { const a = mixer.clipAction(c); a.enabled = true; a.setEffectiveWeight(0); a.play(); actions[c.name] = a; }
    for (const id of ["pickup", "interact", "sit_enter"]) if (actions[id]) { actions[id].setLoop(THREE.LoopOnce, 1); actions[id].clampWhenFinished = true; actions[id].stop(); }
    actions.idle && actions.idle.setEffectiveWeight(1);
    hatHolder = new THREE.Group(); (bones.head || m).add(hatHolder);
    f.ready = true; if (f.ppe.hat) addHat(); onReady && onReady(f);
  });
  function addHat() { if (!hatHolder || hatHolder.children.length) return;
    model("fishermans_hat").then(h => { const b = new THREE.Box3().setFromObject(h), s = new THREE.Vector3(); b.getSize(s); const k = 0.33 / Math.max(s.x, s.z);
      h.scale.setScalar(k); const b2 = new THREE.Box3().setFromObject(h), c = new THREE.Vector3(); b2.getCenter(c);
      // the head bone points up its own +y; sit the hat on the crown
      h.position.set(-c.x, 0.09 - b2.min.y, -c.z + 0.01); hatHolder.add(h); }); }
  f.wear = id => { f.ppe[id] = true; if (id === "hat") addHat(); };   // boots and gloves are part of the outfit model
  f.doReach = () => { playOnce(Math.random() < 0.5 ? "interact" : "pickup", 0.9); };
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
    if (f.oneShot) { f.oneShot.t += dt; const o = f.oneShot, fade = Math.min(1, o.t / 0.15, (o.dur - o.t) / 0.25);
      if (o.t >= o.dur) { actions[o.name].stop(); f.oneShot = null; } else { for (const k in T) T[k] *= 1 - fade * 0.85; T[o.name] = fade; } }
    blendTo(T, dt, f.oneShot ? 30 : 8);
    mixer.update(dt);
    if (f.sit > 0.5 && wheel.k > 0.5 && bones.spine_03) bones.spine_03.rotation.y += wheel.steer * 0.12;
    if (f.lookDown && bones.head) bones.head.rotation.x += f.lookDown;
  };
  f.setArmsWheel = (k, steer) => { wheel.k = k; wheel.steer = steer; };
  // the climbing code raises the right arm; keep a harmless stand-in
  f.arms = [{ sh: new THREE.Object3D() }, { sh: new THREE.Object3D() }]; f.legs = [];
  return f;
}
