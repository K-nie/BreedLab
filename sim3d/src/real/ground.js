/* Terrain, the trial field with a paintable tillage mask, grass with wind, stubble.
 * Copyright (c) 2026 Benjamin Narh-Madey. All rights reserved. */
import * as THREE from "three";
import { pbr } from "./assets.js";

export const FIELD = { x0: 14, x1: 54, z0: -20, z1: 20 };   // trial field, metres
export const YARD = { x0: -9, x1: 13, z0: -12, z1: 12 };     // laterite yard around the farmhouse
const MASK = 512;
export const wind = { t: 0, strength: 1 };
const U = { uTime: { value: 0 }, uWind: { value: 1 } };

function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function noise(x, z) { const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
export function terrainH(x, z) {           // gentle relief, flat at the yard and field
  const inField = x > FIELD.x0 - 3 && x < FIELD.x1 + 3 && z > FIELD.z0 - 3 && z < FIELD.z1 + 3;
  const inYard = x > YARD.x0 - 2 && x < YARD.x1 + 1 && z > YARD.z0 - 2 && z < YARD.z1 + 2;
  let h = (noise(x * 0.025, z * 0.025) - 0.5) * 3 + (noise(x * 0.09, z * 0.09) - 0.5) * 0.5;
  const r = Math.hypot(x - 20, z); h *= Math.min(1, Math.max(0, (r - 30) / 40)) * 1 + 0.08;
  if (inField || inYard) h *= 0.15;
  return h - 0.02 * (x - 34) * 0.15;        // field falls gently east, 0.3%
}

function blendShader(mat, extra) { mat.onBeforeCompile = s => { Object.assign(s.uniforms, extra.uniforms);
  s.vertexShader = extra.vHead + "\n" + s.vertexShader.replace("#include <begin_vertex>", extra.vBody).replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\n vW = (modelMatrix * vec4(transformed,1.0)).xyz;");
  s.fragmentShader = extra.fHead + "\n" + s.fragmentShader.replace("#include <map_fragment>", extra.fMap).replace("#include <normal_fragment_maps>", extra.fNor).replace("#include <roughnessmap_fragment>", extra.fRough);
}; mat.customProgramCacheKey = () => extra.key; }

export function buildGround(scene, Q) {
  const out = { tick: [] };
  // ---- surroundings: sparse grass blended with red laterite near the yard and paths
  const size = 400, seg = Q.high ? 260 : 160;
  const g = new THREE.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, terrainH(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 4, p.getZ(i) / 4);
  const grass = pbr("grass_ground", 1, 1, { normalScale: 1 });
  const lat = pbr("red_laterite_soil_stones", 1, 1);
  const latUni = { tLat: { value: lat.map }, tLatN: { value: lat.normalMap }, tLatR: { value: lat.roughnessMap } };
  blendShader(grass, { key: "ground1", uniforms: latUni,
    vHead: "varying vec3 vW;\n", vBody: "#include <begin_vertex>",
    fHead: `varying vec3 vW; uniform sampler2D tLat, tLatN, tLatR;
      float hsh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hsh(i),hsh(i+vec2(1,0)),f.x),mix(hsh(i+vec2(0,1)),hsh(i+vec2(1,1)),f.x),f.y);}
      float latW(){ vec2 q=vW.xz; float n=vn(q*0.35)*0.6+vn(q*1.7)*0.4;
        float yard = 1.0 - smoothstep(0.0, 4.0, max(max(${YARD.x0.toFixed(1)}-q.x, q.x-${YARD.x1.toFixed(1)}), max(${YARD.z0.toFixed(1)}-q.y, q.y-${YARD.z1.toFixed(1)})));
        float track = 1.0 - smoothstep(1.2, 2.6, abs(q.y - 1.5 - sin(q.x*0.05)*1.5)) ; track *= step(${YARD.x1.toFixed(1)}-2.0, q.x) * step(q.x, ${FIELD.x0.toFixed(1)}+1.0);
        float edge = 1.0 - smoothstep(0.0, 2.5, max(max(${FIELD.x0.toFixed(1)}-q.x, q.x-${FIELD.x1.toFixed(1)}), max(${FIELD.z0.toFixed(1)}-q.y, q.y-${FIELD.z1.toFixed(1)})));
        return clamp(max(max(yard, track*0.9), edge) * (0.75 + 0.5*n) + (n-0.7)*0.6, 0.0, 1.0); }`,
    fMap: `#include <map_fragment>
      float lw = latW(); vec4 lc = texture2D(tLat, vMapUv*0.5); diffuseColor.rgb = mix(diffuseColor.rgb*vec3(0.95,1.05,0.8), lc.rgb*vec3(0.95,0.78,0.7), lw);
      float big = vn(vW.xz*0.06); diffuseColor.rgb *= 0.85 + 0.3*big;`,
    fNor: `#include <normal_fragment_maps>`,
    fRough: `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, texture2D(tLatR, vMapUv*0.5).g, lw);` });
  const ground = new THREE.Mesh(g, grass); ground.receiveShadow = true; ground.name = "ground"; scene.add(ground);

  // ---- the trial field: dense mesh, displaced furrows driven by a tillage mask
  const fw = FIELD.x1 - FIELD.x0, fd = FIELD.z1 - FIELD.z0, fseg = Q.high ? [440, 440] : [260, 260];
  const fg = new THREE.PlaneGeometry(fw + 2, fd + 2, ...fseg); fg.rotateX(-Math.PI / 2);
  fg.translate((FIELD.x0 + FIELD.x1) / 2, 0, (FIELD.z0 + FIELD.z1) / 2);
  const fp = fg.attributes.position, fuv = fg.attributes.uv;
  for (let i = 0; i < fp.count; i++) { fp.setY(i, terrainH(fp.getX(i), fp.getZ(i)) + 0.025); fuv.setXY(i, fp.getX(i) / 3, fp.getZ(i) / 3); }
  fg.computeVertexNormals();
  const data = new Uint8Array(MASK * MASK * 4);
  const maskTex = new THREE.DataTexture(data, MASK, MASK, THREE.RGBAFormat); maskTex.magFilter = THREE.LinearFilter; maskTex.minFilter = THREE.LinearFilter; maskTex.needsUpdate = true;
  const base = pbr("leafy_grass", 1, 1);
  const soil = pbr("farm_soil", 1, 1, { normalScale: 1.6 }), fine = pbr("brown_mud_dry", 1, 1);
  const fu = { tMask: { value: maskTex }, tSoil: { value: soil.map }, tSoilN: { value: soil.normalMap }, tSoilR: { value: soil.roughnessMap },
    tFine: { value: fine.map }, tFineN: { value: fine.normalMap }, uField: { value: new THREE.Vector4(FIELD.x0 - 1, FIELD.z0 - 1, fw + 2, fd + 2) } };
  const furrow = `
    float hsh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hsh(i),hsh(i+vec2(1,0)),f.x),mix(hsh(i+vec2(0,1)),hsh(i+vec2(1,1)),f.x),f.y);}
    vec2 fuv(vec2 w){ return (w - uField.xy) / uField.zw; }
    // furrow height: ridges across z (plough runs along x), clods from noise; harrow flattens
    float fh(vec2 w, vec4 m){ float pl = m.r, hr = m.g; float u = w.y / 0.36 + vn(w*0.4)*0.8;
      float ridge = pow(abs(sin(3.14159*u)), 0.7) ; float clod = vn(w*7.0)*0.6 + vn(w*19.0)*0.4;
      float rd = m.b; float rv = 0.5 + 0.5*cos(6.28318*(w.y/0.75 + 0.15*vn(w*0.3)));
      return pl * (0.075*ridge + 0.035*clod) * (1.0 - 0.8*max(hr, rd)) + hr*0.012*vn(w*25.0) + rd*(0.17*pow(rv, 1.4) - 0.06 + 0.015*vn(w*14.0)); }`;
  const fmat = base;
  blendShader(fmat, { key: "field1", uniforms: fu,
    vHead: "varying vec3 vW; uniform sampler2D tMask; uniform vec4 uField;\n" + furrow,
    vBody: `#include <begin_vertex>
      { vec3 wp = (modelMatrix*vec4(transformed,1.0)).xyz; vec4 m = texture2D(tMask, fuv(wp.xz)); transformed.y += fh(wp.xz, m); }`,
    fHead: "varying vec3 vW; uniform sampler2D tMask, tSoil, tSoilN, tSoilR, tFine, tFineN; uniform vec4 uField;\n" + furrow,
    fMap: `#include <map_fragment>
      vec4 mk = texture2D(tMask, fuv(vW.xz)); float pl = max(smoothstep(0.05, 0.6, mk.r), smoothstep(0.05, 0.6, mk.b)), hr = max(smoothstep(0.05, 0.6, mk.g), smoothstep(0.05, 0.6, mk.b) * 0.8);
      vec3 soilC = texture2D(tSoil, vMapUv*1.3).rgb * vec3(0.78,0.6,0.48); vec3 fineC = texture2D(tFine, vMapUv*2.0).rgb*vec3(0.7,0.55,0.44);
      float wet = (0.18 + smoothstep(0.3, 1.0, vn(vW.xz*0.8)) * 0.22) * pl;  // freshly turned soil is darker and moister
      diffuseColor.rgb = mix(diffuseColor.rgb*vec3(0.62,0.85,0.4), mix(soilC*(1.0-wet), fineC*(1.0-wet*0.6), hr), pl);
      diffuseColor.rgb *= 0.9 + 0.2*vn(vW.xz*0.15);`,
    fNor: `#include <normal_fragment_maps>
      { vec3 nS = texture2D(tSoilN, vMapUv*1.3).xyz*2.0-1.0; vec3 nF = texture2D(tFineN, vMapUv*2.0).xyz*2.0-1.0;
        vec3 nm = mix(nS, nF, hr); normal = normalize(mix(normal, normalize(tbn*nm), pl*0.7));
        float e = 0.03; vec4 mm = texture2D(tMask, fuv(vW.xz));
        float dx = (fh(vW.xz+vec2(e,0.0), mm) - fh(vW.xz-vec2(e,0.0), mm))/(2.0*e);
        float dz = (fh(vW.xz+vec2(0.0,e), mm) - fh(vW.xz-vec2(0.0,e), mm))/(2.0*e);
        vec3 nw = normalize(vec3(-dx, 1.0, -dz)); vec3 nv = normalize((viewMatrix*vec4(nw,0.0)).xyz);
        normal = normalize(normal + (nv - normalize((viewMatrix*vec4(0.0,1.0,0.0,0.0)).xyz))*1.0); }`,
    fRough: `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, mix(texture2D(tSoilR, vMapUv*1.3).g*0.9, 0.95, hr), pl);` });
  // tbn exists only with tangent-space normal maps (USE_NORMALMAP_TANGENTSPACE) - which pbr() materials use.
  const field = new THREE.Mesh(fg, fmat); field.receiveShadow = true; field.castShadow = false; field.name = "field"; scene.add(field);

  // ---- tillage mask painting
  const px = (x, z) => [Math.floor((x - FIELD.x0 + 1) / (fw + 2) * MASK), Math.floor((z - FIELD.z0 + 1) / (fd + 2) * MASK)];
  let dirty = false;
  out.stamp = (x, z, ang, width, len, ch) => {   // ch 0 = plough, 1 = harrow; returns newly worked m^2
    const c = Math.cos(ang), s = Math.sin(ang), r = Math.hypot(width, len) / 2 + 0.3;
    const [i0, j0] = px(x - r, z - r), [i1, j1] = px(x + r, z + r); let gained = 0;
    for (let j = Math.max(0, j0); j <= Math.min(MASK - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(MASK - 1, i1); i++) {
      const wx = FIELD.x0 - 1 + (i + 0.5) / MASK * (fw + 2) - x, wz = FIELD.z0 - 1 + (j + 0.5) / MASK * (fd + 2) - z;
      const along = wx * c + wz * s, across = -wx * s + wz * c;
      if (Math.abs(along) > len / 2 || Math.abs(across) > width / 2) continue;
      const k = (j * MASK + i) * 4 + ch; if (ch === 1 && data[k - 1] < 100) continue;  // harrow works only ploughed ground
      const before = data[k]; data[k] = 255; if (before < 128) gained++;
    }
    if (gained) dirty = true;
    return gained * (fw + 2) * (fd + 2) / (MASK * MASK);
  };
  out.coverage = ch => { let n = 0, t = 0;
    for (let j = 0; j < MASK; j++) for (let i = 0; i < MASK; i++) { const wx = FIELD.x0 - 1 + (i + 0.5) / MASK * (fw + 2), wz = FIELD.z0 - 1 + (j + 0.5) / MASK * (fd + 2);
      if (wx < FIELD.x0 + 1 || wx > FIELD.x1 - 1 || wz < FIELD.z0 + 1 || wz > FIELD.z1 - 1) continue; t++; if (data[(j * MASK + i) * 4 + ch] > 127) n++; }
    return n / t; };
  out.isWorked = (x, z, ch) => { const [i, j] = px(x, z); if (i < 0 || j < 0 || i >= MASK || j >= MASK) return false; return data[(j * MASK + i) * 4 + ch] > 127; };
  out.fill = (ch, frac = 1) => { for (let j = 0; j < MASK * frac; j++) for (let i = 0; i < MASK; i++) data[(j * MASK + i) * 4 + ch] = 255; dirty = true; };
  // save and restore the tillage mask (plough and harrow quantised to 16 levels each, one byte per cell)
  out.dump = () => { const b = new Uint8Array(MASK * MASK); for (let k = 0; k < MASK * MASK; k++) b[k] = (data[k * 4] >> 4) << 4 | data[k * 4 + 1] >> 4;
    let s = ""; for (let k = 0; k < b.length; k += 8192) s += String.fromCharCode.apply(null, b.subarray(k, k + 8192));
    // ridges: one bit per cell, appended after a bar
    const r = new Uint8Array(MASK * MASK / 8); let any = false; for (let k = 0; k < MASK * MASK; k++) if (data[k * 4 + 2] > 127) { r[k >> 3] |= 1 << (k & 7); any = true; }
    let t = ""; if (any) for (let k = 0; k < r.length; k += 8192) t += String.fromCharCode.apply(null, r.subarray(k, k + 8192));
    return btoa(s) + (any ? "|" + btoa(t) : ""); };
  out.load = str => { try { const [a, rb] = str.split("|"); str = a; if (rb) { const t = atob(rb); for (let k = 0; k < MASK * MASK; k++) data[k * 4 + 2] = (t.charCodeAt(k >> 3) >> (k & 7)) & 1 ? 255 : 0; }
      const s = atob(str); if (s.length !== MASK * MASK) return; for (let k = 0; k < s.length; k++) { const v = s.charCodeAt(k); data[k * 4] = (v >> 4) * 17; data[k * 4 + 1] = (v & 15) * 17; } dirty = true; } catch (e) {} };
  out.tick.push(() => { if (dirty) { maskTex.needsUpdate = true; dirty = false; } });

  // ---- maize stubble from last season on unploughed ground
  const stG = new THREE.CylinderGeometry(0.012, 0.016, 0.22, 5); stG.translate(0, 0.1, 0);
  const stM = new THREE.MeshStandardMaterial({ color: 0x8a7457, roughness: 0.95 });
  const stubble = []; for (let x = FIELD.x0 + 0.6; x < FIELD.x1 - 0.3; x += 0.75) for (let z = FIELD.z0 + 0.4; z < FIELD.z1 - 0.3; z += 0.55)
    if (hash(x, z) > 0.5) stubble.push([x + (hash(z, x) - 0.5) * 0.12, z + (hash(x * 2, z) - 0.5) * 0.45]);
  const sIM = new THREE.InstancedMesh(stG, stM, stubble.length); sIM.castShadow = true;
  const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
  stubble.forEach(([x, z], i) => { e.set((hash(x, 3) - 0.5) * 0.6, hash(z, 9) * 6, (hash(x, z) - 0.5) * 0.6); q.setFromEuler(e);
    sc.set(1, 0.3 + hash(z, 1) * 0.8, 1); ps.set(x, terrainH(x, z) + 0.02, z); mm.compose(ps, q, sc); sIM.setMatrixAt(i, mm); });
  scene.add(sIM);
  let stubCheck = 0;
  out.tick.push(dt => { stubCheck += dt; if (stubCheck < 0.5) return; stubCheck = 0; let ch = false;
    stubble.forEach(([x, z], i) => { if (x < 1e6 && out.isWorked(x, z, 0)) { stubble[i][0] = 1e7; mm.makeScale(0, 0, 0); sIM.setMatrixAt(i, mm); ch = true; } });
    if (ch) sIM.instanceMatrix.needsUpdate = true; });

  // ---- grass clumps with wind
  const blades = new THREE.BufferGeometry(), P = [], N = [], C = [];
  for (let b = 0; b < 9; b++) { const a = b / 9 * Math.PI * 2 + hash(b, 2), rr = 0.05 + hash(b, 5) * 0.12, hgt = 0.25 + hash(b, 7) * 0.35, lean = 0.1 + hash(b, 8) * 0.25;
    const bx = Math.cos(a) * rr, bz = Math.sin(a) * rr, dx = Math.cos(a) * lean, dz = Math.sin(a) * lean, wdt = 0.018, sx = -Math.sin(a) * wdt, sz = Math.cos(a) * wdt;
    const segs = 4; for (let k = 0; k < segs; k++) { const t0 = k / segs, t1 = (k + 1) / segs, w0 = 1 - t0, w1 = 1 - t1;
      const p0 = [bx + dx * t0 * t0, hgt * t0, bz + dz * t0 * t0], p1 = [bx + dx * t1 * t1, hgt * t1, bz + dz * t1 * t1];
      const quad = [[p0[0] - sx * w0, p0[1], p0[2] - sz * w0], [p0[0] + sx * w0, p0[1], p0[2] + sz * w0], [p1[0] + sx * w1, p1[1], p1[2] + sz * w1], [p1[0] - sx * w1, p1[1], p1[2] - sz * w1]];
      [0, 1, 2, 0, 2, 3].forEach(ix => { P.push(...quad[ix]); N.push(Math.cos(a) * 0.4, 0.9, Math.sin(a) * 0.4); const tt = quad[ix][1] / hgt; const dry = Math.pow(hash(b, 11), 3); C.push(0.018 + tt * (0.04 + dry * 0.2), 0.05 + tt * (0.19 + dry * 0.05), 0.008 + tt * (0.025 + dry * 0.01)); }); } }
  blades.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); blades.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); blades.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
  const gm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  gm.onBeforeCompile = s => { s.uniforms.uTime = U.uTime; s.uniforms.uWind = U.uWind;
    s.vertexShader = "uniform float uTime, uWind;\n" + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      { vec4 ip = instanceMatrix * vec4(0.,0.,0.,1.); float ph = ip.x*0.35 + ip.z*0.2; float k = position.y*position.y*2.2;
        float gust = 0.55 + 0.45*sin(uTime*0.7 + ip.x*0.05);
        transformed.x += k * uWind * gust * (0.10*sin(uTime*2.1 + ph) + 0.06); transformed.z += k * uWind * gust * 0.05*sin(uTime*1.7 + ph*1.3); }`); };
  gm.customProgramCacheKey = () => "grass1";
  const n = Q.high ? 34000 : 12000, gIM = new THREE.InstancedMesh(blades, gm, n); gIM.receiveShadow = true; gIM.castShadow = Q.high;
  let k = 0, tries = 0;
  while (k < n && tries < n * 6) { tries++; const x = (Math.random() - 0.5) * 150 + 15, z = (Math.random() - 0.5) * 150;
    const inF = x > FIELD.x0 - 0.5 && x < FIELD.x1 + 0.5 && z > FIELD.z0 - 0.5 && z < FIELD.z1 + 0.5;
    const inY = x > YARD.x0 - 1 && x < YARD.x1 && z > YARD.z0 - 1 && z < YARD.z1 + 1;
    const track = x > YARD.x1 - 2 && x < FIELD.x0 + 1 && Math.abs(z - 1.5 - Math.sin(x * 0.05) * 1.5) < 2;
    if (inF || track) continue; if (x > -4.5 && x < 13 && z > -13 && z < 7.5) continue; if (inY && Math.random() > 0.08) continue;
    const near = Math.hypot(x - 5, z); if (near > 60 && Math.random() > 0.35) continue;
    e.set(0, Math.random() * 6.3, 0); q.setFromEuler(e); const s2 = 0.6 + Math.random() * 1.1; sc.set(s2, s2 * (0.7 + Math.random() * 0.8), s2);
    ps.set(x, terrainH(x, z), z); mm.compose(ps, q, sc); gIM.setMatrixAt(k++, mm); }
  gIM.count = k; scene.add(gIM);
  out.tick.push(dt => { wind.t += dt; U.uTime.value = wind.t; U.uWind.value = wind.strength; });
  out.U = U; out.field = field; out.ground = ground;
  return out;
}
