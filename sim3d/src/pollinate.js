/* Simulation 6: hand pollination in maize (making a single cross Line A x Line B).
 * Plan the cross and the planting dates (nicking), cover the ear shoot before the silks appear,
 * bag the male tassel the afternoon before, cut back the ear shoot, collect pollen in the morning,
 * pollinate and cover, label, then fast-forward to harvest and read the result from the kernels
 * (yellow endosperm from the male shows on the white female's ear: xenia).
 * Every action is checked as it happens; a wrong action is stopped and explained. Original artwork and code.
 * Copyright (c) 2026 Benjamin Narh-Madey. All rights reserved.
 * Usage: BreedPollinate3D.mount(element, { seed, demoCursor, quality: "auto"|"low"|"high", onComplete(record) })
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { buildWorld, h } from "./world.js";
import { workerModel, M } from "./tools.js";
import { plantModel, rowPlantGeometry, earModel, shootBagModel, tasselBagModel, knifeModel, PM } from "./plants.js";

const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const ease = k => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
function rng(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Crossing block: 3 female rows (Line A, white grain) and 2 male rows (Line B, yellow grain), 75 cm apart, plants 25 cm apart.
const FROWS = [-2.25, -1.5, -0.75], MROWS = [0.75, 1.5], ZF = 3.25, Z0 = -4;
const ACTORS = { F3: { x: -2.25, male: false, silked: true }, F1: { x: -1.5, male: false }, F2: { x: -0.75, male: false }, M1: { x: 0.75, male: true }, M2: { x: 1.5, male: true } };
const FEMALES = ["F1", "F2"];

const STAGES = [
  { id: "plan", title: "Plan the cross", clock: "Before planting", shot: "wide",
    context: "You will make the single cross Line A × Line B. Line A has white grain and Line B has yellow grain. In the crossing block, Line A is in three rows (left, white labels) and Line B in two rows (right, yellow labels).",
    subs: ["Decide which line gives the pollen.", "Plan the planting dates so that pollen and silks meet (nicking).", "Decide how Line A will be kept from pollinating itself."] },
  { id: "shoot", title: "Cover the ear shoots", clock: "Day 55, 4 pm", shot: "ears",
    context: "The ear shoots of Line A are pushing out of the leaf sheaths. A shoot must be covered with a glassine shoot bag before any silk appears; a silk that has been out in the open may already carry stray pollen.",
    subs: ["Pick up the shoot bags.", "Cover the ear shoot of a Line A plant whose silks have not appeared yet."] },
  { id: "prep", title: "Prepare the evening before", clock: "Day 58, 3 pm", shot: "tassels",
    context: "Tomorrow morning you pollinate. This afternoon, cover the tassel of the male plant so that it collects its own fresh pollen overnight, and cut back the female's ear shoot so that the silks grow out as an even brush.",
    subs: ["Put a tassel bag on a Line B tassel that is shedding pollen.", "Cut back the bagged Line A ear shoot by about 3 cm and put the shoot bag back."] },
  { id: "collect", title: "Collect the pollen", clock: "Day 59, morning", shot: "tassels",
    context: "Pollen is shed in the morning after the dew has dried and lives only a short time in the heat. Choose the time, then tap the bagged tassel so the pollen falls into the bag, and take the bag off.",
    subs: ["Choose the time to collect pollen.", "Tap the bagged Line B tassel and remove the bag with its pollen."] },
  { id: "pollinate", title: "Pollinate and cover", clock: "Day 59, 9:20 am", shot: "pollinate",
    context: "Work quickly: lift the shoot bag, dust the pollen over the silk brush, and slip the tassel bag over the ear at once. Fold it around the stalk and staple it.",
    subs: ["Carry the pollen to the bagged Line A ear shoot and pollinate it."] },
  { id: "label", title: "Label the cross", clock: "Day 59, 9:25 am", shot: "pollinate",
    context: "Write on the bag straight away; an unlabelled ear is lost to the programme. The female parent is always written first.",
    subs: ["Write the cross on the bag.", "Write the date.", "Repeat on the rest of the female row."] },
  { id: "harvest", title: "Harvest and check the seed", clock: "Day 110, harvest", shot: "table",
    context: "The ears have dried down in their bags. Harvest them with their labels, and compare your cross with an ear from a Line A plant that was left open.",
    subs: ["Fast-forward to harvest.", "Compare the kernels of the two ears.", "Save the crossing record."] }
];
const TOOLS = [{ id: "shootbag", name: "Shoot bags" }, { id: "tasselbag", name: "Tassel bags" }, { id: "knife", name: "Knife" }];
const toolName = id => (TOOLS.find(t => t.id === id) || {}).name || (id === "pollen" ? "Bag of Line B pollen" : id);

function freshState() {
  return { stage: 0, level: "guided", answers: {}, held: null, fem: null, shootBag: {}, tasselBag: false, cut: false, time: null,
    pollen: false, pollinated: false, label: {}, repeated: false, harvested: false, mistakes: 0, log: [] };
}
function detectTier(q) {
  const small = Math.min(screen.width, screen.height) < 500, mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
  const low = q === "low" || (q !== "high" && (small || mem <= 2 || cores <= 2));
  return { low, shadows: !low, shadowSize: low ? 0 : 2048, dpr: Math.min(window.devicePixelRatio || 1, low ? 1 : 2), antialias: !low };
}

function mount(root, opts) {
  opts = opts || {};
  const seed = opts.seed || 20261129, tier = detectTier(opts.quality);
  let S = freshState(), history = [], stageStart = clone(S);

  // ------------------------------------------------------------------ DOM
  root.innerHTML = ""; root.classList.add("ts-root", "t3-root");
  const sceneEl = el(root, "ts-scene t3-scene");
  const renderer = new THREE.WebGLRenderer({ antialias: tier.antialias, powerPreference: "high-performance", preserveDrawingBuffer: !!opts.demoCursor });
  renderer.setPixelRatio(tier.dpr); renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = tier.shadows; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  sceneEl.appendChild(renderer.domElement);
  const labelsEl = el(sceneEl, "t3-labels");
  const toast = el(sceneEl, "ts-toast"), overlay = el(sceneEl, "ts-overlay"), ctrl = el(sceneEl, "ts-ctrl"), hint = el(sceneEl, "ts-hint");
  const zoom = el(sceneEl, "t3-zoom"), tray = el(sceneEl, "t3-tray"), clockEl = el(sceneEl, "t3-clock");
  const nb = el(root, "ts-nb");
  const fake = opts.demoCursor ? el(sceneEl, "ts-fakecursor") : null;
  btn(ctrl, "Restart step", () => { S = clone(stageStart); history = []; overlay.className = "ts-overlay"; sync(); render(); });
  const bUndo = btn(ctrl, "Undo", () => { if (history.length) { S = history.pop(); sync(); render(); } });
  btn(zoom, "+", () => dolly(0.8)); btn(zoom, "−", () => dolly(1.25)); btn(zoom, "Reset", () => shot(STAGES[S.stage].shot), "t3-reset");
  function el(p, c) { const d = document.createElement("div"); d.className = c; p.appendChild(d); return d; }
  function btn(p, label, fn, c) { const b = document.createElement("button"); b.type = "button"; b.innerHTML = label; if (c) b.className = c; b.addEventListener("click", fn); p.appendChild(b); return b; }

  // ------------------------------------------------------------------ 3D scene
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 2000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 0.6; controls.maxDistance = 40; controls.maxPolarAngle = 1.5; controls.screenSpacePanning = true;
  const W = buildWorld(scene, tier, seed); W.soil.draw(1);
  const gy = (x, z) => h(x, z);

  // rows of plants behind the five plants the student works on (instanced, one draw call per line)
  const r0 = rng(seed), rowMats = [];
  [[FROWS, false], [MROWS, true]].forEach(([rows, male]) => {
    const spots = []; rows.forEach(x => { for (let z = Z0; z < ZF - 0.01; z += 0.25) spots.push([x + (r0() - 0.5) * 0.05, z + (r0() - 0.5) * 0.05]); });
    const im = new THREE.InstancedMesh(rowPlantGeometry(male), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), spots.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    spots.forEach(([x, z], i) => { const s = 0.92 + r0() * 0.14; m4.compose(new THREE.Vector3(x, gy(x, z), z), q.setFromAxisAngle(up, (r0() - 0.5) * 0.8 + (r0() < 0.5 ? 0 : Math.PI)), new THREE.Vector3(s, s, s)); im.setMatrixAt(i, m4); });
    im.castShadow = tier.shadows; im.receiveShadow = true; scene.add(im); rowMats.push(im.material);
  });
  // the five plants in the front row
  const actors = {};
  Object.keys(ACTORS).forEach((id, i) => { const a = ACTORS[id], p = plantModel({ male: a.male, silked: a.silked, seed: 30 + i });
    p.position.set(a.x, gy(a.x, ZF), ZF); p.rotation.y = (i % 2 ? 0.25 : -0.2); scene.add(p); actors[id] = p;
    const P = p.userData.parts; P.earHit.userData.hit = "ear:" + id; P.tasselHit.userData.hit = "tassel:" + id; });
  // row labels (stakes) and a worker
  const stakes = new THREE.Group(); scene.add(stakes);
  [[FROWS, "A", "#f4efe1"], [MROWS, "B", "#f2c230"]].forEach(([rows, t, col]) => rows.forEach(x => { const s = rowStake("Line " + t, col); s.position.set(x + 0.3, gy(x + 0.3, ZF + 0.35), ZF + 0.35); stakes.add(s); }));
  const worker = workerModel("#3f7fb5"); worker.position.set(2.9, gy(2.9, 2.2), 2.2); worker.rotation.y = -1.2; scene.add(worker);
  // harvest table with two ears, shown at the end
  const table = new THREE.Group(); table.visible = false; scene.add(table);
  const pollenMat = new THREE.PointsMaterial({ color: "#f5d23c", size: 0.006, transparent: true, opacity: 0.95, depthWrite: false });
  let puff = null;

  function rowStake(text, col) {
    const g = new THREE.Group(), c = document.createElement("canvas"); c.width = 256; c.height = 96; const x = c.getContext("2d");
    x.fillStyle = col; x.fillRect(0, 0, 256, 96); x.strokeStyle = "#2a1d10"; x.lineWidth = 8; x.strokeRect(4, 4, 248, 88);
    x.fillStyle = "#1F2A24"; x.font = "800 54px Inter, system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, 128, 50);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.7, 0.02), M.white()); post.position.y = 0.35; g.add(post);
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.11, 0.015), [M.white(), M.white(), M.white(), M.white(), new THREE.MeshStandardMaterial({ map: t }), M.white()]); board.position.y = 0.68; g.add(board);
    return g;
  }

  // tool icons rendered from their own 3D models
  const toolProto = { shootbag: shootBagModel(), tasselbag: tasselBagModel(false), knife: knifeModel(), pollen: tasselBagModel(true) };
  (function makeIcons() {
    const ir = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); ir.setSize(128, 128); ir.outputColorSpace = THREE.SRGBColorSpace; ir.toneMapping = THREE.ACESFilmicToneMapping;
    const s2 = new THREE.Scene(); s2.add(new THREE.HemisphereLight("#ffffff", "#8a7a60", 1.8)); const dl = new THREE.DirectionalLight("#fff", 2.2); dl.position.set(2, 3, 2); s2.add(dl);
    const c2 = new THREE.PerspectiveCamera(30, 1, 0.001, 10);
    TOOLS.forEach(t => { const m = toolProto[t.id].clone(); s2.add(m); const box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3()).length();
      c2.position.set(c.x + sz * 0.7, c.y + sz * 0.5, c.z + sz * 1.6); c2.lookAt(c); ir.render(s2, c2); t.icon = ir.domElement.toDataURL("image/png"); s2.remove(m); });
    ir.dispose(); ir.forceContextLoss && ir.forceContextLoss();
  })();
  TOOLS.forEach(t => { const b = btn(tray, "<img alt='' src='" + t.icon + "'><span>" + t.name + "</span>", () => act("tool:" + t.id), "t3-tool"); b.dataset.tool = t.id; t.btn = b; });

  // ------------------------------------------------------------------ camera shots
  const SHOTS = { wide: [[3.5, 3.4, 10.5], [-0.3, 1.0, 0.5]], ears: [[-1.2, 1.6, 6.1], [-1.45, 1.05, 3.2]], tassels: [[-0.3, 2.5, 7.4], [-0.4, 1.75, 3.2]],
    pollinate: [[-0.55, 1.45, 4.95], [-1.05, 1.1, 3.2]], table: [[0.25, 1.35, 6.35], [0.05, 0.86, 5.35]] };
  let camTween = null;
  function shot(name, ms) { const s = SHOTS[name] || SHOTS.wide, t1 = new THREE.Vector3(...s[1]);
    if (name === "pollinate" && S.fem) t1.x = ACTORS[S.fem].x;
    const p1 = new THREE.Vector3(...s[0]); if (name === "pollinate" && S.fem) p1.x = ACTORS[S.fem].x + 0.5;
    camTween = { t0: performance.now(), dur: ms || 1500, p0: camera.position.clone(), t0v: controls.target.clone(), p1: t1.clone().add(p1.sub(t1).multiplyScalar(Math.max(1, Math.sqrt(1.3 / camera.aspect)))), t1 }; }
  function dolly(f) { const d = camera.position.clone().sub(controls.target).multiplyScalar(f); const len = THREE.MathUtils.clamp(d.length(), controls.minDistance, controls.maxDistance); camera.position.copy(controls.target).add(d.setLength(len)); }
  camera.position.set(8, 7, 18); controls.target.set(0, 1, 0); shot("wide", 2200);

  // ------------------------------------------------------------------ labels
  let labels = [];
  function label(text, pos, cls) { const d = document.createElement("div"); d.className = "t3-pill " + (cls || ""); d.textContent = text; labelsEl.appendChild(d); labels.push({ d, p: pos.clone() }); }
  const v3 = new THREE.Vector3();
  function placeLabels() { const w = sceneEl.clientWidth, hh = sceneEl.clientHeight;
    labels.forEach(l => { v3.copy(l.p).project(camera); const vis = v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1;
      l.d.style.display = vis ? "" : "none"; if (vis) l.d.style.transform = "translate(-50%,-100%) translate(" + ((v3.x + 1) / 2 * w).toFixed(1) + "px," + ((1 - v3.y) / 2 * hh).toFixed(1) + "px)"; }); }
  const earPos = id => { const p = actors[id].userData.parts.ear, v = new THREE.Vector3(0, 0.3, 0); p.localToWorld(v); return v; };
  const tasselPos = id => { const p = actors[id].userData.parts.tassel, v = new THREE.Vector3(0, 0.5, 0); p.localToWorld(v); return v; };

  // ------------------------------------------------------------------ show the state on the plants
  const glows = new THREE.Group(); scene.add(glows);
  const glowMat = new THREE.MeshBasicMaterial({ color: "#fffbe8", transparent: true, opacity: 0.55, depthWrite: false });
  function sync() {
    Object.keys(actors).forEach(id => { const P = actors[id].userData.parts, fem = id === S.fem;
      P.shootBag.visible = !!S.shootBag[id] && !(fem && S.pollinated); P.shootBag.position.y = 0.17; P.shootBag.material.opacity = 0.72;
      P.tip.visible = !(fem && S.cut); P.husk.scale.y = 1;
      P.brush.visible = fem && S.cut && S.stage >= 3;
      P.pollBag.visible = fem && S.pollinated;
      P.tasselBag.visible = id === "M1" && S.tasselBag && !S.pollen; P.tasselBag.position.y = 0.2;
      actors[id].userData.parts.tassel.rotation.set(0, 0, 0); });
    table.visible = S.harvested;
  }
  function targets() { // what glows in guided mode
    if (S.level !== "guided") return [];
    const id = STAGES[S.stage].id;
    if (id === "shoot") return S.held === "shootbag" ? FEMALES.map(f => earPos(f)) : [];
    if (id === "prep") return S.held === "tasselbag" && !S.tasselBag ? [tasselPos("M1")] : S.held === "knife" && !S.cut ? [earPos(S.fem)] : [];
    if (id === "collect") return S.time === "9" && !S.pollen ? [tasselPos("M1")] : [];
    if (id === "pollinate") return S.pollen && !S.pollinated ? [earPos(S.fem)] : [];
    return [];
  }
  function drawGlows() { glows.clear(); targets().forEach(p => { const g = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.005, 6, 32), glowMat); g.position.copy(p); g.lookAt(camera.position); g.userData.pulse = true; glows.add(g); }); }
  function drawLabels() { labels.forEach(l => l.d.remove()); labels = [];
    const id = STAGES[S.stage].id;
    if (["shoot", "prep", "collect", "pollinate", "label"].includes(id)) Object.keys(actors).forEach(a => {
      if (id === "shoot" && a[0] === "F") label(a === "F3" ? "Line A: silks out" : "Line A", earPos(a).add(new THREE.Vector3(0, 0.12, 0)), a === "F3" ? "warn" : "");
      if ((id === "prep" || id === "collect") && (a === "M1" || a === "F1" || a === "F2")) label(a[0] === "M" ? "Line B tassel" : "Line A tassel", tasselPos(a).add(new THREE.Vector3(0, 0.15, 0)));
    });
    if (S.harvested) { label("Your cross: A × B", new THREE.Vector3(-0.17, gy(0, 5.35) + 0.95, 5.35)); label("Line A left open", new THREE.Vector3(0.22, gy(0, 5.35) + 0.95, 5.35)); }
  }

  // ------------------------------------------------------------------ animations and feedback
  let anims = [];
  function anim(dur, fn, done) { anims.push({ t0: performance.now(), dur, fn, done }); }
  let tt = null;
  function say(kind, title, body) {
    toast.className = "ts-toast show " + kind;
    toast.innerHTML = "<div class='ic'>" + (kind === "good" ? "✓" : kind === "warn" ? "!" : "×") + "</div><div><b>" + esc(title) + "</b><span>" + esc(body) + "</span></div><button class='x' aria-label='Close'>×</button>";
    toast.querySelector(".x").onclick = () => { toast.className = "ts-toast"; };
    clearTimeout(tt); tt = setTimeout(() => { toast.className = "ts-toast"; }, kind === "good" ? 3800 : 8000);
  }
  function wrong(title, body) { S.mistakes++; S.log.push(title); say("bad", title, body); render(); }
  function commit() { history.push(clone(S)); if (history.length > 60) history.shift(); }
  function next() { S.stage++; S.held = null; stageStart = clone(S); history = []; const sh = STAGES[S.stage].shot; if (sh) shot(sh); }
  const st = () => STAGES[S.stage];
  let busy = false;

  function subIdx() {
    const id = st().id;
    if (id === "plan") return ["donor", "nick", "self"].filter(k => S.answers[k]).length;
    if (id === "shoot") return S.held === "shootbag" ? 1 : 0;
    if (id === "prep") return S.tasselBag ? 1 : 0;
    if (id === "collect") return S.time === "9" ? 1 : 0;
    if (id === "label") return S.label.cross ? (S.label.date ? 2 : 1) : 0;
    if (id === "harvest") return S.harvested ? 2 : 0;
    return 0;
  }

  // ------------------------------------------------------------------ HUD and notebook
  function render() {
    scene.updateMatrixWorld(true); renderNotebook(); setGhost(); drawGlows(); drawLabels();
    const sug = suggestTool();
    TOOLS.forEach(t => { t.btn.classList.toggle("held", S.held === t.id); t.btn.classList.toggle("glow", S.level === "guided" && sug === t.id); });
    tray.style.display = ["shoot", "prep"].includes(st().id) ? "" : "none";
    clockEl.innerHTML = "" + esc(st().id === "collect" && S.time ? { "6": "Day 59, 6:30 am", "9": "Day 59, 9:00 am", "14": "Day 59, 2:00 pm" }[S.time] : st().clock);
    hint.textContent = S.held ? "Holding: " + toolName(S.held) + ". Click the plant part to use it on; click the tool again to put it back." :
      ["shoot", "prep"].includes(st().id) ? "Pick a tool from the tray. Drag to look around; scroll or pinch to zoom." : "Drag to look around; scroll or pinch to zoom. Answer in the notebook.";
    bUndo.disabled = !history.length || busy;
  }
  function suggestTool() { const id = st().id; if (S.held) return null;
    if (id === "shoot") return "shootbag"; if (id === "prep") return !S.tasselBag ? "tasselbag" : !S.cut ? "knife" : null; return null; }

  function renderNotebook() {
    const s = st(), si = subIdx();
    let h1 = "<div class='ts-nb-head'><div><small>Crossing notebook</small><b>Simulation 6: Hand pollination in maize</b></div></div>";
    h1 += "<div class='ts-nb-stages'>" + STAGES.map((x, k) => "<span class='" + (k < S.stage ? "done" : k === S.stage ? "now" : "") + "' title='" + esc(x.title) + "'>" + (k + 1) + "</span>").join("") + "</div>";
    h1 += "<div class='ts-nb-title'>" + (S.stage + 1) + ". " + esc(s.title) + "</div><div class='ts-nb-body'><div class='ts-ctx'>" + esc(s.context) + "</div>";
    s.subs.forEach((x, k) => { let c = k < si ? "done" : k === si ? "now" : ""; if (S.level === "own" && c === "") c = "dim";
      h1 += "<div class='ts-sub " + c + "'><div class='k'><span>" + String.fromCharCode(97 + k) + "</span></div><div>" + esc(x) + "</div></div>"; });
    if (s.id === "harvest" && S.harvested) h1 += resultHtml();
    if (S.stage >= 5) h1 += recordHtml();
    h1 += "</div><div class='ts-nb-foot'></div>";
    nb.innerHTML = h1;
    const foot = nb.querySelector(".ts-nb-foot");
    if (s.id === "plan") form(foot, PLAN_Q, "answers", () => { say("good", "Crossing plan written", "Line A is the female and Line B the male, planted 4 days before Line A. Next, cover the ear shoots."); next(); });
    if (s.id === "collect" && S.time !== "9") timeButtons(foot);
    if (s.id === "label" && !S.repeated) {
      if (!(S.label.cross && S.label.date)) form(foot, LABEL_Q, "label", () => { say("good", "Bag labelled", "A × B, 59 days after planting, with your initials. Now repeat on the rest of the row."); render(); });
      else btn(foot, "Repeat on the other 11 plants of the row", repeatRow, "ts-btn");
    }
    if (s.id === "harvest" && !S.harvested) btn(foot, "Fast-forward 50 days to harvest", fastForward, "ts-btn");
    if (s.id === "harvest" && S.harvested) { btn(foot, "Download the crossing record (CSV)", () => download("crossing_record_A_x_B.csv", recordCsv()), "ts-btn");
      btn(foot, "Finish simulation 6", () => { if (opts.onComplete) opts.onComplete({ record: S.record, mistakes: S.mistakes, log: S.log }); say("good", "Saved", "Your F1 seed of Line A × Line B goes into the next simulation."); }, "ts-btn ghost"); }
  }
  const PLAN_Q = [
    { k: "donor", label: "Which line gives the pollen in Line A × Line B?", opts: ["Choose...", "Line A: the first line written is the male", "Line B: the female is written first, so Line B is the male"], ok: 2,
      why: "By convention the female (seed) parent is written first. In A × B, Line A carries the ears and Line B gives the pollen." },
    { k: "nick", label: "Line A silks 58 days after planting; Line B sheds pollen from day 62. When is Line B planted?", opts: ["Choose...", "On the same day as Line A", "4 days before Line A", "4 days after Line A"], ok: 2,
      why: "Silks and pollen must meet (nicking). Line B is 4 days later to shed, so it must be planted 4 days earlier; planting it later makes the gap 8 days." },
    { k: "self", label: "How will Line A be kept from pollinating itself or its neighbours?", opts: ["Choose...", "Cover each ear shoot with a bag before its silks appear", "Pollinate in the afternoon when there is less pollen in the air", "Nothing: a plant cannot set seed with its own pollen"], ok: 1,
      why: "Maize self-pollinates freely and its pollen drifts on the wind. Only a bag put on before the first silk appears keeps the silks clean." }];
  const LABEL_Q = [
    { k: "cross", label: "Cross written on the bag", opts: ["Choose...", "Line B × Line A", "Line A × Line B", "A + B"], ok: 2, why: "The female parent is written first: this ear is on Line A, pollinated by Line B." },
    { k: "date", label: "Date written on the bag", opts: ["Choose...", "Day 0: the planting date", "Day 59: today, the pollination date", "Day 110: the expected harvest"], ok: 2, why: "Write the date of pollination. It tells you later which ears were pollinated when, and whether a late ear was a separate pollination." }];
  function form(foot, Q, key, done) {
    const f = document.createElement("div"); f.className = "ts-form";
    Q.forEach(q => { const lab = document.createElement("label"); lab.textContent = q.label; const sel = document.createElement("select"); sel.id = "p6-" + q.k;
      q.opts.forEach((o, i) => { const op = document.createElement("option"); op.value = i; op.textContent = o; sel.appendChild(op); });
      sel.value = S[key][q.k] ? q.ok : 0; if (S[key][q.k]) sel.disabled = true;
      sel.addEventListener("change", () => { const v = +sel.value; if (!v) return;
        if (v !== q.ok) { sel.value = 0; return wrong("Rethink this choice", q.why); }
        commit(); S[key][q.k] = true; if (Q.every(x => S[key][x.k])) done(); render(); });
      lab.appendChild(sel); f.appendChild(lab); });
    foot.appendChild(f);
  }
  function timeButtons(foot) {
    const row = document.createElement("div"); row.className = "p6-times";
    [["6", "6:30 am", "Dew on the tassel"], ["9", "9:00 am", "Dew dried, warm"], ["14", "2:00 pm", "Hot afternoon"]].forEach(([v, t, sub]) => {
      const b = btn(row, "<b>" + t + "</b><span>" + sub + "</span>", () => chooseTime(v), "ts-level"); b.dataset.time = v; });
    foot.appendChild(row);
  }
  function chooseTime(v) {
    if (v === "6") return wrong("Too early", "At 6:30 am the anthers are still damp with dew and have not opened, so little pollen falls. Wait until the dew has dried, from about 8 am.");
    if (v === "14") return wrong("Too late in the day", "By 2 pm most pollen has been shed, and in the heat pollen dies within minutes. Collect between about 8 and 11 am.");
    commit(); S.time = "9"; say("good", "9:00 am: the dew has dried", "The anthers are open. Tap the bagged Line B tassel to collect its pollen."); render();
  }
  function resultHtml() {
    return "<div class='ts-card'><b>Seed check</b><p>Your ear is on Line A, which has white grain, yet every kernel is yellow. Yellow endosperm is dominant and shows in the seed of the same season (xenia), so the yellow kernels prove the pollen came from Line B. There are no white kernels, so no Line A pollen got in.</p>" +
      "<p>The ear from the Line A plant whose silks were left open has mostly white kernels (pollen from Line A neighbours) with some yellow ones (pollen that drifted from the Line B rows). Its seed is a mixture and cannot be used as F1.</p>" +
      "<p>Mistakes caught: " + S.mistakes + (S.log.length ? " (" + esc(S.log.join("; ")) + ")" : "") + ".</p></div>";
  }
  function recordHtml() {
    const r = S.record || { plants: S.repeated ? 12 : 1, ears: "", kernels: "" };
    return "<div class='ts-card'><b>Crossing record</b><table class='p6-rec'><tr><th>Cross</th><th>Pollinated</th><th>Plants</th><th>Ears</th><th>Kernels per ear</th></tr>" +
      "<tr><td>Line A × Line B</td><td>Day 59</td><td>" + r.plants + "</td><td>" + (r.ears === "" ? "–" : r.ears) + "</td><td>" + (r.kernels === "" ? "–" : r.kernels) + "</td></tr></table></div>";
  }
  function recordCsv() { const r = S.record; return "female,male,cross,date_pollinated,plants_pollinated,ears_harvested,mean_kernels_per_ear,off_type_kernels\n\"Line A\",\"Line B\",\"A x B\",\"Day 59\"," + r.plants + "," + r.ears + "," + r.kernels + ",0\n"; }
  function download(name, text) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); window.SIM_LAST_DOWNLOAD = { name, text }; }

  // ------------------------------------------------------------------ actions
  function act(hit) {
    if (!hit || busy) return;
    const id = st().id;
    if (hit.startsWith("tool:")) { const t = hit.slice(5);
      if (!["shoot", "prep"].includes(id)) return;
      if (S.held === t) { S.held = null; render(); return; }
      if (S.held === "pollen") return;
      if (id === "shoot" && t !== "shootbag") return wrong("Not this tool yet", "The ear shoots need covering first: pick up the shoot bags.");
      if (id === "prep" && t === "shootbag") return wrong("The shoot is already covered", "This step needs a tassel bag for the male and the knife to cut back the ear shoot.");
      S.held = t; render(); return; }
    const [kind, who] = hit.split(":"), male = who && who[0] === "M";
    if (id === "shoot") {
      if (S.held !== "shootbag") return wrong("Pick up the shoot bags", "Ear shoots are covered with small glassine shoot bags.");
      if (kind === "tassel") return wrong("Shoot bags go on the ear shoot", "The shoot bag covers the young ear in the leaf axil, about 1 m up the stalk.");
      if (male) return wrong("That is a Line B plant", "Line B is the male. Its ears are not used in this cross; cover a Line A ear shoot.");
      if (who === "F3") return wrong("These silks are already out", "Silks that have been exposed may already have caught stray pollen. This plant cannot be used for a controlled cross; leave it and choose a shoot with no silks showing.");
      commit(); S.shootBag[who] = true; S.fem = who; S.held = null; busy = true;
      const P = actors[who].userData.parts; P.shootBag.visible = true;
      anim(700, k => { P.shootBag.position.y = 0.17 + 0.35 * (1 - ease(k)); }, () => { busy = false; FEMALES.forEach(f => { S.shootBag[f] = true; });
        say("good", "Ear shoot covered", "The glassine bag goes on before any silk appears. The other clean shoots in the row are covered the same way."); next(); sync(); render(); });
      render(); return;
    }
    if (id === "prep") {
      if (!S.held) return wrong("Pick a tool first", "Use a tassel bag on the male tassel and the knife on the bagged ear shoot.");
      if (S.held === "tasselbag") {
        if (kind !== "tassel") return wrong("Tassel bags go on the tassel", "Slip the bag over the Line B tassel at the top of the plant.");
        if (!male) return wrong("That is a Line A tassel", "Pollen for A × B must come from Line B, the male (yellow labels, right).");
        if (who !== "M1") return wrong("Use the front Line B plant", "Work on the plant next to you.");
        commit(); S.tasselBag = true; S.held = null; busy = true; const P = actors.M1.userData.parts; P.tasselBag.visible = true;
        anim(700, k => { P.tasselBag.position.y = 0.2 + 0.5 * (1 - ease(k)); }, () => { busy = false; say("good", "Tassel bagged", "Fold the bag around the stalk and clip it. Overnight it fills with fresh Line B pollen and keeps out stray pollen."); afterPrep(); });
        render(); return; }
      if (S.held === "knife") {
        if (kind !== "ear" || who !== S.fem) return wrong("Cut back the bagged ear shoot", "Take the shoot bag off the Line A ear you covered, cut 3 cm off the husk tip, and put the bag straight back.");
        commit(); S.cut = true; S.held = null; busy = true; const P = actors[who].userData.parts;
        anim(1300, k => { P.shootBag.position.y = 0.17 + 0.3 * Math.sin(Math.PI * Math.min(1, k * 1.05)); P.tip.visible = k < 0.5; }, () => { busy = false;
          say("good", "Ear shoot cut back", "With the husk tip removed, the silks grow out overnight as an even brush that is easy to pollinate."); afterPrep(); });
        render(); return; }
    }
    if (id === "collect") {
      if (S.time !== "9") return wrong("Choose the time first", "Decide in the notebook when to collect the pollen.");
      if (kind !== "tassel" || who !== "M1") return wrong("Collect from the bagged tassel", "Tap the Line B tassel that carries the bag.");
      commit(); busy = true; const P = actors.M1.userData.parts; spawnPuff(tasselPos("M1"), 0.12, 0.25);
      anim(1500, k => { P.tassel.rotation.z = 0.18 * Math.sin(k * Math.PI * 8) * (1 - k); }, () => { busy = false; S.pollen = true; S.held = "pollen"; sync();
        say("good", "Pollen collected", "Hold the bag upright, fold the top, and go straight to the Line A plant. Pollen dies within minutes in the sun."); next(); render(); });
      render(); return;
    }
    if (id === "pollinate") {
      if (kind !== "ear" || male) return wrong("Pollinate the Line A ear", "Pollen goes on the silks of the bagged Line A ear shoot.");
      if (who === "F3") return wrong("These silks were left open", "This ear may already be pollinated by stray pollen. Use the ear that was covered before its silks appeared.");
      if (who !== S.fem) return wrong("Use the ear you prepared", "The ear you cut back yesterday has a fresh silk brush; pollinate that one.");
      commit(); busy = true; S.held = null; const P = actors[who].userData.parts; P.brush.visible = true;
      anim(2600, k => { P.shootBag.position.y = 0.17 + 0.6 * Math.min(1, k * 4); P.shootBag.material.opacity = 0.72 * (1 - Math.min(1, k * 4));
        if (k > 0.2 && !puff) spawnPuff(earPos(who).add(new THREE.Vector3(0, 0.05, 0)), 0.06, 0.15);
        if (k > 0.75) { P.pollBag.visible = true; P.pollBag.position.y = 0.14 + 0.4 * (1 - ease((k - 0.75) / 0.25)); } },
        () => { busy = false; S.pollinated = true; sync();
          say("good", "Pollinated and covered", "The pollen went on the silk brush and the tassel bag now covers the ear, folded around the stalk and stapled."); next(); render(); });
      render(); return;
    }
  }
  function afterPrep() { if (S.tasselBag && S.cut) { say("good", "Ready for the morning", "Tassel bagged and ear shoot cut back. Overnight the silks grow out as a brush."); next(); } sync(); render(); }
  function spawnPuff(at, spread, fall) {
    const n = 160, g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), vel = [], r = rng(seed + 9);
    for (let i = 0; i < n; i++) { pos[i * 3] = at.x + (r() - 0.5) * spread; pos[i * 3 + 1] = at.y + r() * spread; pos[i * 3 + 2] = at.z + (r() - 0.5) * spread; vel.push(0.4 + r() * 0.8); }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); puff = new THREE.Points(g, pollenMat); scene.add(puff); const y0 = pos.slice();
    anim(1600, k => { for (let i = 0; i < n; i++) pos[i * 3 + 1] = y0[i * 3 + 1] - fall * vel[i] * k; g.attributes.position.needsUpdate = true; pollenMat.opacity = 0.95 * (1 - k * k); },
      () => { scene.remove(puff); g.dispose(); puff = null; pollenMat.opacity = 0.95; });
  }
  function repeatRow() { commit(); S.repeated = true; S.record = { plants: 12, ears: "", kernels: "" };
    say("good", "12 plants pollinated", "Each bag is labelled Line A × Line B, Day 59. Next, fast-forward to harvest."); next(); render(); }
  function fastForward() {
    commit(); busy = true; const r = rng(seed + 21), ears = 11 + (r() < 0.5 ? 1 : 0), kernels = Math.round(380 + r() * 60);
    S.record = { plants: 12, ears, kernels };
    // two ears on a table: the cross (all yellow kernels on a white-grained female) and an open-pollinated Line A ear (mixed)
    table.clear();
    const tz = 5.35, ty = gy(0, tz);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.5), M.wood()); top.position.set(0, ty + 0.78, tz); top.castShadow = top.receiveShadow = true; table.add(top);
    [[-0.4, -0.2], [0.4, -0.2], [-0.4, 0.2], [0.4, 0.2]].forEach(([x, z]) => { const l = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.78, 0.04), M.darkwood()); l.position.set(x, ty + 0.39, tz + z); table.add(l); });
    const yel = [], mix = []; for (let i = 0; i < 16 * 34; i++) { yel.push(r() < 0.5 ? "#f2b630" : "#eaa72a"); mix.push(r() < 0.27 ? "#f0b32e" : r() < 0.5 ? "#efe7cf" : "#e6dcc0"); }
    const e1 = earModel(yel, 16, 34), e2 = earModel(mix, 16, 34); e1.position.set(-0.17, ty + 0.825, tz); e2.position.set(0.22, ty + 0.825, tz); e1.rotation.y = 0.15; e2.rotation.y = -0.1;
    table.add(e1, e2);
    // the plants dry down
    Object.keys(actors).forEach(id => actors[id].traverse(o => { if (o.isMesh && o.material === PM.leaf()) o.material = dryLeaf; }));
    anim(2500, k => { dryLeaf.color.lerpColors(new THREE.Color("#4f8a3a"), new THREE.Color("#b99d62"), k); rowMats.forEach(m => m.color.lerpColors(new THREE.Color("#ffffff"), new THREE.Color("#e8c890"), k)); clockEl.innerHTML = "Day " + Math.round(59 + 51 * k); },
      () => { busy = false; S.harvested = true; sync(); shot("table", 1800); say("good", "Harvested " + ears + " ears of A × B", "Compare the kernels of your cross with the open Line A ear."); render(); });
    render();
  }
  const dryLeaf = new THREE.MeshStandardMaterial({ color: "#4f8a3a", roughness: 0.8, side: THREE.DoubleSide });

  // ------------------------------------------------------------------ held tool follows the pointer
  const ghost = new THREE.Group(); scene.add(ghost);
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let pointerWorld = null;
  function setGhost() { ghost.clear(); if (!S.held) return; const m = toolProto[S.held].clone(); m.scale.setScalar(S.held === "knife" ? 0.6 : 0.24); ghost.add(m); if (pointerWorld) ghost.position.copy(pointerWorld); }
  function setNdc(e) { const rb = renderer.domElement.getBoundingClientRect(); ndc.set((e.clientX - rb.left) / rb.width * 2 - 1, -(e.clientY - rb.top) / rb.height * 2 + 1); ray.setFromCamera(ndc, camera); }
  const pickables = () => Object.values(actors);
  function pick(e) { setNdc(e); const hits = ray.intersectObjects(pickables(), true);
    for (const x of hits) { let o = x.object; while (o) { if (o.userData.hit) return o.userData.hit; o = o.parent; } } return null; }
  let down = null; const cv = renderer.domElement;
  cv.addEventListener("pointermove", e => { if (fake) { const rb = sceneEl.getBoundingClientRect(); fake.style.left = (e.clientX - rb.left) + "px"; fake.style.top = (e.clientY - rb.top) + "px"; }
    setNdc(e); // the held tool floats 40 cm in front of the camera, under the pointer
    pointerWorld = ray.ray.at(Math.min(0.9, camera.position.distanceTo(controls.target) * 0.32), new THREE.Vector3()); pointerWorld.add(new THREE.Vector3(0.03, -0.06, 0)); if (ghost.children.length) ghost.position.copy(pointerWorld);
    const hit = pick(e); cv.style.cursor = hit ? "pointer" : S.held ? "crosshair" : "grab"; });
  sceneEl.addEventListener("pointermove", e => { if (fake && e.target !== cv) { const rb = sceneEl.getBoundingClientRect(); fake.style.left = (e.clientX - rb.left) + "px"; fake.style.top = (e.clientY - rb.top) + "px"; } });
  cv.addEventListener("pointerdown", e => { down = { x: e.clientX, y: e.clientY }; });
  cv.addEventListener("pointerup", e => { if (!down) return; const moved = Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y) > 7; down = null; if (!moved) act(pick(e)); });

  // ------------------------------------------------------------------ loop
  function resize() { const w = sceneEl.clientWidth, hh = sceneEl.clientHeight; renderer.setSize(w, hh, false); camera.aspect = w / hh; camera.fov = w / hh < 0.9 ? 52 : 38; camera.updateProjectionMatrix(); }
  new ResizeObserver(resize).observe(sceneEl); resize();
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const now = performance.now(), t = clock.getElapsedTime();
    if (camTween) { const k = Math.min(1, (now - camTween.t0) / camTween.dur), e = ease(k); camera.position.lerpVectors(camTween.p0, camTween.p1, e); controls.target.lerpVectors(camTween.t0v, camTween.t1, e); if (k >= 1) camTween = null; }
    anims = anims.filter(a => { const k = Math.min(1, (now - a.t0) / a.dur); a.fn(k); if (k >= 1) { if (a.done) a.done(); return false; } return true; });
    glows.children.forEach(g => { const s = 1 + 0.06 * Math.sin(t * 3); g.scale.set(s, s, s); g.lookAt(camera.position); });
    if (!busy) Object.values(actors).forEach((a, i) => { a.userData.parts.tassel.rotation.x = 0.03 * Math.sin(t * 1.1 + i); });
    const L = worker.userData.limbs; L.a1.rotation.x = 0.15 * Math.sin(t * 1.3); L.a2.rotation.x = -0.15 * Math.sin(t * 1.3);
    W.water.material.color.setHSL(0.56, 0.42, 0.5 + 0.03 * Math.sin(t * 1.7));
    controls.enabled = !camTween; controls.update();
    renderer.render(scene, camera); placeLabels();
  });

  // ------------------------------------------------------------------ start screen
  function start() {
    overlay.innerHTML = "<div class='ts-modal ts-start'><div class='ts-kicker'>Simulation 6</div><h2>Hand pollination in maize</h2>" +
      "<p>Make the single cross Line A × Line B by hand in a crossing block: plan the planting dates, cover the ear shoot before the silks appear, bag the male tassel, collect the pollen at the right time, pollinate, cover and label. Then fast-forward to harvest and check from the kernels that your cross worked.</p>" +
      "<h4>Choose your level</h4><div class='ts-levels'><button class='ts-level sel' data-l='guided'><b>Guided</b><span>Targets glow and every step is spelled out.</span></button>" +
      "<button class='ts-level' data-l='own'><b>On my own</b><span>No highlights. Mistakes are still caught and explained.</span></button></div>" +
      "<div class='ts-modal-foot'><span></span><button class='ts-btn' id='ts-start'>Start</button></div></div>";
    overlay.className = "ts-overlay show";
    overlay.querySelectorAll(".ts-level").forEach(b => { b.onclick = () => { S.level = b.getAttribute("data-l"); overlay.querySelectorAll(".ts-level").forEach(x => x.classList.toggle("sel", x === b)); }; });
    overlay.querySelector("#ts-start").onclick = () => { overlay.className = "ts-overlay"; stageStart = clone(S); render(); };
  }
  sync(); render(); start();

  function screenOf(hit) {
    if (hit.startsWith("tool:")) { const b = tray.querySelector("[data-tool='" + hit.slice(5) + "']").getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }
    const [kind, who] = hit.split(":"); if (!actors[who]) return null; const c = kind === "ear" ? earPos(who).add(new THREE.Vector3(0, -0.12, 0)) : tasselPos(who).add(new THREE.Vector3(0, -0.25, 0));
    c.project(camera); const rb = cv.getBoundingClientRect(); return { x: rb.left + (c.x + 1) / 2 * rb.width, y: rb.top + (1 - c.y) / 2 * rb.height };
  }
  return { state: () => S, screenOf, busy: () => busy || !!camTween || anims.length > 0, tier, load: o => { S = Object.assign(freshState(), clone(o)); stageStart = clone(S); history = []; overlay.className = "ts-overlay"; sync(); render(); } };
}

window.BreedPollinate3D = { mount };
