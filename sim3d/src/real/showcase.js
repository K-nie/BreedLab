/* BreedLab realistic showcase: walk the research station, open the store, switch on lights,
 * put on PPE, set the cold room, then plough and harrow Field C with the tractor.
 * Desktop and laptop browsers. Copyright (c) 2026 Benjamin Narh-Madey. All rights reserved.
 * Usage: BreedLabShowcase.mount(element, { quality: "high"|"standard", assets: "assets/" }) */
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { ASSET_ROOT, sky, place, onProgress, setAniso, canvasTex } from "./assets.js";
import { buildGround, terrainH, FIELD, wind } from "./ground.js";
import { buildFarmhouse, FH } from "./farmhouse.js";
import { buildHuman } from "./human.js";
import { buildTractor } from "./tractor.js";
import { makeAudio } from "./audio.js";
import { buildLayout, LAYOUT_TASKS, DESIGN_TASK } from "./layout.js";

const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const TASKS = [
  DESIGN_TASK,
  { id: "store", t: "Walk to the farmhouse and open the tool store." },
  { id: "light", t: "Switch on the store light." },
  { id: "ppe", t: "Put on boots, gloves and the sun hat." },
  { id: "book", t: "Take the field book from the office desk." },
  { id: "cold", t: "Set the cold room to 5 °C and 40% RH, then close its door." },
  { id: "start", t: "Climb onto the tractor and start the engine." },
  { id: "plough", t: "Lower the plough and plough Field C (70% or more)." },
  { id: "harrow", t: "Hitch the disc harrow and harrow the ploughed land (70% or more)." },
  ...LAYOUT_TASKS,
];

export function mount(el, opts = {}) {
  if (opts.assets) ASSET_ROOT.url = opts.assets;
  const Q = { high: opts.quality !== "standard" };
  el.innerHTML = `<div class="ts-root rs-root"><div class="ts-scene rs-scene"><div class="rs-load"><b>Loading the research station</b><span>0%</span><i><em></em></i></div>
    <div class="t3-clock rs-clock"></div><button class="rs-menubtn">Menu</button><div class="rs-prompt"></div><div class="rs-keys"></div><div class="ts-toast"><b></b><span></span><button class="x" aria-label="Close">×</button></div>
    <div class="ts-overlay rs-over"><div class="ts-modal"></div></div></div>
    <aside class="ts-nb"><div class="ts-nb-head"><small>Simulation 1, showcase</small><b>Prepare Field C</b></div><div class="ts-nb-stages"></div>
    <div class="ts-nb-title">Today's work</div><div class="ts-nb-body"></div><div class="ts-nb-foot"></div></aside></div>`;
  const $ = s => el.querySelector(s);
  const sceneEl = $(".rs-scene");
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: !!opts.capture });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, Q.high ? 2 : 1.25));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.outputColorSpace = THREE.SRGBColorSpace;
  setAniso(renderer.capabilities.getMaxAnisotropy());
  sceneEl.prepend(renderer.domElement);
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0xcfd8d6, 0.0016);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 900);
  const audio = makeAudio();

  // ---- light: low morning sun from the east-north-east, sky for fill and reflections
  const sun = new THREE.DirectionalLight(0xfff0dc, 3.4); sun.castShadow = true;
  sun.shadow.mapSize.set(Q.high ? 4096 : 2048, Q.high ? 4096 : 2048); const sc = sun.shadow.camera; sc.left = sc.bottom = -30; sc.right = sc.top = 30; sc.near = 1; sc.far = 220;
  sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3; scene.add(sun, sun.target);
  const sunDir = new THREE.Vector3(0.62, 0.52, -0.33).normalize();
  sky(renderer, "kloofendal_48d_partly_cloudy_puresky_2k").then(s => { if (!s) return; scene.background = s.background; scene.environment = s.env;
    scene.backgroundIntensity = 0.95; scene.environmentIntensity = 0.85; scene.backgroundRotation.y = 1.9; scene.environmentRotation.y = 1.9; });

  const G = buildGround(scene, Q);
  const house = buildFarmhouse(scene, Q, audio);
  const farmer = buildHuman(scene);
  const tractor = buildTractor(scene, Q, audio);
  // trees, shrubs and rocks around the station
  const R = (a, b) => a + Math.random() * (b - a);
  // Guinea savanna trees (Burkea africana and leafy shade trees), shrubs and rocks
  [[-14, -16, 9, "tree_small_02"], [-18, 10, 8, "tree_small_02"], [8, -22, 11, "island_tree_02"], [-6, 22, 10, "tree_small_02"], [62, -30, 9, "tree_small_02"], [64, 26, 12, "island_tree_01"],
   [-30, -4, 12, "island_tree_03"], [30, 36, 8, "tree_small_02"], [40, -36, 9, "tree_small_02"], [-12, -2, 7, "tree_small_02"], [74, 0, 11, "island_tree_02"], [22, -34, 7, "tree_small_02"],
   [48, 38, 9, "island_tree_03"], [-26, 26, 9, "tree_small_02"], [86, -18, 10, "tree_small_02"], [-40, -30, 12, "island_tree_01"]].forEach(([x, z, h, id]) =>
    { place(scene, id, { pos: [x, terrainH(x, z) - 0.05, z], height: h, rotY: R(0, 6) }); house.solids.push({ x0: x - 0.3, x1: x + 0.3, z0: z - 0.3, z1: z + 0.3 }); });
  for (let i = 0; i < 34; i++) { const a = R(0, 6.28), r = R(16, 60), x = 18 + Math.cos(a) * r * 1.2, z = Math.sin(a) * r;
    if (x > FIELD.x0 - 3 && x < FIELD.x1 + 3 && z > FIELD.z0 - 3 && z < FIELD.z1 + 3) continue; if (x > -8 && x < 14 && Math.abs(z) < 13) continue; if (x > 11 && x < 36 && z > 19 && z < 33) continue;
    place(scene, ["shrub_01", "shrub_02", "shrub_03", "shrub_04"][i % 4], { pos: [x, terrainH(x, z), z], height: R(0.7, 1.9), rotY: R(0, 6) }); }
  [[-7, 9], [11, -10], [56, 6], [12, 15], [57, -22]].forEach(([x, z], i) => place(scene, i % 2 ? "boulder_01" : "tree_stump_01", { pos: [x, terrainH(x, z) - 0.05, z], size: i % 2 ? 1.1 : 0.7, rotY: R(0, 6), onLoad: m => house.props.addSolid(m) }));
  // field boundary pegs, weathered paint
  const pegM = new THREE.MeshStandardMaterial({ color: 0xd9d2c0, roughness: 0.8 }), pegTop = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.7 });
  [[FIELD.x0, FIELD.z0], [FIELD.x1, FIELD.z0], [FIELD.x0, FIELD.z1], [FIELD.x1, FIELD.z1]].forEach(([x, z]) => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.7, 0.06), pegM); p.position.set(x, terrainH(x, z) + 0.3, z); p.castShadow = true; scene.add(p);
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.12, 0.062), pegTop); t.position.set(x, terrainH(x, z) + 0.6, z); scene.add(t); });

  // ---- post-processing
  const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
  let gtao = null; if (Q.high && !opts.noAO) { gtao = new GTAOPass(scene, camera, 2, 2); gtao.blendIntensity = 0.85; gtao.updateGtaoMaterial({ radius: 0.5, distanceExponent: 1.5, thickness: 1, scale: 1 }); composer.addPass(gtao);
    // keep sprites (smoke, dust) and other see-through effects out of the AO depth/normal pass
    const gr = gtao.render.bind(gtao); gtao.render = (...a) => { const hid = []; scene.traverse(o => { if (o.visible && (o.isSprite || o.userData.noAO)) { o.visible = false; hid.push(o); } }); gr(...a); hid.forEach(o => { o.visible = true; }); }; }
  const bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), 0.28, 0.6, 0.92); composer.addPass(bloom);
  composer.addPass(new OutputPass());
  // colour grade in display space: richer saturation, gentle contrast, warm sunlight, soft vignette
  const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, sat: { value: 1.28 }, con: { value: 1.07 }, warm: { value: 0.035 }, vig: { value: 0.22 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    fragmentShader: `uniform sampler2D tDiffuse; uniform float sat, con, warm, vig; varying vec2 vUv;
      void main(){ vec4 c = texture2D(tDiffuse, vUv); float l = dot(c.rgb, vec3(0.2126,0.7152,0.0722));
        vec3 col = mix(vec3(l), c.rgb, sat); col = (col - 0.5) * con + 0.5; col += vec3(warm, warm*0.35, -warm);
        float d = distance(vUv, vec2(0.5)); col *= 1.0 - vig * smoothstep(0.35, 0.85, d);
        gl_FragColor = vec4(clamp(col, 0.0, 1.0), c.a); }` });
  composer.addPass(grade);
  const smaa = new SMAAPass(2, 2); composer.addPass(smaa);
  function resize() { const w = sceneEl.clientWidth || 800, h = sceneEl.clientHeight || 600; renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  new ResizeObserver(resize).observe(sceneEl); resize();
  onProgress((d, n) => { const p = Math.round(d / Math.max(n, 1) * 100); $(".rs-load span").textContent = p + "%"; $(".rs-load em").style.width = p + "%"; if (d >= n && n > 20 && !S.loaded) { S.loaded = true; setTimeout(() => { $(".rs-load").classList.add("done"); if (!opts.capture) openStart(); }, 300); } });

  // ---- state
  const S = { mode: "walk", task: {}, notes: [], log: [], clock: 7 * 60 + 40, timeScale: 1, mistakes: 0, coverage: [0, 0], autopilot: null, ploughStarted: false };
  const P = { x: 9.5, z: 7, y: 0 }; farmer.yaw = -2.3;
  const cam = { yaw: farmer.yaw + Math.PI, pitch: 0.3, dist: 4.4, cur: new THREE.Vector3(), look: new THREE.Vector3(), override: null };
  const keys = {};
  const LAY = buildLayout({ scene, audio, mistake: (a, b) => mistake(a, b), complete: (a, b) => complete(a, b), logBook: t => logBook(t), toast: (a, b, c) => toast(a, b, c), renderNB: () => renderNB(),
    hasTape: () => house.items.tape.taken, tapeWhere: () => house.items.tape.where, solids: house.solids, task: id => !!S.task[id], setTimeScale: k => { S.timeScale = k; } });
  function logBook(t) { const hh = Math.floor(S.clock / 60), mm = Math.floor(S.clock % 60); S.log.push((hh < 10 ? "0" : "") + hh + ":" + (mm < 10 ? "0" : "") + mm + "  " + t); }
  function toast(title, body, kind = "") { const tt = $(".ts-toast"); tt.className = "ts-toast show " + kind; tt.querySelector("b").textContent = title; tt.querySelector("span").textContent = body;
    clearTimeout(toast.h); toast.h = setTimeout(() => tt.classList.remove("show"), kind === "good" ? 3800 : 7000); }
  $(".ts-toast .x").onclick = () => $(".ts-toast").classList.remove("show");
  function mistake(title, body) { S.lastNote = { title, body }; S.mistakes++; S.notes.push(title); toast(title, body); logBook("Note: " + title); }
  function complete(id, msg) { if (S.task[id]) return; S.task[id] = true; setTimeout(saveGame, 100); logBook(msg || TASKS.find(t => t.id === id).t); renderNB(); toast("Done", msg || TASKS.find(t => t.id === id).t, "good"); }
  function renderNB() {
    if (document.activeElement && document.activeElement.tagName === "SELECT" && el.contains(document.activeElement)) return;  // don't close an open menu
    const first = TASKS.findIndex(t => !S.task[t.id]);
    $(".ts-nb-stages").innerHTML = TASKS.map((t, i) => `<span class="${S.task[t.id] ? "done" : i === first ? "now" : ""}"></span>`).join("");
    $(".ts-nb-body").innerHTML = `<div class="ts-ctx">${S.task.harrow ? "Field C is ploughed and harrowed. Now lay out the variety trial: choose the design, fetch the layout kit, then measure, peg, string and label the plots. Walk to each glowing or red-and-white marker and press E." : "You are the trial officer at the BreedLab research station. Before Field C can be laid out, get ready in the farmhouse, check the seed cold room, then plough and harrow the field. Click the scene, then use the keys below."}</div>` + LAY.card() +
      TASKS.map((t, i) => `<div class="ts-sub ${S.task[t.id] ? "done" : i === first ? "now" : ""}"><span class="k"><span>${i + 1}</span></span><div>${esc(t.t)}${i === first && S.hint && S.hint.where ? `<div class="rs-where"><b>Where:</b> ${esc(S.hint.where)}</div>` : ""}${t.id === "plough" && S.coverage[0] > 0.01 ? ` <b>${Math.round(S.coverage[0] * 100)}%</b>` : ""}${t.id === "harrow" && S.coverage[1] > 0.01 ? ` <b>${Math.round(S.coverage[1] * 100)}%</b>` : ""}</div></div>`).join("") +
      `<div class="ts-card"><b>Kit</b><p>${["boots", "gloves", "hat", "tape", "book"].filter(k => farmer.ppe[k] || (k === "book" && house.items.book.taken) || (k === "tape" && house.items.tape.taken)).map(k => ({ boots: "Rubber boots (worn)", gloves: "Work gloves (worn)", hat: "Sun hat (worn)", tape: "Measuring tape", book: "Field book" })[k]).join(", ") || "Nothing yet."}</p></div>` +
      `<div class="ts-card"><b>Cold room</b><p>${house.cold.power ? `Reading ${house.cold.T.toFixed(1)} °C and ${Math.round(house.cold.RH)}% RH. Set to ${house.cold.setT} °C and ${house.cold.setRH}% RH.` : "The controller is switched off."}</p></div>`;
    const done = TASKS.every(t => S.task[t.id]);
    $(".ts-nb-foot").innerHTML = `<button class="ts-btn ghost rs-bookbtn">Open field book (B)</button>` + (S.task.plough && !S.task.harrow || (S.mode === "drive" && !S.task.plough) ? `<button class="ts-btn ghost rs-auto">${S.autopilot ? "Stop the operator" : "Let the operator drive the passes"}</button>` : "") + LAY.foot() + (done ? `<div class="ts-card"><b>Field C is laid out</b><p>${S.mistakes ? S.mistakes + " notes were raised; they are in your field book." : "No mistakes."} Next: sowing.</p></div>` : "");
    const bb = $(".rs-bookbtn"); if (bb) bb.onclick = openBook; const ab = $(".rs-auto"); if (ab) ab.onclick = () => { S.autopilot ? stopAuto() : startAuto(); renderNB(); }; LAY.bind(el);
  }
  function openBook() { const m = $(".rs-over .ts-modal"); $(".rs-over").classList.add("show");
    m.innerHTML = `<div class="rs-book"><div class="rs-paper"><h3>Field book</h3><p class="rs-hand">Field C, maize variety trial, 2026/27<br>Officer: trial officer</p>${S.log.map(l => `<p class="rs-hand">${esc(l)}</p>`).join("") || `<p class="rs-hand">No entries yet.</p>`}</div></div><div class="ts-modal-foot"><span></span><button class="ts-btn rs-close">Close</button></div>`;
    m.querySelector(".rs-close").onclick = () => $(".rs-over").classList.remove("show"); }
  house.openThermostat = () => { const m = $(".rs-over .ts-modal"), c = house.cold; $(".rs-over").classList.add("show");
    const draw = () => { m.innerHTML = `<div class="ts-kicker">Cold-room controller</div><h2>Seed store climate</h2>
      <p>The room reads <b>${c.T.toFixed(1)} °C</b> and <b>${Math.round(c.RH)}% RH</b>. Maize seed for medium-term storage keeps best cool and dry.</p>
      <div class="rs-thermo"><div><small>Temperature set point</small><div class="rs-step"><button data-k="t-">−</button><b>${c.setT} °C</b><button data-k="t+">+</button></div></div>
      <div><small>Humidity set point</small><div class="rs-step"><button data-k="h-">−</button><b>${c.setRH}% RH</b><button data-k="h+">+</button></div></div>
      <div><small>Refrigeration</small><div class="rs-step"><button data-k="pw" class="${c.power ? "on" : ""}">${c.power ? "On" : "Off"}</button></div></div></div>
      <div class="ts-modal-foot"><span class="ts-small">Close the door after you; an open door lets in warm, moist air.</span><button class="ts-btn rs-close">Done</button></div>`;
      m.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { const k = b.dataset.k; audio.click();
        if (k === "t-") c.setT = Math.max(-20, c.setT - 1); if (k === "t+") c.setT = Math.min(25, c.setT + 1); if (k === "h-") c.setRH = Math.max(20, c.setRH - 5); if (k === "h+") c.setRH = Math.min(80, c.setRH + 5); if (k === "pw") c.power = !c.power; draw(); });
      m.querySelector(".rs-close").onclick = () => { $(".rs-over").classList.remove("show"); checkCold(true); }; };
    draw(); };
  function checkCold(fromPanel) { const c = house.cold;
    if (fromPanel) { if (c.power && c.setT < 0) mistake("Too cold for this store", "Freezing (below 0 °C) suits long-term gene-bank seed dried to about 5% moisture. Seed at 12% moisture would be damaged by ice. Use 5 °C.");
      else if (c.power && c.setT > 10) mistake("Too warm to slow ageing", "Above about 10 °C seed loses vigour within months. Set 5 °C.");
      else if (c.power && c.setRH > 50) mistake("Air too humid", "Seed takes up moisture from humid air. Keep the room at 40% RH or lower.");
      if (c.power && c.setT === 5 && c.setRH <= 40) logBook("Cold room set to 5 C, " + c.setRH + "% RH; reading " + c.T.toFixed(1) + " C."); }
    if (c.power && c.setT === 5 && c.setRH <= 40 && house.doors.cold.target === 0 && !S.task.cold) complete("cold", "Cold room set to 5 °C and " + c.setRH + "% RH, door closed. It is cooling down.");
  }
  house.doors.cold.onChange = () => setTimeout(() => checkCold(false), 50);
  house.doors.store.onChange = o => { if (o) complete("store", "Tool store opened."); };
  house.onPick = id => {
    if (["boots", "gloves", "hat"].includes(id)) { farmer.wear(id); logBook("Put on " + ({ boots: "rubber boots", gloves: "work gloves", hat: "sun hat" })[id] + ".");
      if (farmer.ppe.boots && farmer.ppe.gloves && farmer.ppe.hat) complete("ppe", "Boots, gloves and sun hat on."); }
    if (id === "book") complete("book", "Field book collected from the office.");
    if (id === "tape") logBook("Took the measuring tape for the layout.");
    renderNB(); };


  // ---- start screen, trial plan, menu, save and resume
  const SAVE_KEY = "breedlab.station.v1";
  const showModal = (html, lock) => { S.lock = !!lock; $(".rs-over").classList.add("show"); const m = $(".rs-over .ts-modal"); m.innerHTML = html; return m; };
  const hideModal = () => { S.lock = false; $(".rs-over").classList.remove("show"); };
  function loadSave() { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || "null"); } catch (e) { return null; } }
  function snapshot() { const c = house.cold, st = tractor.state; let pp = { x: P.x, z: P.z, yaw: farmer.yaw };
    if (S.mode !== "walk") { const q = tractor.group.localToWorld(tractor.stepLocal.clone()).add(new THREE.Vector3(-Math.cos(st.yaw) * 0.8, 0, Math.sin(st.yaw) * 0.8)); pp = { x: q.x, z: q.z, yaw: st.yaw - Math.PI / 2 }; }
    return { v: 1, at: Date.now(), task: S.task, log: S.log, notes: S.notes, mistakes: S.mistakes, clock: S.clock, P: pp, ppe: Object.keys(farmer.ppe),
      items: Object.keys(house.items).filter(k => house.items[k].taken), doors: Object.fromEntries(Object.entries(house.doors).map(([k, d]) => [k, d.target])),
      lights: Object.fromEntries(Object.entries(house.rooms).map(([k, r]) => [k, !!r.on])), cold: { power: c.power, setT: c.setT, setRH: c.setRH, T: c.T, RH: c.RH },
      tractor: { x: st.x, z: st.z, yaw: st.yaw, hours: st.hours, fuel: st.fuel, impl: tractor.current ? tractor.current.id : null, yard: tractor.parked.map(I => [I.id, +I.g.position.x.toFixed(2), +I.g.position.z.toFixed(2), +I.g.rotation.y.toFixed(3)]) }, mask: G.dump(), lay: LAY.save(), moved: house.props.dump() }; }
  function saveGame() { if (!S.started || opts.capture) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot())); S.savedAt = Date.now(); } catch (e) {} }
  function applySave(o) {
    Object.assign(S, { task: o.task || {}, log: o.log || [], notes: o.notes || [], mistakes: o.mistakes || 0, clock: o.clock || S.clock });
    (o.ppe || []).forEach(k => farmer.wear(k));
    (o.items || []).forEach(k => { const it = house.items[k]; if (!it) return; it.taken = true; if (it.model) it.model.visible = false; });
    Object.entries(o.doors || {}).forEach(([k, v]) => { const d = house.doors[k]; if (d) { d.target = v; d.open = v; } });
    Object.entries(o.lights || {}).forEach(([k, v]) => { const r = house.rooms[k]; if (r) r.on = v; });
    Object.assign(house.cold, o.cold || {});
    if (o.tractor) { const st = tractor.state; Object.assign(st, { x: o.tractor.x, z: o.tractor.z, yaw: o.tractor.yaw, hours: o.tractor.hours, fuel: o.tractor.fuel }); const cur = o.tractor.impl && tractor.byName(o.tractor.impl);
      if (o.tractor.yard) { if (tractor.current) tractor.unhitch(); o.tractor.yard.forEach(([id, x, z, yaw]) => { const I = tractor.byName(id); if (I) { I.g.position.set(x, terrainH(x, z), z); I.g.rotation.set(0, yaw, 0); } }); if (cur) tractor.hitch(cur); }
      else if (cur && cur !== tractor.current) tractor.hitch(cur); }
    if (o.mask) G.load(o.mask); LAY.restore(o.lay); house.props.load(o.moved);
    if (o.P) api.teleport(o.P.x, o.P.z, o.P.yaw);
    S.coverage = [G.coverage(0), G.coverage(1)]; renderNB(); }
  function openStart() { const sv = loadSave();
    const m = showModal(`<div class="rs-start"><small>BreedLab · Simulation 1</small><h2>Prepare and lay out Field C</h2>
      <p>You are the trial officer at the BreedLab research station. Today you plan a maize variety trial, get ready in the farmhouse, check the seed cold room, plough and harrow Field C, then lay out and label its plots.</p>
      <div class="rs-startbtns">${sv ? `<button class="ts-btn rs-resume">Resume where you left off</button><span class="ts-small">Saved ${esc(new Date(sv.at).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" }))}, ${Object.keys(sv.task || {}).length} of ${TASKS.length} tasks done</span>` : ""}
        <button class="ts-btn ${sv ? "ghost" : ""} rs-new">Start a new trial</button></div>
      <p class="ts-small rs-keyshelp">Move with W A S D, sprint with Shift, look by dragging, use things with E. B opens the field book and Esc opens the menu. Progress is saved in this browser.</p></div>`, true);
    const r = m.querySelector(".rs-resume"); if (r) r.onclick = () => { hideModal(); S.started = true; applySave(sv); toast("Welcome back", "Your trial is where you left it.", "good"); };
    m.querySelector(".rs-new").onclick = () => { if (sv && !m.querySelector(".rs-new").dataset.sure) { const b = m.querySelector(".rs-new"); b.dataset.sure = 1; b.textContent = "Start again and replace the saved trial"; return; }
      if (sv) { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} location.reload(); return; } openPlan(); }; }
  function openPlan() { const ans = { obj: "", design: "", reps: "" };
    const draw = (err) => { const m = showModal(`<div class="rs-plan"><small>Field card</small><h2>Plan the trial</h2>
      <p>Six new maize varieties from the breeding programme (V1 to V6) and the station's check variety are ready for testing in Field C. The field falls by 3% towards a stream along its front edge, so the plots near the front stay wetter. Last season the same fertiliser was used everywhere. Trials here have had an error SD of about 0.28 t/ha, and the breeders want to detect a difference of 0.6 t/ha between two varieties.</p>
      <label>What must the trial answer?<select data-k="obj">${[["", "Choose..."], ["yield", "Which of V1 to V6 out-yield the check, and by how much"], ["fert", "The best fertiliser rate for maize in Field C"], ["prove", "Show that V1 is the best variety"]].map(([v, t]) => `<option value="${v}"${ans.obj === v ? " selected" : ""}>${t}</option>`).join("")}</select></label>
      <label>Experimental design<select data-k="design">${[["", "Choose..."], ["crd", "Completely randomised (CRD)"], ["rcbd", "Randomised complete block (RCBD), blocks across the slope"], ["split", "Split-plot"], ["alpha", "Alpha-lattice"], ["aug", "Augmented"]].map(([v, t]) => `<option value="${v}"${ans.design === v ? " selected" : ""}>${t}</option>`).join("")}</select></label>
      <label>Replicates (blocks)<select data-k="reps">${["", "2", "3", "4", "6"].map(v => `<option value="${v}"${ans.reps === v ? " selected" : ""}>${v || "Choose..."}</option>`).join("")}</select></label>
      ${err ? `<div class="rs-note"><b>${esc(err.title)}</b><p>${esc(err.body)}</p></div>` : ""}
      <div class="ts-modal-foot"><span class="ts-small">Notes on your choices go in the field book.</span><button class="ts-btn rs-planok">Confirm the plan</button></div></div>`, true);
      m.querySelectorAll("select").forEach(sel => sel.onchange = () => { ans[sel.dataset.k] = sel.value; });
      m.querySelector(".rs-planok").onclick = () => {
        if (!ans.obj || !ans.design || !ans.reps) return draw({ title: "Answer all three", body: "Choose the objective, the design and the number of replicates." });
        if (ans.obj === "fert") { mistake("This is a variety trial", "The varieties are what is being compared; fertiliser is held the same on every plot. A fertiliser-rate trial would need rates as treatments."); return draw(S.lastNote); }
        if (ans.obj === "prove") { mistake("A trial asks, it does not prove", "Set out to measure how all the entries perform against the check. Deciding the winner in advance invites bias in how plots are handled and scored."); return draw(S.lastNote); }
        if (!LAY.chooseDesign(ans.design, +ans.reps)) return draw(S.lastNote);
        logBook("Objective: compare grain yield of V1 to V6 with the check.");
        hideModal(); S.started = true; saveGame(); toast("Plan saved", "Now get ready in the farmhouse. The tool store is the blue door.", "good"); }; };
    draw(); }
  function openMenu() { if (!S.started) return; saveGame();
    const m = showModal(`<div class="rs-menu"><h2>Paused</h2><p class="ts-small">Your progress was saved just now.</p>
      <button class="ts-btn rs-m-resume">Resume</button><button class="ts-btn ghost rs-m-book">Field book</button><button class="ts-btn ghost rs-m-restart">Restart the simulation</button><button class="ts-btn ghost rs-m-quit">Save and quit to the start screen</button></div>`, false);
    m.querySelector(".rs-m-resume").onclick = hideModal; m.querySelector(".rs-m-book").onclick = openBook;
    m.querySelector(".rs-m-restart").onclick = e => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Restart and lose this trial's progress"; return; } try { localStorage.removeItem(SAVE_KEY); } catch (er) {} location.reload(); };
    m.querySelector(".rs-m-quit").onclick = () => { saveGame(); location.reload(); }; }
  $(".rs-menubtn").onclick = () => openMenu();

  // ---- tractor interactions
  const hitchPt = () => tractor.group.localToWorld(tractor.hitchLocal.clone());
  // the parked implement closest behind the tractor, if it is close enough to back onto
  function nearImpl() { const h = hitchPt(); let best = null, bd = 4.5; for (const I of tractor.parked) { const d = I.g.position.distanceTo(h); if (d < bd) { bd = d; best = I; } } return best; }
  const tInteract = [
    { id: "mount", r: 1.5, at: () => tractor.group.localToWorld(tractor.stepLocal.clone()), show: () => S.mode === "walk", label: () => "Climb onto the tractor", act: mount },
    { id: "hitch", r: 2.6, at: hitchPt, show: () => S.mode === "walk" && Math.abs(tractor.state.v) < 0.05 && !!nearImpl(), grip: () => tractor.group.localToWorld(V3(0, 0.6, -1.22)),
      label: () => "Hitch the " + nearImpl().name + (tractor.current ? " (the " + tractor.current.name + " goes back to its place)" : ""),
      act: () => { const I = nearImpl(); if (!I) return; tractor.hitch(I); audio.thud(0.8); logBook("Hitched the " + I.name + "."); toast("Hitched", "The " + I.name + " is on the three-point hitch. Climb on, then press L to lower it" + (I.ch === null ? (I.spray ? ": the booms swing out and it sprays while lowered." : ": the blade spins while lowered.") : " in the field."), "good"); saveGame(); } },
    { id: "unhitch", r: 2.6, at: hitchPt, show: () => S.mode === "walk" && Math.abs(tractor.state.v) < 0.05 && tractor.current && !nearImpl(), grip: () => tractor.group.localToWorld(V3(0, 0.6, -1.22)),
      label: () => "Unhitch the " + tractor.current.name + " and leave it here",
      act: () => { const n = tractor.current.name; tractor.unhitch(); audio.thud(0.6); logBook("Unhitched the " + n + "."); saveGame(); } },
  ];
  function mount() { if (S.carry) { toast("Hands full", "Put down the " + S.carry.label + " first (E)."); return; } if (!farmer.ppe.boots || !farmer.ppe.gloves) { mistake("Boots and gloves first", "Station rule: boots and gloves on before you operate machinery. They are on the shelf in the tool store."); return; }
    S.mode = "climb"; S.climbT = 0; farmer.vel = 0; audio.step("concrete"); }
  function dismount() { const st = tractor.state; if (st.v > 0.2) return;
    if (st.liftTarget === 1 && !st.running) {} else if (st.liftTarget === 1) mistake("Implement left raised", "Lower the implement to the ground before you leave the seat, so it cannot drop on anyone. Then switch off the engine.");
    if (st.running) { tractor.stop(); logBook("Engine off."); }
    S.mode = "walk"; scene.attach(farmer.root); const p = tractor.group.localToWorld(tractor.stepLocal.clone()).add(new THREE.Vector3(-Math.cos(st.yaw) * 0.6, 0, Math.sin(st.yaw) * 0.6));
    P.x = p.x; P.z = p.z; farmer.sit = 0; farmer.yaw = st.yaw - Math.PI / 2; farmer.root.rotation.set(0, farmer.yaw, 0); }
  const seatWorld = new THREE.Vector3();
  tractor.clamp = st => { // keep the tractor out of the farmhouse
    if (st.x > FH.x0 - 2.5 && st.x < FH.x1 + 4.0 && st.z > FH.z0 - 2.5 && st.z < FH.z1 + 2.5) { st.x = Math.max(st.x, FH.x1 + 4.0); st.v *= 0.3; } };
  tractor.onWork = (ch, gained, p) => { if (ch === 1 && !tractor.state._warnedHarrow && !G.isWorked(p.x, p.z, 0)) { tractor.state._warnedHarrow = true;
      mistake("Plough first", "The disc harrow breaks up clods left by the plough. On hard unploughed ground it just skates over the surface."); } };

  // ---- autopilot passes along x (east-west) with headland turns
  function startAuto() { if (!tractor.current || tractor.current.ch === null) { toast("No tillage implement", "Hitch the plough, disc harrow, rotavator or ridger first."); return; } const ch = tractor.current.ch, w = tractor.current.width * 0.92; const lines = [];
    for (let z = FIELD.z0 + w / 2 + 0.4; z < FIELD.z1 - w / 2; z += w) lines.push(z);
    const path = []; lines.forEach((z, i) => { const a = i % 2 ? FIELD.x1 + 1.8 : FIELD.x0 - 0.5, b = i % 2 ? FIELD.x0 - 0.5 : FIELD.x1 + 1.8; path.push({ x: a, z, lower: false }, { x: a + (b > a ? 2.4 : -2.4), z, lower: true }, { x: b, z, lower: false }); });
    // start from the pass nearest the tractor's z
    let k = 0, best = 1e9; path.forEach((p, i) => { if (i % 3) return; const d = Math.hypot(p.x - tractor.state.x, p.z - tractor.state.z); if (d < best) { best = d; k = i; } });
    S.autopilot = { path, k, ch }; S.timeScale = opts.autoScale || 4; if (!tractor.state.running) tractor.start(); }
  function stopAuto() { S.autopilot = null; S.timeScale = 1; Object.assign(tractor.keys, { up: 0, down: 0, left: 0, right: 0 }); }
  function autoStep() { const A = S.autopilot, st = tractor.state; if (!A || !st.running) return; const tgt = A.path[A.k]; if (!tgt) { stopAuto(); if (st.liftTarget === 0) tractor.toggleLift(); renderNB(); return; }
    // steer toward a look-ahead point; the implement is lowered on the straight
    const dx = tgt.x - st.x, dz = tgt.z - st.z, d = Math.hypot(dx, dz); const want = Math.atan2(dx, dz); let err = want - st.yaw; while (err > Math.PI) err -= 2 * Math.PI; while (err < -Math.PI) err += 2 * Math.PI;
    tractor.keys.left = err > 0.04 ? 1 : 0; tractor.keys.right = err < -0.04 ? 1 : 0; tractor.keys.up = 1;
    const shouldLower = A.k % 3 === 2; if (shouldLower && st.liftTarget === 1 && Math.abs(err) < 0.25) tractor.toggleLift(); if (!shouldLower && st.liftTarget === 0 && A.k % 3 === 0) tractor.toggleLift();
    if (d < (A.k % 3 === 0 ? 2.2 : 0.9)) A.k++; }

  // ---- input
  const ctrlHelp = () => S.mode === "drive" ? "W/S drive and reverse · A/D steer · L lower or raise · E engine · F climb down · drag to look" : "W A S D move · Shift sprint · E use · drag to look · scroll to zoom · B field book";
  const onKey = (e, down) => { if ($(".rs-over").classList.contains("show")) { if (down && e.key === "Escape" && !S.lock) $(".rs-over").classList.remove("show"); return; }
    if (down && e.key === "Escape") { openMenu(); return; }
    const k = e.key.toLowerCase(); keys[k] = down; audio.unlock();
    if (S.mode === "drive") { const m = { w: "up", arrowup: "up", s: "down", arrowdown: "down", a: "left", arrowleft: "left", d: "right", arrowright: "right" }[k]; if (m && !S.autopilot) tractor.keys[m] = down ? 1 : 0; }
    if (!down) return;
    if (k === "e") useNearest(); if (k === "b") openBook();
    if (S.mode === "drive") { if (k === "f") dismount(); if (k === "l") { tractor.toggleLift(); if (tractor.state.liftTarget === 0 && tractor.current) logBook("Lowered the " + tractor.current.name + "."); } }
    if (["w", "a", "s", "d", " ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) e.preventDefault(); };
  window.addEventListener("keydown", e => onKey(e, true)); window.addEventListener("keyup", e => onKey(e, false));
  let drag = null; const cv = renderer.domElement; cv.tabIndex = 0;
  cv.addEventListener("pointerdown", e => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; cv.setPointerCapture(e.pointerId); cv.focus(); audio.unlock(); });
  cv.addEventListener("pointermove", e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    cam.yaw -= dx * 0.006; cam.pitch = Math.max(-0.15, Math.min(1.1, cam.pitch + dy * 0.004)); });
  cv.addEventListener("pointerup", e => { if (drag && drag.moved < 5) clickAt(e); drag = null; });
  cv.addEventListener("wheel", e => { cam.dist = Math.max(1.6, Math.min(14, cam.dist * (1 + Math.sign(e.deltaY) * 0.1))); e.preventDefault(); }, { passive: false });
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function clickAt(e) { const r = cv.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, camera);
    if (near.cur) { useNearest(); return; }
    if (S.mode !== "walk") return; const hit = ray.intersectObjects([G.ground, G.field, house.group], true)[0]; if (hit && hit.point.distanceTo(farmer.root.position) < 40) S.walkTarget = { x: hit.point.x, z: hit.point.z }; }

  // ---- interaction lookup
  const near = { cur: null };
  function allInteract() { return [...house.interact.filter(i => !(i.hidden && i.hidden())).map(i => ({ ...i, pos: i.at })), ...tInteract.filter(t => t.show()).map(t => ({ ...t, pos: t.at() })), ...(S.mode === "walk" ? LAY.interact() : []),
    ...(S.mode === "drive" ? [{ id: "engine", label: () => tractor.state.running ? "Switch off the engine" : "Turn the key to start the engine", act: () => { const st = tractor.state;
      if (st.running) { tractor.stop(); logBook("Engine off."); } else { tractor.start(); setTimeout(() => { if (tractor.state.running) { logBook("Engine started: " + tractor.state.hours.toFixed(1) + " h on the meter."); complete("start", "Engine running. Drive to Field C."); } }, 1500); } }, pos: null }] : [])]; }
  function findNear() { if (S.mode === "drive") { const e = allInteract().find(i => i.id === "engine"); return e; } if (S.mode !== "walk") return null;
    if (S.carry) { const fp = new THREE.Vector3(P.x, P.y + 1.1, P.z), dr = house.interact.find(i => i.door && i.at.distanceTo(fp) < i.r);
      return dr ? { ...dr, pos: dr.at } : { id: "putdown", label: () => "Put down the " + S.carry.label + " (face a clear spot)", act: putDown }; }
    const fp = new THREE.Vector3(P.x, P.y + 1.1, P.z), fw = new THREE.Vector3(Math.sin(farmer.yaw), 0, Math.cos(farmer.yaw)); let best = null, bd = 1e9;
    for (const i of allInteract()) { if (!i.pos) continue; const d = i.pos.distanceTo(fp); if (d > i.r) continue; const dir = i.pos.clone().sub(fp).setY(0).normalize(); const facing = dir.dot(fw);
      const room = house.roomAt(P.x, P.z); if (i.inside && room !== i.inside) continue; if (!i.inside && room && i.id.startsWith("door:")) {}  // doors usable from both sides
      const score = d - facing * 0.6 + (i.low ? 0.9 : 0); if (score < bd) { bd = score; best = i; } }
    return best; }
  function useNearest() { const i = near.cur; if (!i || farmer.busy() || S.lowering) return; audio.unlock();
    if (i.id.startsWith("move:")) { if (i.inside === "store" && house.rooms.store.level < 0.5) { toast("Too dark", "Switch on the store light before you move the stock."); return; } const id = i.id.slice(5), obj = house.props.movables[id].obj; if (api.instant) { pickUp(id); renderNB(); return; } farmer.reach({ at: () => centre(obj), follow: 0, onGrip: () => { pickUp(id); renderNB(); } }); return; }
    if (i.id === "putdown") { i.act(); return; }
    if (i.id.startsWith("item:") && house.rooms.store.level < 0.5 && i.inside === "store") { mistake("Too dark to see the labels", "Switch on the store light first. In the dark you can pick the wrong tool or trip over the stock."); return; }
    if (i.id === "switch:store" && !house.rooms.store.on) setTimeout(() => { if (house.rooms.store.on) complete("light", "Store light on."); }, 50);
    reachThen(i, () => { i.act(); renderNB(); }); }
  // the hand travels to the real grip point and closes on it before anything happens
  const centre = o => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());
  function gripObj(i) { if (!i.id.startsWith("item:")) return null; const k = i.id.slice(5); return k.startsWith("kit-") ? LAY.kitObj(k.slice(4)) : house.items[k] && house.items[k].model; }
  function gripPoint(i) { if (i.grip) return i.grip(P); const o = gripObj(i); if (o && o.visible !== false) return centre(o);
    const p = i.pos.clone(); if (/^(pegs|str:|plot:)/.test(i.id)) p.y = floorAt(p.x, p.z) + 0.25; return p; }
  function reachThen(i, act) { if (!i.pos || api.instant) { act(); return; } const o = gripObj(i), at = gripPoint(i), door = i.id.startsWith("door:");
    const fixed = at.clone(), live = door ? () => i.grip(P) : () => fixed;
    farmer.reach({ at: live, follow: door ? 0.35 : 0.12,
      onGrip: hand => { if (o && hand) { o.userData.par = o.parent; hand.attach(o); } else act(); },
      onDone: () => { if (o && o.userData.par) { o.userData.par.attach(o); o.userData.par = null; act(); } } }); }

  // ---- picking up, carrying and putting down loose items
  function pickUp(id) { const it = house.props.lift(id); if (!it) return; S.carry = it; it.rel = it.obj.rotation.y - farmer.yaw; it.from = it.obj.position.clone(); it.fromT = 0; farmer.carry = it.push ? "push" : "hold"; farmer.oneShot = null; audio.pickup && audio.pickup(); }
  function carryPos() { const it = S.carry, fw = [Math.sin(farmer.yaw), Math.cos(farmer.yaw)], d = it.push ? 0.4 + it.half : 0.14 + it.half * 0.8;
    return [P.x + fw[0] * d, P.z + fw[1] * d]; }
  function keepClear() { return Object.values(house.doors).map(d => ({ x0: FH.x1 - 1.2, x1: FH.x1 + 0.9, z0: d.zA - 0.15, z1: d.zB + 0.15 })); }
  function putDown() { const it = S.carry; if (!it) return; const [x, z] = carryPos(); it.obj.position.x = x; it.obj.position.z = z;
    const res = house.props.drop(it, floorAt(x, z), keepClear()); if (typeof res === "string") { toast("Can't put it here", res); return; }
    S.lowering = { it, res, t: api.instant ? 1 : 0, y0: it.obj.position.y }; farmer.lowering = true; }
  const easeS = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
  function carryTick(dt) { const it = S.carry; if (!it) return; const o = it.obj;
    if (S.lowering) { const L = S.lowering; L.t += dt; const k = easeS(L.t / 0.55); o.position.y = L.y0 + (L.res.y - L.y0) * k; if (!it.push) o.rotation.z = 0;
      farmer.crouch = L.res.y - P.y < 0.55 ? Math.min(1, (0.75 - (L.res.y - P.y)) / 0.6) * Math.sin(Math.min(1, L.t / 0.65) * Math.PI) : 0;
      if (L.t > 0.7) { house.props.settle(it, L.res); S.carry = null; S.lowering = null; farmer.carry = null; farmer.lowering = false; audio.thud && audio.thud(0.25); saveGame(); } return; }
    const [x, z] = carryPos(); const tx = x, ty = (it.push ? floorAt(x, z) + it.tiltLift : P.y + it.lift) + it.bottom, tz = z;
    if (it.fromT < 1) { it.fromT = Math.min(1, it.fromT + dt / 0.4); const k = easeS(it.fromT); o.position.set(it.from.x + (tx - it.from.x) * k, it.from.y + (ty - it.from.y) * k, it.from.z + (tz - it.from.z) * k); o.rotation.z = it.tilt * k; }
    else { o.position.set(tx, ty, tz); o.rotation.z = it.tilt; } o.rotation.y = farmer.yaw + it.rel; }
  // where the hands go on a carried load: its sides, or its handles when it is pushed
  const gb = new THREE.Box3(), gc = new THREE.Vector3(), gs = new THREE.Vector3();
  farmer.carryGrips = () => { const it = S.carry; if (!it) return [null, null]; const o = it.obj, rt = new THREE.Vector3(-Math.cos(farmer.yaw), 0, Math.sin(farmer.yaw)), fw = new THREE.Vector3(Math.sin(farmer.yaw), 0, Math.cos(farmer.yaw));
    if (it.grips) { const a = o.localToWorld(it.grips[0].clone()), b = o.localToWorld(it.grips[1].clone()); return a.dot(rt) < b.dot(rt) ? [a, b] : [b, a]; }
    gb.setFromObject(o); gb.getCenter(gc); gb.getSize(gs);
    if (it.push) { const p = new THREE.Vector3(P.x, 0, P.z).clamp(gb.min, gb.max); p.y = gb.max.y - 0.04; return [p.clone().addScaledVector(rt, -0.18), p.clone().addScaledVector(rt, 0.18)]; }
    const hw = Math.abs(rt.x) * gs.x / 2 + Math.abs(rt.z) * gs.z / 2, y = gc.y + gs.y * 0.1;
    return [gc.clone().addScaledVector(rt, -hw * 0.98).setY(y).addScaledVector(fw, -0.02), gc.clone().addScaledVector(rt, hw * 0.98).setY(y).addScaledVector(fw, -0.02)]; };
  // both hands on the steering wheel at ten to two; they turn with it
  farmer.wheelGrips = () => [tractor.steerWheel.localToWorld(new THREE.Vector3(0.165, -0.095, 0.01)), tractor.steerWheel.localToWorld(new THREE.Vector3(-0.165, -0.095, 0.01))];

  // ---- walking with collision
  const solidsFor = () => house.solids.concat(tractor.implSolids());
  function collide(nx, nz) { const r = 0.28;
    for (const b of solidsFor()) { if (nx > b.x0 - r && nx < b.x1 + r && nz > b.z0 - r && nz < b.z1 + r) {
      const dl = nx - (b.x0 - r), dr = b.x1 + r - nx, dt = nz - (b.z0 - r), db = b.z1 + r - nz, m = Math.min(dl, dr, dt, db);
      if (m === dl) nx = b.x0 - r; else if (m === dr) nx = b.x1 + r; else if (m === dt) nz = b.z0 - r; else nz = b.z1 + r; } }
    // tractor body as an oriented box
    const st = tractor.state, c = Math.cos(st.yaw), s = Math.sin(st.yaw), lx = (nx - st.x) * c - (nz - st.z) * s, lz = (nx - st.x) * s + (nz - st.z) * c;
    if (lx > -1.25 && lx < 1.25 && lz > -0.9 && lz < 2.75) { const pl = [lx + 1.25, 1.25 - lx, lz + 0.9, 2.75 - lz], m = Math.min(...pl); let ax = lx, az = lz;
      if (m === pl[0]) ax = -1.25; else if (m === pl[1]) ax = 1.25; else if (m === pl[2]) az = -0.9; else az = 2.75; nx = st.x + ax * c + az * s; nz = st.z - ax * s + az * c; }
    return [nx, nz]; }
  function floorAt(x, z) { if (x > FH.x0 - 0.3 && x < FH.x1 + 0.1 && z > FH.z0 - 0.3 && z < FH.z1 + 0.3) return FH.floor; if (x > FH.x1 && x < FH.x1 + 2.6 && z > -6.3 && z < 6.3) return 0.18;
    if (x > FH.x1 + 0.7 && x < FH.x1 + 7.7 && z > -12.5 && z < -6.5) return 0.12; return terrainH(x, z); }
  let stepPhase = 0;
  function walk(dt) { let ix = 0, iz = 0; if (keys.w || keys.arrowup) iz += 1; if (keys.s || keys.arrowdown) iz -= 1; if (keys.a || keys.arrowleft) ix += 1; if (keys.d || keys.arrowright) ix -= 1;
    let mx = 0, mz = 0; const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
    if (ix || iz) { S.walkTarget = null; mx = fx * iz + fz * ix; mz = fz * iz - fx * ix; }
    else if (S.walkTarget) { const dx = S.walkTarget.x - P.x, dz = S.walkTarget.z - P.z, d = Math.hypot(dx, dz); if (d < 0.25) S.walkTarget = null; else { mx = dx / d; mz = dz / d; } }
    if (farmer.busy() || S.lowering) { mx = 0; mz = 0; }   // standing still while the hands work
    const len = Math.hypot(mx, mz);
    // brisk jog by default (as in most third-person games), Shift to sprint; outdoors only, a walk inside the farmhouse
    const indoor = !!house.roomAt(P.x, P.z), target = !len ? 0 : S.carry ? 1.3 : indoor ? 1.6 : keys.shift ? 6.0 : 3.4; farmer.vel += (target - farmer.vel) * Math.min(1, dt * 10);
    if (len) { const want = Math.atan2(mx, mz); let d = want - farmer.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; farmer.yaw += d * Math.min(1, dt * 14);
      const nx = P.x + mx / len * farmer.vel * dt, nz = P.z + mz / len * farmer.vel * dt; [P.x, P.z] = collide(nx, nz);
      if (S.carry) { const d = 0.3 + S.carry.half, cx = P.x + Math.sin(farmer.yaw) * d, cz = P.z + Math.cos(farmer.yaw) * d, [ax, az] = collide(cx, cz); P.x += ax - cx; P.z += az - cz; } }
    const fy = floorAt(P.x, P.z); P.y += (fy - P.y) * Math.min(1, dt * 12);
    farmer.root.position.set(P.x, P.y, P.z);
    const prev = stepPhase; stepPhase = farmer.phase % Math.PI; if (farmer.vel > 0.3 && stepPhase < prev) audio.step(house.roomAt(P.x, P.z) || P.y > 0.1 ? "concrete" : (P.x > FIELD.x0 && P.x < FIELD.x1 && P.z > FIELD.z0 && P.z < FIELD.z1) ? "soil" : "grass");
  }
  function climb(dt) { S.climbT += dt; const t = S.climbT, st = tractor.state; const step = tractor.group.localToWorld(tractor.stepLocal.clone());
    const seat = tractor.group.localToWorld(tractor.seatLocal.clone());
    if (t < 0.5) { const k = t / 0.5; farmer.root.position.lerpVectors(new THREE.Vector3(P.x, P.y, P.z), step, k); farmer.yaw += ((st.yaw + Math.PI / 2) - farmer.yaw) * 0.2; farmer.vel = 0.6; }
    else if (t < 1.3) { const k = (t - 0.5) / 0.8; const up = step.clone().lerp(seat, k); up.y = step.y + (seat.y - step.y) * Math.sin(k * Math.PI / 2) + Math.sin(k * Math.PI) * 0.25; farmer.root.position.copy(up);
      farmer.vel = 0; farmer.arms[1].sh.rotation.x = -2.2 * Math.sin(k * Math.PI); farmer.yaw = st.yaw + Math.PI / 2 * (1 - k); farmer.sit = k * 0.6; }
    else { farmer.sit = 1; farmer.yaw = 0; tractor.group.add(farmer.root); farmer.root.position.copy(tractor.seatLocal); farmer.root.rotation.set(0, 0, 0); S.mode = "drive"; logBook("Climbed onto the tractor. Checked fuel at " + Math.round(st.fuel * 100) + "%.");
      cam.yaw = st.yaw + Math.PI; cam.dist = 7; renderNB(); return; }
    farmer.root.rotation.y = farmer.yaw; }

  // ---- camera with collision against the building
  const camHitList = [house.group]; const cRay = new THREE.Raycaster();
  function updateCamera(dt) {
    let focus, dist = cam.dist;
    if (cam.override) { const k = cam.override.snap ? 1 : Math.min(1, dt * 3); camera.position.lerp(cam.override.pos, k); cam.look.lerp(cam.override.look, k); camera.lookAt(cam.look);
      sun.target.position.copy(cam.override.look).setY(0); sun.position.copy(sun.target.position).addScaledVector(sunDir, 120); return; }
    if (S.mode === "drive" || S.mode === "climb") { focus = tractor.group.position.clone().add(new THREE.Vector3(0, 2.0, 0)); if (S.mode === "drive") { const want = tractor.state.yaw + Math.PI; if (!drag) { let d = want - cam.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; if (Math.abs(tractor.state.v) > 0.3) cam.yaw += d * Math.min(1, dt * 1.2); } dist = Math.max(cam.dist, 5.5); } }
    else { focus = new THREE.Vector3(P.x, P.y + 1.55, P.z); const room = house.roomAt(P.x, P.z); if (room) dist = Math.min(dist, 2.2); }
    const off = new THREE.Vector3(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch));
    // keep the camera inside rooms and out of walls
    cRay.set(focus, off); cRay.far = dist; const hit = cRay.intersectObjects(camHitList, true)[0]; if (hit) dist = Math.max(0.6, hit.distance - 0.25);
    const want = focus.clone().addScaledVector(off, dist); want.y = Math.max(want.y, floorAt(want.x, want.z) + 0.3);
    cam.cur.lerp(want, Math.min(1, dt * 8)); if (cam.cur.lengthSq() === 0) cam.cur.copy(want); camera.position.copy(cam.cur);
    const side = new THREE.Vector3(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw)); const look = focus.clone().addScaledVector(side, S.mode === "walk" ? -0.35 : 0);
    cam.look.lerp(look, Math.min(1, dt * 10)); if (cam.look.lengthSq() === 0) cam.look.copy(look); camera.lookAt(cam.look);
    // sun shadow box follows the action
    const c = S.mode === "walk" ? new THREE.Vector3(P.x, 0, P.z) : tractor.group.position; sun.target.position.set(c.x, 0, c.z); sun.position.copy(sun.target.position).addScaledVector(sunDir, 120);
  }

  // ---- hints: for the next task, a "where" line in the sidebar and a glowing marker on each thing to use
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z), Fl = FH.floor;
  const doorAt = id => { const d = house.doors[id]; return { pos: V3(FH.x1 + 0.12, Fl + 1.45, (d.zA + d.zB) / 2) }; };
  const step = () => ({ pos: tractor.group.localToWorld(tractor.stepLocal.clone()).add(V3(0, 1.6, 0)) });
  function storeFirst(h) { // anything in the tool store needs the door open and the light on
    if (house.doors.store.target === 0 && house.roomAt(P.x, P.z) !== "store") return { where: "First open the tool store: the blue metal door on the veranda. " + h.where, at: [doorAt("store"), ...h.at] };
    if (!house.rooms.store.on) return { where: "Switch on the store light first: the switch is on the wall just inside the door. " + h.where, at: [{ pos: V3(FH.x1 - 0.12, Fl + 1.45, -3.25) }, ...h.at] };
    return h; }
  function driveHint(name, pct) { const st = tractor.state, inField = st.x > FIELD.x0 && st.x < FIELD.x1 && st.z > FIELD.z0 && st.z < FIELD.z1;
    if (S.mode === "walk") return { where: "Walk to the tractor and press E at its left-hand step to climb on.", at: [step()] };
    if (!st.running) return { where: "Press E to turn the key and start the engine.", at: [] };
    if (!inField) return { where: "Drive to Field C, the bare field east of the farmhouse: W to go, A and D to steer. The marker shows the way in.", at: [{ pos: V3(FIELD.x0 + 3, terrainH(FIELD.x0 + 3, Math.max(FIELD.z0 + 3, Math.min(FIELD.z1 - 3, st.z))) + 1.2, Math.max(FIELD.z0 + 3, Math.min(FIELD.z1 - 3, st.z))) }] };
    if (st.liftTarget === 1) return { where: "You are in the field. Press L to lower the " + name + ".", at: [] };
    return { where: "Drive up and down the field in straight passes, each beside the last (" + pct + "% done). Or press the button below to let the operator drive.", at: [] }; }
  function hintFor(id) { const it = house.items, c = house.cold;
    if (id === "design") return { where: "Answer the three questions on the field card and press Confirm.", at: [] };
    if (id === "store") return { where: "Walk to the farmhouse. The tool store is the blue metal door at the end of the veranda nearest the water tank. Stand by it and press E.", at: [doorAt("store")] };
    if (id === "light") return { where: "The light switch is on the wall just inside the store door, on the left as you go in. Stand by it and press E.", at: [{ pos: V3(FH.x1 - 0.12, Fl + 1.45, -3.25) }] };
    if (id === "ppe") { const miss = ["boots", "gloves", "hat"].filter(k => !farmer.ppe[k]);
      return storeFirst({ where: miss.map(k => it[k].where).join(" ") + " Stand close to each and press E.", at: miss.map(k => ({ pos: V3(0, 0.35, 0).add(house.interact.find(i => i.id === "item:" + k).at), obj: it[k].model })) }); }
    if (id === "book") { const b = { pos: V3(-2.0, Fl + 1.15, 0.35), obj: it.book.model };
      return house.doors.office.target === 0 && house.roomAt(P.x, P.z) !== "office" ? { where: "Open the office: the wooden door in the middle of the veranda (E). " + it.book.where, at: [doorAt("office"), b] } : { where: it.book.where + " Stand at the desk and press E.", at: [b] }; }
    if (id === "cold") { const ok = c.power && c.setT === 5 && c.setRH <= 40, th = { pos: V3(FH.x1 + 0.15, Fl + 1.75, house.doors.cold.zB + 0.45) };
      if (!ok) return { where: "Cold-room controller: the grey box on the veranda wall, just right of the white cold-room door. Press E, set 5 °C and 40% RH with the − and + buttons, switch it On and press Done.", at: [th] };
      return { where: "Settings are right. Now close the white cold-room door: stand by it and press E.", at: [doorAt("cold")] }; }
    if (id === "start") { if (!farmer.ppe.boots || !farmer.ppe.gloves) return hintFor("ppe");
      return S.mode === "walk" ? { where: "The tractor is parked beside the farmhouse. Walk to its left-hand step and press E to climb on, then press E again to start the engine.", at: [step()] } : { where: "Press E to turn the key and start the engine.", at: [] }; }
    if (id === "plough") { if (!tractor.current || tractor.current.id !== "plough") { const Pl = tractor.imps.plough, pp = Pl.g.position;
        return S.mode === "walk" && nearImpl() === Pl ? { where: "Press E at the back of the tractor to hitch the disc plough.", at: [{ pos: hitchPt().add(V3(0, 1.4, 0)) }] }
          : { where: "Ploughing needs the disc plough. Back the tractor up to it (marker), climb down with F and press E at the hitch.", at: [{ pos: pp.clone().add(V3(0, 1.6, 0)), obj: Pl.g }] }; }
      return driveHint("plough", Math.round(S.coverage[0] * 100)); }
    if (id === "harrow") { const cur = tractor.current; if (!cur || (cur.id !== "harrow" && cur.id !== "rotavator")) { const H = tractor.imps.harrow, hp = H.g.position;
        if (S.mode === "walk") { const ni = nearImpl();
          return ni === H ? { where: "Press E at the back of the tractor to hitch the disc harrow" + (cur ? " (the " + cur.name + " goes back to its place in the yard)." : "."), at: [{ pos: hitchPt().add(V3(0, 1.4, 0)) }] }
            : { where: "Climb back on the tractor (E at the step) and drive to the implement yard across the track south of Field C. The disc harrow is the blue one at the west end (marker).", at: [step(), { pos: hp.clone().add(V3(0, 1.6, 0)), obj: H.g }] }; }
        return { where: "Drive to the disc harrow in the implement yard (marker). Stop with the back of the tractor close to it, press F to climb down, then press E at the hitch.", at: [{ pos: hp.clone().add(V3(0, 1.6, 0)), obj: H.g }] }; }
      return driveHint(cur.name, Math.round(S.coverage[1] * 100)); }
    const h = LAY.hint(id); if (h && id === "kit" && !it.tape.taken) h.at.unshift({ pos: house.interact.find(i => i.id === "item:tape").at.clone().add(V3(0, 0.35, 0)), obj: it.tape.model });
    if (h && h.store) return storeFirst(h); return h; }
  // pulsing yellow pointer above each target, drawn on top so it shows through shelves and walls
  const pinTex = canvasTex(128, 160, (c) => { const g2 = c.createRadialGradient(64, 60, 4, 64, 60, 60); g2.addColorStop(0, "rgba(255,230,120,0.95)"); g2.addColorStop(1, "rgba(255,200,60,0)"); c.fillStyle = g2; c.fillRect(0, 0, 128, 128);
    c.beginPath(); c.moveTo(30, 52); c.lineTo(98, 52); c.lineTo(64, 150); c.closePath(); c.fillStyle = "#ffcf3a"; c.fill(); c.lineWidth = 7; c.strokeStyle = "#5a3d00"; c.stroke(); });
  const pins = Array.from({ length: 6 }, () => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: pinTex, depthTest: false, depthWrite: false, transparent: true, toneMapped: false })); sp.renderOrder = 999; sp.visible = false; scene.add(sp); return sp; });
  const glowing = new Set(); let hintT = 0;
  function glow(obj, k) { obj.traverse(o => { if (!o.isMesh) return; if (!o.userData.hlOwn) { o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone(); o.userData.hlOwn = true; }
    (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (!m.emissive) return; if (!o.userData.em0) o.userData.em0 = m.emissive.clone(); if (k) m.emissive.setRGB(1.0 * k, 0.72 * k, 0.2 * k); else m.emissive.copy(o.userData.em0); }); }); }
  function hintTick(dt) { hintT += dt; const first = TASKS.find(t => !S.task[t.id]);
    const before = S.hint && S.hint.where; S.hint = first && S.started !== false ? hintFor(first.id) : null; if ((S.hint && S.hint.where) !== before) renderNB();
    const at = (S.hint && !$(".rs-over").classList.contains("show")) ? S.hint.at || [] : [], pulse = 0.5 + 0.5 * Math.sin(hintT * 5);
    pins.forEach((sp, i) => { const a = at[i]; sp.visible = !!a; if (!a) return; const d = camera.position.distanceTo(a.pos), s = Math.max(0.16, Math.min(1.6, d * 0.045));
      sp.position.copy(a.pos).add(V3(0, s * 0.6 + 0.06 * Math.sin(hintT * 4), 0)); sp.scale.set(s, s * 1.25, 1); sp.material.opacity = 0.75 + 0.25 * pulse; });
    const now = new Set(at.filter(a => a.obj).map(a => a.obj)); glowing.forEach(o => { if (!now.has(o)) { glow(o, 0); glowing.delete(o); } });
    now.forEach(o => { glowing.add(o); glow(o, 0.18 + 0.3 * pulse); }); }

  // ---- loop
  const clock = new THREE.Clock(); let fixedDt = null, covT = 0, nbT = 0;
  const windV = new THREE.Vector3(0.9, 0, 0.5);
  function frame(dtIn) { const dt0 = Math.min(0.05, dtIn), dt = dt0 * (S.mode === "drive" ? S.timeScale : 1);
    S.clock += dt0 * (S.timeScale > 1 ? 1.5 : 0.25); wind.strength = 0.8 + 0.4 * Math.sin(wind.t * 0.13); windV.set(0.9 * wind.strength, 0, 0.5 * wind.strength); audio.wind && audio.wind(wind.strength - 0.4);
    if (S.mode === "walk") walk(dt0); else if (S.mode === "climb") climb(dt0);
    if (S.autopilot) autoStep();
    // the tractor only works soil inside the field
    const st = tractor.state, inField = st.x > FIELD.x0 - 1 && st.x < FIELD.x1 + 1 && st.z > FIELD.z0 - 1 && st.z < FIELD.z1 + 1;
    const sub = S.timeScale > 1 ? Math.ceil(S.timeScale) : 1; for (let k = 0; k < sub; k++) tractor.update(dt / sub, windV, G, inField);
    if (S.mode === "drive") farmer.setArmsWheel(1, st.steer); farmer.update(dt0, wind.t);
    house.tick.forEach(f => f(dt0, 60, wind.t)); G.tick.forEach(f => f(dt));
    covT += dt0; if (covT > 1) { covT = 0; S.coverage = [G.coverage(0), G.coverage(1)];
      if (S.coverage[0] > 0.05 && !S.ploughStarted) { S.ploughStarted = true; logBook("Started ploughing Field C along the slope contour."); }
      if (S.coverage[0] >= 0.7) complete("plough", "Field C ploughed (" + Math.round(S.coverage[0] * 100) + "%).");
      if (S.coverage[1] >= 0.7) complete("harrow", "Field C harrowed (" + Math.round(S.coverage[1] * 100) + "%). Ready for layout.");
      nbT++; if (nbT % 3 === 0) renderNB(); if (nbT % 20 === 0) saveGame(); }
    LAY.tick(dt0, P); carryTick(dt0); hintTick(dt0);
    near.cur = findNear(); farmer.lookAt = S.mode === "walk" && !S.carry && near.cur && near.cur.pos ? near.cur.pos : null;
    const pr = $(".rs-prompt"); if (near.cur && !$(".rs-over").classList.contains("show")) { pr.innerHTML = `<kbd>E</kbd> ${esc(near.cur.label())}${S.mode === "drive" ? ` &nbsp; <kbd>L</kbd> ${tractor.current ? (st.liftTarget ? "Lower the " : "Raise the ") + esc(tractor.current.name) : "Lift arms"} &nbsp; <kbd>F</kbd> Climb down` : ""}`; pr.classList.add("show"); } else pr.classList.remove("show");
    $(".rs-keys").textContent = ctrlHelp();
    const hh = Math.floor(S.clock / 60) % 24, mm = Math.floor(S.clock % 60); $(".rs-clock").textContent = `Mon 1 Jun · ${hh}:${mm < 10 ? "0" : ""}${mm} · 28 °C${S.timeScale > 1 ? " · time ×" + S.timeScale : ""}`;
    updateCamera(dt0);
    if (!(api && api.noRender)) composer.render(dt0);
  }
  let raf = 0; function loop() { raf = requestAnimationFrame(loop); if (fixedDt === null) frame(clock.getDelta()); }
  renderNB(); loop();

  // ---- hooks for tests and recording
  var api = { noRender: false, S, P, cam, farmer, tractor, house, G, renderer, camera, scene, frame, keys,
    setFixed(dt) { fixedDt = dt; }, step(n = 1, dt = 1 / 30) { for (let i = 0; i < n; i++) frame(dt); },
    press(k, down = true) { onKey({ key: k, preventDefault() {} }, down); },
    walkTo(x, z) { S.walkTarget = { x, z }; }, act(id) { const i = allInteract().find(k => k.id === id); if (i) { near.cur = i; useNearest(); } return !!i; }, mount, use() { near.cur = findNear(); useNearest(); }, near: () => near.cur && near.cur.id,
    teleport(x, z, yaw) { P.x = x; P.z = z; P.y = floorAt(x, z); if (yaw !== undefined) { farmer.yaw = yaw; cam.yaw = yaw + Math.PI; } cam.cur.set(0, 0, 0); cam.look.set(0, 0, 0); },
    LAY, openStart, openPlan, openMenu, saveGame, snapshot, applySave, startAuto, stopAuto, openBook, toast, complete, renderNB, dismount };
  return api;
}
