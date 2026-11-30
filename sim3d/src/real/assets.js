/* Asset loading for the realistic BreedLab scenes. Textures, sky and models are CC0 from
 * Poly Haven (polyhaven.com), optimised with glTF-Transform (meshopt + WebP).
 * Copyright (c) 2026 Benjamin Narh-Madey. All rights reserved. */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RGBELoader } from "three/examples/jsm/loaders/RGBELoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

export const ASSET_ROOT = { url: "assets/" };
const texLoader = new THREE.TextureLoader();
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();
let maxAniso = 8;
export function setAniso(n) { maxAniso = n; }
let pending = 0, done = 0, onProg = null;
export function onProgress(f) { onProg = f; }
function tick() { done++; if (onProg) onProg(done, pending); }

export function tex(name, map, srgb) {
  const key = name + "/" + map;
  if (cache.has(key)) return cache.get(key);
  pending++;
  const t = texLoader.load(ASSET_ROOT.url + "tex/" + name + "/" + map + ".webp", tick, undefined, tick);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = maxAniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t); return t;
}
function rep(t, rx, ry) { const c = t.clone(); c.repeat.set(rx, ry); c.needsUpdate = true; return c; }

/* A PBR material from a Poly Haven texture set. rx, ry = repeats over the UV range. */
export function pbr(name, rx = 1, ry = rx, o = {}) {
  const arm = rep(tex(name, "arm"), rx, ry);
  const m = new THREE.MeshStandardMaterial({
    map: rep(tex(name, "diff", true), rx, ry), normalMap: rep(tex(name, "nor"), rx, ry),
    roughnessMap: arm, metalnessMap: arm, aoMap: arm, aoMapIntensity: 1,
    roughness: 1, metalness: o.metal ? 1 : 0, color: o.color ?? 0xffffff, ...o.extra });
  if (o.normalScale) m.normalScale.set(o.normalScale, o.normalScale);
  if (!o.metal) m.metalnessMap = null;
  return m;
}

export function sky(renderer, name) {
  pending++;
  return new Promise(res => new RGBELoader().load(ASSET_ROOT.url + "hdri/" + name + ".hdr", t => {
    t.mapping = THREE.EquirectangularReflectionMapping; tick();
    const pm = new THREE.PMREMGenerator(renderer); const env = pm.fromEquirectangular(t).texture; pm.dispose();
    res({ background: t, env });
  }, undefined, () => { tick(); res(null); }));
}

const models = new Map();
export function model(id) {
  if (!models.has(id)) { pending++;
    models.set(id, gltf.loadAsync(ASSET_ROOT.url + "models/" + id + ".glb").then(g => { tick();
      g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true;
        if (o.material.map) o.material.map.anisotropy = maxAniso; } });
      return g.scene; }).catch(e => { tick(); console.warn("model", id, e); return new THREE.Group(); })); }
  return models.get(id).then(s => s.clone(true));
}
/* Place a model: scale so its largest horizontal size (or height) matches a real size in metres. */
export async function place(parent, id, { pos = [0, 0, 0], rotY = 0, size, height, scale, interior, onLoad } = {}) {
  const g = await model(id); const box = new THREE.Box3().setFromObject(g); const s = new THREE.Vector3(); box.getSize(s);
  let k = scale ?? 1;
  if (height) k = height / s.y; else if (size) k = size / Math.max(s.x, s.z);
  g.scale.setScalar(k); g.rotation.y = rotY;
  const b2 = new THREE.Box3().setFromObject(g); g.position.set(pos[0], pos[1] - b2.min.y, pos[2]);
  if (interior) dimEnv(g, interior);
  parent.add(g); if (onLoad) onLoad(g); return g;
}
/* Surfaces indoors receive little sky light: lower their environment lighting so rooms are dark
 * until the lights are switched on. */
export function dimEnv(root, k) {
  root.traverse(o => { if (o.isMesh) { const ms = Array.isArray(o.material) ? o.material : [o.material];
    o.material = ms.length === 1 ? ms[0].clone() : ms.map(m => m.clone());
    (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.envMapIntensity = k; }); } });
}

/* Box geometry with UVs in metres (1 UV unit = s metres) so textures keep real scale. */
export function boxUV(w, h, d, s = 1) {
  const g = new THREE.BoxGeometry(w, h, d); const uv = g.attributes.uv;
  const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v;
    uv.setXY(i, uv.getX(i) * faces[f][0] / s, uv.getY(i) * faces[f][1] / s); }
  return g;
}
export function canvasTex(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; t.userData = { canvas: c, ctx: x };
  return t;
}
