// BreedLab 3D field station: terrain, sky, trees, stream, buildings, field soil.
// All geometry is built in code (original art, no external models or textures).
// Copyright (c) 2026 Benjamin Narh-Madey. All rights reserved.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// ---------------------------------------------------------------- terrain
// x runs across the field, z runs down the slope towards the viewer (near = +z).
// The real slope is 3%; it is drawn at 5% so that students can see it.
export const SLOPE = 0.05;
export const FIELD = { w: 44, d: 36 };             // ploughable field, metres
export const STREAM_Z = 27;
export function h(x, z) {
  let y = -SLOPE * z + 0.12 * Math.sin(0.11 * x + 0.7) * Math.cos(0.09 * z + 0.3) + 0.05 * Math.sin(0.37 * x + 1.3 * Math.cos(0.21 * z));
  const ds = Math.abs(z - streamZ(x));
  if (ds < 4.5) y -= 0.75 * (1 - (ds / 4.5) ** 2);
  if (Math.abs(x) > FIELD.w / 2 + 2 || Math.abs(z) > FIELD.d / 2 + 2) y += 0.25 * Math.sin(0.05 * x) * Math.cos(0.04 * z) + 0.003 * Math.max(0, Math.abs(x) - 30) ** 1.6 * 0.12;
  return y;
}
export function streamZ(x) { return STREAM_Z + 1.6 * Math.sin(0.045 * x + 0.5) + 0.8 * Math.sin(0.13 * x); }

function rng(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// a plane that follows the terrain
export function groundPatch(x0, x1, z0, z1, sx, sz, lift, mat) {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, sx, sz); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) + (x0 + x1) / 2, z = p.getZ(i) + (z0 + z1) / 2; p.setXYZ(i, x, h(x, z) + lift, z); }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); return m;
}

// ---------------------------------------------------------------- soil texture (redrawn as the land is ploughed)
export function makeSoil(seed) {
  const W = 2048, H = Math.round(2048 * FIELD.d / FIELD.w);
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");
  const r = rng(seed);
  const specks = Array.from({ length: 30000 }, () => [r() * W, r() * H, r(), r()]);
  const straws = Array.from({ length: 6000 }, () => [r() * W, r() * H, r() * Math.PI, 8 + r() * 18, r()]);
  const clods = Array.from({ length: 6000 }, () => [r() * W, r() * H, 1.5 + r() * 4, r()]);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  function toPx(x, z) { return [(x / FIELD.w + 0.5) * W, (z / FIELD.d + 0.5) * H]; }
  function draw(ploughed) { // ploughed: 0..1 from the far edge (top) to the near edge
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#b08a5b"); g.addColorStop(1, "#8f6a40");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // large soft colour variation
    for (let k = 0; k < 40; k++) { const x = (k * 397) % W, y = (k * 263) % H; const rg = ctx.createRadialGradient(x, y, 0, x, y, 240);
      rg.addColorStop(0, k % 2 ? "rgba(70,45,22,0.10)" : "rgba(200,160,110,0.10)"); rg.addColorStop(1, "rgba(0,0,0,0)"); ctx.fillStyle = rg; ctx.fillRect(x - 240, y - 240, 480, 480); }
    // wet patch near the stream (right, near edge)
    const [wx, wy] = toPx(12, 13.5); const wg = ctx.createRadialGradient(wx, wy, 10, wx, wy, 300);
    wg.addColorStop(0, "rgba(45,30,18,0.75)"); wg.addColorStop(0.6, "rgba(55,38,22,0.35)"); wg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.save(); ctx.translate(wx, wy); ctx.scale(1.6, 0.7); ctx.translate(-wx, -wy); ctx.fillStyle = wg; ctx.fillRect(wx - 320, wy - 320, 640, 640); ctx.restore();
    const py = ploughed * H;
    // maize stubble on the part not yet ploughed
    ctx.lineCap = "round";
    straws.forEach(([x, y, a, l, c]) => { if (y < py) return; ctx.strokeStyle = c < 0.5 ? "rgba(214,190,130,0.85)" : "rgba(170,140,85,0.8)"; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke(); });
    for (let k = 0; k < 220; k++) { const x = ((k * 61) % 22) * (W / 22) + 20, y = Math.floor(k / 22) * (H / 10) + 30; if (y < py) continue;
      ctx.fillStyle = "rgba(196,170,112,0.95)"; ctx.fillRect(x - 4, y - 4, 8, 8); }
    // ploughed part: dark turned soil with furrows across the slope
    if (py > 0) {
      ctx.fillStyle = "rgba(92,60,32,0.55)"; ctx.fillRect(0, 0, W, py);
      for (let y = 4; y < py; y += 11) { const wob = 1.5 * Math.sin(y * 0.37); ctx.fillStyle = "rgba(55,34,16,0.45)"; ctx.fillRect(0, y + wob, W, 3.2); ctx.fillStyle = "rgba(190,145,95,0.28)"; ctx.fillRect(0, y - 3 + wob, W, 2); }
      clods.forEach(([x, y, s, c]) => { if (y > py) return; ctx.fillStyle = c < 0.5 ? "rgba(70,44,22,0.7)" : "rgba(170,125,80,0.6)"; ctx.beginPath(); ctx.arc(x, y, s, 0, 6.3); ctx.fill(); });
    }
    specks.forEach(([x, y, s, c]) => { ctx.fillStyle = c < 0.5 ? "rgba(60,38,20,0.35)" : "rgba(235,210,170,0.3)"; ctx.fillRect(x, y, 1 + s * 1.5, 1 + s * 1.5); });
    // bund around the field
    ctx.strokeStyle = "rgba(80,58,30,0.9)"; ctx.lineWidth = 18; ctx.strokeRect(9, 9, W - 18, H - 18);
    tex.needsUpdate = true;
  }
  draw(0);
  return { tex, draw };
}

// ---------------------------------------------------------------- whole landscape
export function buildWorld(scene, tier, seed) {
  const r = rng(seed);
  const out = {};
  // sky dome
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color("#5f9fd6") }, mid: { value: new THREE.Color("#b9dcef") }, bot: { value: new THREE.Color("#efe3c4") } },
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: "uniform vec3 top; uniform vec3 mid; uniform vec3 bot; varying vec3 vP; void main(){ float y = vP.y; vec3 c = y > 0.12 ? mix(mid, top, smoothstep(0.12, 0.7, y)) : mix(bot, mid, smoothstep(-0.05, 0.12, y)); gl_FragColor = vec4(c,1.0); }" });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), skyMat));
  scene.fog = new THREE.Fog("#cfe3ea", 90, 420);
  // sun disc and clouds
  const sun = new THREE.Mesh(new THREE.SphereGeometry(18, 16, 8), new THREE.MeshBasicMaterial({ color: "#fff4cf", fog: false }));
  sun.position.set(260, 330, -620); scene.add(sun);
  const cloudMat = new THREE.MeshLambertMaterial({ color: "#ffffff", emissive: "#e8eef2", emissiveIntensity: 0.55, flatShading: true, fog: false });
  for (let k = 0; k < 9; k++) { const c = new THREE.Group(); const n = 4 + Math.floor(r() * 4);
    for (let j = 0; j < n; j++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(14 + r() * 12, 1), cloudMat); b.position.set(j * 18 - n * 9, r() * 8, r() * 10); b.scale.y = 0.55; c.add(b); }
    c.position.set(-500 + k * 125 + r() * 40, 150 + r() * 90, -560 - r() * 200); scene.add(c); }

  // lights
  const hemi = new THREE.HemisphereLight("#d7ecff", "#6d5a3c", 1.15); scene.add(hemi);
  const sunL = new THREE.DirectionalLight("#fff1d6", 2.4); sunL.position.set(38, 55, 22);
  if (tier.shadows) { sunL.castShadow = true; sunL.shadow.mapSize.set(tier.shadowSize, tier.shadowSize);
    const sc = sunL.shadow.camera; sc.left = -36; sc.right = 36; sc.top = 36; sc.bottom = -36; sc.near = 10; sc.far = 160; sunL.shadow.bias = -0.0004; sunL.shadow.normalBias = 0.03; }
  scene.add(sunL); scene.add(sunL.target);

  // ground with vertex colours
  const G = 520, gs = tier.low ? 90 : 160;
  const gg = new THREE.PlaneGeometry(G, G, gs, gs); gg.rotateX(-Math.PI / 2);
  const gp = gg.attributes.position, cols = new Float32Array(gp.count * 3), c1 = new THREE.Color("#6f9a43"), c2 = new THREE.Color("#93ad55"), c3 = new THREE.Color("#c9b57a"), tmp = new THREE.Color();
  for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), z = gp.getZ(i); gp.setY(i, h(x, z) - 0.03);
    const n = 0.5 + 0.5 * Math.sin(0.08 * x + 2 * Math.sin(0.05 * z)) * Math.cos(0.07 * z);
    tmp.copy(c1).lerp(c2, n); const ds = Math.abs(z - streamZ(x)); if (ds < 6.5 && ds > 3.2) tmp.lerp(new THREE.Color("#5c8a3a"), 0.6);
    if (Math.abs(x + 27) < 1.6 && z < 24) tmp.copy(c3); // farm track
    cols[i * 3] = tmp.r; cols[i * 3 + 1] = tmp.g; cols[i * 3 + 2] = tmp.b; }
  gg.setAttribute("color", new THREE.BufferAttribute(cols, 3)); gg.computeVertexNormals();
  const ground = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })); ground.receiveShadow = true; scene.add(ground); out.ground = ground;

  // the field (soil texture redrawn when ploughed)
  const soil = makeSoil(seed);
  const field = groundPatch(-FIELD.w / 2, FIELD.w / 2, -FIELD.d / 2, FIELD.d / 2, tier.low ? 44 : 88, tier.low ? 36 : 72, 0.02,
    new THREE.MeshStandardMaterial({ map: soil.tex, roughness: 1, metalness: 0 }));
  field.receiveShadow = true; field.userData.hit = "field"; scene.add(field);
  out.field = field; out.soil = soil;

  // stream
  const sw = 3.4, segs = 160, wpos = [], wind = [];
  for (let k = 0; k <= segs; k++) { const x = -260 + 520 * k / segs, zc = streamZ(x), y = h(x, zc) + 0.42;
    wpos.push(x, y, zc - sw / 2, x, y, zc + sw / 2); if (k < segs) { const a = 2 * k; wind.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const wg = new THREE.BufferGeometry(); wg.setAttribute("position", new THREE.Float32BufferAttribute(wpos, 3)); wg.setIndex(wind); wg.computeVertexNormals();
  const water = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ color: "#4f93b8", roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.88 }));
  water.receiveShadow = true; scene.add(water); out.water = water;

  // termite mound at the left edge of the field
  const mg = new THREE.ConeGeometry(0.9, 2.3, 9, 5); const mp = mg.attributes.position;
  for (let i = 0; i < mp.count; i++) { const y = mp.getY(i); const k = 1 + 0.18 * Math.sin(5 * mp.getX(i) + 3 * y) * Math.cos(4 * mp.getZ(i)); mp.setX(i, mp.getX(i) * k); mp.setZ(i, mp.getZ(i) * k); }
  mg.computeVertexNormals();
  const mound = new THREE.Mesh(mg, new THREE.MeshStandardMaterial({ color: "#b07a45", roughness: 1, flatShading: true }));
  mound.position.set(-25, h(-25, -1) + 1.0, -1); mound.castShadow = true; mound.receiveShadow = true; scene.add(mound);

  // trees: instanced trunks and canopy blobs
  const spots = [];
  for (let k = 0; k < (tier.low ? 70 : 160); k++) { const side = r(); let x, z;
    if (side < 0.45) { x = -120 + r() * 240; z = -34 - r() * 90; } else if (side < 0.7) { x = -36 - r() * 80; z = -30 + r() * 52; }
    else if (side < 0.9) { x = 36 + r() * 90; z = -24 + r() * 46; } else { x = -150 + r() * 300; z = 34 + r() * 40; }
    if (Math.abs(x - 34) < 8 && Math.abs(z + 26) < 8) continue; if (Math.abs(x + 42) < 17 && Math.abs(z - 4) < 14) continue; if (z > 28 && Math.abs(x) < 70) continue; spots.push([x, z, 0.8 + r() * 0.9, r()]); }
  const trunkG = new THREE.CylinderGeometry(0.18, 0.28, 3, 6); trunkG.translate(0, 1.5, 0);
  const trunks = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: "#5d4127", roughness: 1 }), spots.length);
  const blobG = new THREE.IcosahedronGeometry(1.7, 1);
  const blobs = new THREE.InstancedMesh(blobG, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), spots.length * 3);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), greens = ["#3e6b2c", "#4f7f35", "#5e8d3b", "#355f28", "#6c9441"].map(c => new THREE.Color(c));
  spots.forEach(([x, z, s, c], i) => { const y = h(x, z) - 0.1;
    M.compose(P.set(x, y, z), Q.identity(), S.set(s, s * (0.9 + c * 0.4), s)); trunks.setMatrixAt(i, M);
    for (let j = 0; j < 3; j++) { const a = j * 2.1 + c * 6, rr = j ? 1.1 * s : 0;
      M.compose(P.set(x + Math.cos(a) * rr, y + 3.6 * s + (j ? -0.4 : 0.5) * s, z + Math.sin(a) * rr), Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a), S.set(s * (1.15 - j * 0.15), s * (0.9 - j * 0.1), s * (1.15 - j * 0.15)));
      blobs.setMatrixAt(i * 3 + j, M); blobs.setColorAt(i * 3 + j, greens[Math.floor((c * 5 + j) % 5)]); } });
  trunks.castShadow = blobs.castShadow = tier.shadows; scene.add(trunks, blobs);

  // grass tufts around the field
  const tufts = [];
  for (let k = 0; k < (tier.low ? 900 : 3200); k++) { const x = -70 + r() * 140, z = -50 + r() * 90;
    if (Math.abs(x) < FIELD.w / 2 + 0.6 && Math.abs(z) < FIELD.d / 2 + 0.6) continue; if (Math.abs(z - streamZ(x)) < 1.9) continue; if (Math.abs(x + 27) < 1.8 && z < 24) continue; if (x > -47.5 && x < -27.5 && z > -6 && z < 12) continue;
    tufts.push([x, z, r(), r()]); }
  const blade = (a, lean) => { const c = new THREE.ConeGeometry(0.05, 0.42, 3); c.translate(0, 0.21, 0); c.rotateZ(lean); c.rotateY(a); return c; };
  const tg = mergeGeometries([blade(0, 0.25), blade(2.1, 0.35), blade(4.2, 0.2), blade(1, 0.05), blade(3.3, 0.4)]);
  const tm = new THREE.InstancedMesh(tg, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), tufts.length);
  const tcol = ["#7fae45", "#93bb52", "#6a9a3c", "#a9c262"].map(c => new THREE.Color(c));
  tufts.forEach(([x, z, s, c], i) => { M.compose(P.set(x, h(x, z) - 0.05, z), Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), c * 6), S.set(1 + s, 0.5 + s * 0.8, 1 + s)); tm.setMatrixAt(i, M); tm.setColorAt(i, tcol[Math.floor(c * 4)]); });
  scene.add(tm);

  // distant hills
  const hillMat = new THREE.MeshStandardMaterial({ color: "#7d9a64", roughness: 1, flatShading: true });
  for (let k = 0; k < 7; k++) { const hm = new THREE.Mesh(new THREE.IcosahedronGeometry(80 + r() * 60, 1), hillMat); hm.scale.set(1.6, 0.32 + r() * 0.15, 1); hm.position.set(-380 + k * 130 + r() * 30, -8, -330 - r() * 60); scene.add(hm); }

  // station building, water tank and sign
  const bld = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(12, 3.4, 7), new THREE.MeshStandardMaterial({ color: "#ece2c9", roughness: 0.9 })); wall.position.y = 1.7;
  const roofShape = new THREE.Shape(); roofShape.moveTo(-6.8, 0); roofShape.lineTo(0, 2.2); roofShape.lineTo(6.8, 0); roofShape.lineTo(-6.8, 0);
  const roofG = new THREE.ExtrudeGeometry(roofShape, { depth: 8, bevelEnabled: false }); roofG.translate(0, 0, -4); roofG.rotateY(Math.PI / 2);
  const roof = new THREE.Mesh(roofG, new THREE.MeshStandardMaterial({ color: "#8e9aa1", roughness: 0.5, metalness: 0.4, flatShading: true })); roof.position.y = 3.4; roof.rotation.y = Math.PI / 2;
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 0.1), new THREE.MeshStandardMaterial({ color: "#6b4426" })); door.position.set(0, 1.1, 3.52);
  const winMat = new THREE.MeshStandardMaterial({ color: "#5d87a6", roughness: 0.2, metalness: 0.3 });
  [-3.6, 3.6].forEach(x => { const w = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, 0.1), winMat); w.position.set(x, 1.9, 3.52); bld.add(w); });
  bld.add(wall, roof, door);
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 1.8, 16), new THREE.MeshStandardMaterial({ color: "#2b5e8f", roughness: 0.5 })); tank.position.set(8.5, 5.2, 0);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(2, 4.3, 2), new THREE.MeshStandardMaterial({ color: "#7b7b7b", wireframe: true })); stand.position.set(8.5, 2.15, 0);
  bld.add(tank, stand);
  bld.traverse(o => { if (o.isMesh) { o.castShadow = tier.shadows; o.receiveShadow = true; } });
  bld.position.set(34, h(34, -26) - 0.1, -26); bld.rotation.y = -0.5; scene.add(bld);
  return out;
}
