/* BreedLab 3D trial simulation 1: plan and lay out the trial.
 * State the question, choose the design and replicates, plough, lay out with tape, pegs and
 * string, randomise and label. Every action is checked as it happens; a wrong action is
 * stopped and explained. Original artwork and code.
 * Copyright (c) 2026 Benjamin Narh-Madey. All rights reserved.
 * Usage: BreedTrial3D.mount(element, { seed, demoCursor, quality: "auto"|"low"|"high", onComplete(record) })
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { buildWorld, h, FIELD, groundPatch } from "./world.js";
import { toolModel, pegModel, stakeModel, tractorModel, workerModel, maizeGeometry, M } from "./tools.js";
import { buildFarmhouse, itemModel } from "./farmhouse.js";
import { STATIONS, seasonFor, loadSite, dayMonth } from "./site.js";
import { harvest, toCsv, quickSummary, siteYield } from "./engine.js";
const GENTRISE_URL = "https://gentrise-app.share.connect.posit.cloud/";

const ENTRIES = ["V1", "V2", "V3", "V4", "V5", "V6", "CHK"];
const ECOL = { V1: "#F2C14E", V2: "#E07A5F", V3: "#81B29A", V4: "#5B8DB8", V5: "#B392AC", V6: "#F4A261", CHK: "#E9ECEF" };
const POWER = { 2: 44, 3: 67, 4: 82, 5: 90 }; // % power for 0.6 t/ha, error SD 0.28 t/ha, 7 entries (computed in R)
const PW = 3.75, GX = 0.5, PL = 5, AL = 1, X0 = -(7 * PW + 6 * GX) / 2, X1 = -X0;

function rng(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuffle(a, r) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const ease = k => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;

function grid(reps) {
  const total = reps * PL + (reps - 1) * AL, zTop = -total / 2 - 1.5, plots = [];
  for (let r = 0; r < reps; r++) for (let c = 0; c < 7; c++) { const x0 = X0 + c * (PW + GX), z0 = zTop + r * (PL + AL);
    plots.push({ i: r * 7 + c, r, c, x0, x1: x0 + PW, z0, z1: z0 + PL }); }
  return { plots, zTop, zB: zTop + total, alleys: Array.from({ length: reps - 1 }, (_, k) => zTop + (k + 1) * PL + k * AL + AL / 2) };
}

const STAGES = [
  { id: "question", title: "State the question", shot: "wide",
    context: "Six new maize varieties (V1 to V6) from the WACCI programme are ready for testing at Nyankpala. Your field is Field C: open land with a 3% slope falling towards the stream (towards you), maize last season with the same fertiliser everywhere. First write down exactly what the trial must answer.",
    subs: ["Choose the objective of the trial.", "Decide whether a check variety is included.", "Name the response you will measure.", "Set the smallest difference worth detecting."] },
  { id: "design", title: "Choose the design and replicates", shot: "wide",
    context: "Field card: a 3% slope falls towards the stream, so plots near the stream are wetter. Last season's trials here had an error SD of about 0.28 t/ha. You want to detect 0.6 t/ha between two varieties.",
    subs: ["Choose an experimental design.", "Choose the number of replicates."] },
  { id: "plough", title: "Prepare the land", shot: "plough",
    context: "Plough and harrow the whole field the same way before marking any plot.",
    subs: ["Click the tractor.", "Choose the ploughing direction on the field."] },
  { id: "store", title: "Collect the tools", shot: "store",
    context: "The land is ready. Fetch what you need to lay out and label the plots from the tool store in the farmhouse. Click a tool to put it in the wheelbarrow.",
    subs: ["Choose the tools for measuring, marking corners, marking blocks, randomising and labelling.", "Take the wheelbarrow to the field."] },
  { id: "layout", title: "Lay out the plots", shot: "corner",
    context: "Plots are 3.75 m wide (5 rows at 75 cm) and 5 m long, with 1 m alleys between blocks. Start from a straight base line with a square corner.",
    subs: ["Pick up the tape measure and run the base line between the two front corner pegs.", "Square the left corner: put the side peg where the 3-4-5 diagonal reads 5.00 m.", "Pick up the pegs and mallet and peg every plot corner.", "Mark the blocks with string across the slope."] },
  { id: "random", title: "Randomise and label", shot: "label",
    context: "Chance, not you, decides which entry goes in which plot. Draw a ticket from the hat, then push its labelled stake in at the front of the next plot.",
    subs: ["Draw a ticket from the hat.", "Put the stake in the next plot, left to right.", "Finish the first block.", "Randomise the remaining plots the same way."] },
  { id: "done", title: "Field map ready", shot: "done",
    context: "Your field is laid out and every plot is labelled. Simulation 2 (seed and planting) starts from this field.",
    subs: ["Check your field map and the summary of your choices.", "Fast-forward the season to harvest.", "Download the harvest data and analyse it in GenTriSE."] },
  { id: "dry", title: "Dry the seed", shot: "dry",
    context: "The grain from each block is spread on tarpaulins on the drying floor. Seed must be dried before storage: above about 13% moisture it heats, moulds and loses germination. Read the moisture meter each day.",
    subs: ["Dry the grain in the sun and read the meter each day.", "Bag the seed once it is dry enough to store."] },
  { id: "cold", title: "Store the seed", shot: "cold",
    context: "The seed bags go into the cold room. Set the room for seed you will plant within the next few years, then carry the bags in and shelve them by plot.",
    subs: ["Set the temperature and humidity of the cold room.", "Carry the seed bags in and shelve them.", "Save your work."] }
];
const DESIGNS = [
  { id: "crd", name: "Completely randomised (CRD)", note: "All plots randomised together, no blocks." },
  { id: "rcbd", name: "Randomised complete block (RCBD)", note: "Every entry once in each block; blocks group similar plots." },
  { id: "split", name: "Split-plot", note: "A second factor on large main plots, entries on subplots." },
  { id: "alpha", name: "Alpha-lattice", note: "Small incomplete blocks within each replicate." },
  { id: "aug", name: "Augmented", note: "New entries unreplicated; checks repeated in every block." }
];
const TOOLS = [{ id: "tape", name: "Tape measure" }, { id: "pegs", name: "Pegs and mallet" }, { id: "reel", name: "String reel" }, { id: "hat", name: "Hat of tickets" }, { id: "stakes", name: "Plot stakes" }];
const toolName = id => (TOOLS.find(t => t.id === id) || {}).name || (id === "ticket" ? "Ticket" : id === "tractor" ? "Tractor" : id);

function freshState() {
  return { stage: 0, level: "guided", answers: {}, field: "C", design: null, reps: null, ploughed: 0, ploughing: false,
    kit: [], moist: null, mlog: [], bagged: false, coldSet: false, stored: false, baseline: false, square: false, pegged: 0, pegA: null, strings: [], labels: {}, ticket: null, next: -1, held: null, mistakes: 0, log: [] };
}

function detectTier(q) {
  const small = Math.min(screen.width, screen.height) < 500, mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
  const low = q === "low" || (q !== "high" && (small || mem <= 2 || cores <= 2));
  return { low, shadows: !low, shadowSize: low ? 0 : 2048, dpr: Math.min(window.devicePixelRatio || 1, low ? 1 : 2), antialias: !low };
}

// ============================================================================ mount
function mount(root, opts) {
  opts = opts || {};
  const seed = opts.seed || 20261129, r0 = rng(seed);
  const world = { hats: [0, 1, 2, 3, 4].map(() => shuffle(ENTRIES, r0)), crd: shuffle([].concat(ENTRIES, ENTRIES, ENTRIES, ENTRIES, ENTRIES), r0),
    soilAt: (x, z) => 0.9 * (z / FIELD.d) + 0.08 * Math.sin(0.25 * x + seed % 7) + (Math.hypot(x - 12, (z - 13.5) * 1.6) < 6 ? 0.25 : 0) };
  const tier = detectTier(opts.quality);
  let S = freshState(), history = [], stageStart = clone(S);

  // ------------------------------------------------------------------ DOM
  root.innerHTML = ""; root.classList.add("ts-root", "t3-root");
  const sceneEl = el(root, "ts-scene t3-scene");
  const renderer = new THREE.WebGLRenderer({ antialias: tier.antialias, powerPreference: "high-performance", preserveDrawingBuffer: !!opts.demoCursor });
  renderer.setPixelRatio(tier.dpr); renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = tier.shadows; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  sceneEl.appendChild(renderer.domElement);
  const labelsEl = el(sceneEl, "t3-labels");
  const toast = el(sceneEl, "ts-toast"), overlay = el(sceneEl, "ts-overlay"), ctrl = el(sceneEl, "ts-ctrl"), hint = el(sceneEl, "ts-hint");
  const zoom = el(sceneEl, "t3-zoom"), tray = el(sceneEl, "t3-tray");
  const nb = el(root, "ts-nb");
  const fake = opts.demoCursor ? el(sceneEl, "ts-fakecursor") : null;
  btn(ctrl, "Restart step", () => { S = clone(stageStart); history = []; overlay.className = "ts-overlay"; render(); });
  const bUndo = btn(ctrl, "Undo", () => { if (history.length) { S = history.pop(); render(); } });
  btn(zoom, "+", () => dolly(0.8)); btn(zoom, "−", () => dolly(1.25)); btn(zoom, "Reset", () => shot(STAGES[S.stage].shot), "t3-reset");
  function el(p, c) { const d = document.createElement("div"); d.className = c; p.appendChild(d); return d; }
  function btn(p, label, fn, c) { const b = document.createElement("button"); b.type = "button"; b.innerHTML = label; if (c) b.className = c; b.addEventListener("click", fn); p.appendChild(b); return b; }

  // ------------------------------------------------------------------ 3D scene
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.3, 2000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 6; controls.maxDistance = 95; controls.maxPolarAngle = 1.38; controls.screenSpacePanning = false;
  const W = buildWorld(scene, tier, seed);
  const FH = buildFarmhouse(scene, tier);
  const tractor = tractorModel(); tractor.traverse(o => { o.userData.hit = "tractor"; }); scene.add(tractor);
  const workers = [workerModel("#d9893b"), workerModel("#3f7fb5")];
  workers[0].position.set(X0 - 4, 0, 20.5); workers[1].position.set(X1 + 4.5, 0, 20); workers[0].rotation.y = 0.6; workers[1].rotation.y = -0.4;
  workers.forEach(w => { w.position.y = h(w.position.x, w.position.z); scene.add(w); });
  const dyn = new THREE.Group(); scene.add(dyn);
  const ghost = new THREE.Group(); scene.add(ghost);
  const pegProto = pegModel(), bluePeg = pegModel("blue");
  const stakeProto = {}; ENTRIES.forEach(e => { stakeProto[e] = stakeModel(e, ECOL[e]); });
  const toolProto = {}; TOOLS.forEach(t => { toolProto[t.id] = toolModel(t.id); });
  const STORE = [{ id: "tape", need: 1 }, { id: "pegs", need: 1 }, { id: "reel", need: 1 }, { id: "hat", need: 1 }, { id: "stakes", need: 1 },
    { id: "hoe", name: "Hoe", why: "The hoe is for weeding once the crop is up. Laying out needs tools for measuring and marking." },
    { id: "cutlass", name: "Cutlass", why: "The field is already cleared and ploughed, so there is nothing to cut while laying out." },
    { id: "sprayer", name: "Knapsack sprayer", why: "The sprayer is for herbicide or insecticide. Nothing is sprayed while the plots are marked out." },
    { id: "watering", name: "Watering can", why: "Plots are not watered while they are being marked out." }];
  const itemProto = {}; STORE.forEach(it => { if (!it.need) itemProto[it.id] = itemModel(it.id); });
  const seedBag = itemModel("seedbag"), meter = itemModel("meter");
  const storeName = it => it.need ? toolName(it.id) : it.name;
  const glowMat = new THREE.MeshBasicMaterial({ color: "#ffd84a", transparent: true, opacity: 0.75, depthWrite: false });
  const hiMat = new THREE.MeshBasicMaterial({ color: "#ffd84a", transparent: true, opacity: 0.32, depthWrite: false });
  const plotMat = new THREE.MeshBasicMaterial({ color: "#fff6d5", transparent: true, opacity: 0.07, depthWrite: false });
  const stringMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.6 });
  const tapeMat = new THREE.MeshStandardMaterial({ color: "#f7d046", roughness: 0.4, emissive: "#6b5200", emissiveIntensity: 0.25 });
  const diagMat = new THREE.LineBasicMaterial({ color: "#ffe680" });
  const lineMat = new THREE.LineDashedMaterial({ color: "#fff6d5", dashSize: 0.45, gapSize: 0.3, transparent: true, opacity: 0.9 });
  const tractorHome = new THREE.Vector3(14, 0, 22.3); placeTractor(tractorHome.x, tractorHome.z, Math.PI);

  function placeTractor(x, z, yaw) { tractor.position.set(x, h(x, z), z); tractor.rotation.set(0, yaw, 0); }

  // tool icons: each tool rendered once from its own 3D model
  (function makeIcons() {
    const ir = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); ir.setSize(128, 128); ir.outputColorSpace = THREE.SRGBColorSpace; ir.toneMapping = THREE.ACESFilmicToneMapping;
    const s2 = new THREE.Scene(); s2.add(new THREE.HemisphereLight("#ffffff", "#8a7a60", 1.6)); const dl = new THREE.DirectionalLight("#fff", 2.2); dl.position.set(2, 3, 2); s2.add(dl);
    const c2 = new THREE.PerspectiveCamera(30, 1, 0.01, 10);
    TOOLS.forEach(t => { const m = toolProto[t.id].clone(); s2.add(m); const box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3()).length();
      c2.position.set(c.x + sz * 0.9, c.y + sz * 0.75, c.z + sz * 1.35); c2.lookAt(c); ir.render(s2, c2); t.icon = ir.domElement.toDataURL("image/png"); s2.remove(m); });
    ir.dispose(); ir.forceContextLoss && ir.forceContextLoss();
  })();
  TOOLS.forEach(t => { const b = btn(tray, "<img alt='' src='" + t.icon + "'><span>" + t.name + "</span>", () => act("tool:" + t.id), "t3-tool"); b.dataset.tool = t.id; t.btn = b; });

  // ------------------------------------------------------------------ camera shots
  const SHOTS = { wide: [[3, 12.5, 54], [0, -0.5, -1]], plough: [[0, 15, 52], [3, -0.5, 3]], corner: [[0, 15, 49], [0, -0.8, 6]], square: [[-9, 7, 21], [-14, -0.6, 7]],
    pegs: [[0, 21, 43], [0, -0.5, 0]], grow: [[-18, 9, 30], [-4, 0.6, 2]], done: [[-3, 18, 45], [-3.5, -0.5, 0]], label: [[0, 15, 37], [0, -0.5, 2]] };
  Object.assign(SHOTS, FH.shots);
  let camTween = null;
  function shot(name, ms) { const s = SHOTS[name] || SHOTS.wide; camTween = { t0: performance.now(), dur: ms || 1500, p0: camera.position.clone(), t0v: controls.target.clone(), p1: new THREE.Vector3(...s[1]).add(new THREE.Vector3(...s[0]).sub(new THREE.Vector3(...s[1])).multiplyScalar(Math.max(1, Math.sqrt(1.3 / camera.aspect)))), t1: new THREE.Vector3(...s[1]) }; }
  function dolly(f) { const d = camera.position.clone().sub(controls.target).multiplyScalar(f); const len = THREE.MathUtils.clamp(d.length(), controls.minDistance, controls.maxDistance); camera.position.copy(controls.target).add(d.setLength(len)); }
  camera.position.set(0, 60, 80); controls.target.set(0, 0, 0); shot("wide", 2200);

  // ------------------------------------------------------------------ labels (HTML pills tracked in 3D)
  let labels = [];
  function label(text, pos, cls) { const d = document.createElement("div"); d.className = "t3-pill " + (cls || ""); d.textContent = text; labelsEl.appendChild(d); labels.push({ d, p: pos.clone() }); }
  const v3 = new THREE.Vector3();
  function placeLabels() { const w = sceneEl.clientWidth, hh = sceneEl.clientHeight;
    labels.forEach(l => { v3.copy(l.p).project(camera); const vis = v3.z < 1 && Math.abs(v3.x) < 1.2 && Math.abs(v3.y) < 1.2;
      l.d.style.display = vis ? "" : "none"; if (vis) l.d.style.transform = "translate(-50%,-100%) translate(" + ((v3.x + 1) / 2 * w).toFixed(1) + "px," + ((1 - v3.y) / 2 * hh).toFixed(1) + "px)"; }); }

  // ------------------------------------------------------------------ dynamic layer, rebuilt from the state
  const at = (x, z, lift) => new THREE.Vector3(x, h(x, z) + (lift || 0), z);
  function add(o, hit) { if (hit) o.traverse(c => { c.userData.hit = hit; }); dyn.add(o); return o; }
  function put(proto, x, z, hit, s) { const o = proto.clone(); o.position.copy(at(x, z)); if (s) o.scale.setScalar(s); return add(o, hit); }
  function glow(x, z, s) { const g = new THREE.Mesh(new THREE.TorusGeometry(0.45 * (s || 1), 0.04, 8, 28), glowMat); g.rotation.x = -Math.PI / 2; g.position.copy(at(x, z, 0.08)); g.userData.pulse = true; g.userData.own = true; return add(g); }
  function rope(pts, rad, m, own) { const curve = new THREE.CatmullRomCurve3(pts); const t = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(8, pts.length * 4), rad, 6), m); t.castShadow = true; t.userData.own = true; return add(t); }
  function along(xa, za, xb, zb, lift, n) { const pts = []; for (let k = 0; k <= n; k++) { const x = xa + (xb - xa) * k / n, z = za + (zb - za) * k / n; pts.push(at(x, z, lift)); } return pts; }
  function quadOn(x0, x1, z0, z1, m, hit, lift) { const q = groundPatch(x0, x1, z0, z1, 4, 4, lift || 0.06, m); q.userData.own = true; return add(q, hit); }

  function clearDyn() { dyn.traverse(o => { if (o.userData.own && o.geometry) o.geometry.dispose(); }); dyn.clear(); labels.forEach(l => l.d.remove()); labels = []; }
  function build() {
    clearDyn(); farmBuild();
    const id = STAGES[S.stage].id, guided = S.level === "guided", g = S.reps ? grid(S.reps) : null;
    // plough direction choices
    if (id === "plough" && S.held === "tractor") {
      arrow(-17, -6, 4, -6, "#fff6d5", "plough:across"); label("Plough across the slope", at(-6.5, -8, 0.4));
      arrow(11, -13, 11, 12, "#f7d046", "plough:down"); label("Plough up and down the slope", at(11, 14, 0.4));
    }
    if (id === "plough" && !S.ploughing && S.ploughed === 0) { label("Tractor and plough", tractor.position.clone().add(new THREE.Vector3(0, 3.6, 0)), "dark");
      if (guided && S.held !== "tractor") glow(tractor.position.x, tractor.position.z, 4); }
    if (!g) return;
    const fl = [X0, g.zB], fr = [X1, g.zB];
    if (id === "layout" || S.baseline) { put(pegProto, fl[0], fl[1], id === "layout" && !S.baseline ? "corner:FL" : null, 1.6); put(pegProto, fr[0], fr[1], id === "layout" && !S.baseline ? "corner:FR" : null, 1.6);
      if (id === "layout" && !S.baseline) { add(hitBox(fl[0], fl[1], "corner:FL")); add(hitBox(fr[0], fr[1], "corner:FR"));
        if (guided) { glow(fl[0], fl[1]); glow(fr[0], fr[1]); } label("Front left corner", at(fl[0], fl[1], 1.4)); label("Front right corner", at(fr[0], fr[1], 1.4)); } }
    if (S.pegA && S.held === "tape") glow(S.pegA === "FL" ? fl[0] : fr[0], fl[1], 1.4);
    if (S.baseline) rope(along(X0, g.zB, X1, g.zB, 0.12, 30), 0.03, tapeMat);
    if (id === "layout" && S.baseline && !S.square) squareChoices(g);
    if (S.square) { put(pegProto, X0, g.zB - 4, null, 1.6); rope(along(X0, g.zB, X0, g.zTop, 0.12, 20), 0.025, tapeMat); }
    if (S.pegged) plotGrid(g);
    if ((id === "layout" && S.pegged && S.design === "rcbd") || S.strings.length) blockPegs(g, id === "layout");
    S.strings.forEach(z => { const pts = along(X0 - 1.2, z, X1 + 1.2, z, 0.32, 24); pts.forEach((p, k) => { p.y -= 0.12 * Math.sin(Math.PI * k / 24); }); rope(pts, 0.022, stringMat); });
    if (S.design === "rcbd" && S.pegged && S.strings.length === S.reps - 1) for (let r = 0; r < S.reps; r++) label("Block " + (r + 1), at(X0 - 3.2, g.zTop + r * (PL + AL) + PL / 2, 0.6), "dark");
    if (S.pegged) g.plots.forEach(p => { const lab = S.labels[p.i]; if (lab) { const o = put(stakeProto[lab], p.x0 + 0.5, p.z1 - 0.35, null, 1.5); if (S.justPlaced === p.i) dropIn(o); } });
    if (id === "random" && S.next >= 0 && guided && S.held === "ticket") { const np = g.plots[S.next]; quadOn(np.x0, np.x1, np.z0, np.z1, hiMat, null, 0.08); }
  }
  function farmBuild() {
    const id = STAGES[S.stage].id, sp = FH.spots, up = (v, y) => v.clone().add(new THREE.Vector3(0, y, 0));
    const barrow = itemModel("barrow"); barrow.position.copy(sp.barrow); barrow.rotation.y = Math.PI / 2; barrow.userData.own = false; add(barrow);
    STORE.forEach(it => { const proto = it.need ? toolProto[it.id] : itemProto[it.id], o = proto.clone(), k = S.kit.indexOf(it.id);
      if (k >= 0) { o.scale.setScalar(1.3); o.position.copy(sp.barrow).add(new THREE.Vector3(-0.2 + (k % 2) * 0.3, 0.45, -0.35 + Math.floor(k / 2) * 0.32)); add(o); return; }
      o.scale.setScalar(it.need ? 2.2 : 1.25); o.position.copy(sp[it.id]); if (it.need) o.rotation.y = Math.PI / 2; add(o, id === "store" ? "store:" + it.id : null);
      if (id === "store") { const b = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.6, 0.55), new THREE.MeshBasicMaterial({ visible: false })); b.position.copy(up(sp[it.id], 0.25)); b.userData.own = true; add(b, "store:" + it.id);
        label(storeName(it), up(sp[it.id], it.id === "hoe" ? 1.45 : 0.62)); } });
    if (id === "store" && S.kit.length) label("Wheelbarrow: " + S.kit.length + " of 5", up(sp.barrow, 1.3), "dark");
    const drying = id === "dry" && !S.bagged, m = S.moist === null ? 26 : S.moist, col = new THREE.Color("#c98d22").lerp(new THREE.Color("#f0cf6a"), Math.min(1, (26 - m) / 14));
    FH.heaps.forEach(hp => { hp.visible = drying; hp.material.color.copy(col); });
    if (drying) { const mt = meter.clone(); mt.scale.setScalar(2.2); mt.position.copy(FH.tarps[2]).add(new THREE.Vector3(0.9, 0, 1.1)); add(mt); label("Moisture " + m.toFixed(1) + "%", up(mt.position, 0.75), "wide"); }
    if (S.bagged) for (let i = 0; i < 28; i++) { const b = seedBag.clone(); b.scale.setScalar(1.3);
      if (S.stored) b.position.copy(FH.coldShelves[i]); else b.position.copy(FH.tarps[0]).add(new THREE.Vector3(-0.9 + (i % 7) * 0.3, 0, 2.2 + Math.floor(i / 7) * 0.32));
      add(b, id === "cold" && !S.stored ? "bags" : null); }
    if (id === "cold" && S.bagged && !S.stored) { label("Seed bags (28 plots)", FH.tarps[0].clone().add(new THREE.Vector3(0, 0.9, 2.7))); if (S.level === "guided" && S.coldSet) glow(FH.tarps[0].x, FH.tarps[0].z + 2.7, 1.6); }
    FH.setDisplay(S.coldSet ? 5 : 27, S.coldSet ? 40 : 78);
  }
  function hitBox(x, z, hit, w) { const b = new THREE.Mesh(new THREE.BoxGeometry(w || 1.4, 1.8, w || 1.4), new THREE.MeshBasicMaterial({ visible: false })); b.position.copy(at(x, z, 0.8)); b.userData.own = true; b.userData.hit = hit; return b; }
  function arrow(xa, za, xb, zb, color, hit) {
    const len = Math.hypot(xb - xa, zb - za), sh = new THREE.Shape();
    sh.moveTo(0, -0.45); sh.lineTo(len - 2.2, -0.45); sh.lineTo(len - 2.2, -1.2); sh.lineTo(len, 0); sh.lineTo(len - 2.2, 1.2); sh.lineTo(len - 2.2, 0.45); sh.lineTo(0, 0.45);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: false }); geo.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.5 }));
    m.position.copy(at(xa, za, 0.55)); m.rotation.order = "YZX"; m.rotation.y = -Math.atan2(zb - za, xb - xa); m.rotation.z = Math.atan2(h(xb, zb) - h(xa, za), len);
    m.castShadow = true; m.userData.own = true; m.userData.pulse2 = true; add(m, hit);
  }
  function squareChoices(g) {
    const zq = g.zB - 4, foot = [X0 + 3, g.zB], guided = S.level === "guided";
    rope(along(X0, g.zB, foot[0], foot[1], 0.16, 6), 0.045, new THREE.MeshStandardMaterial({ color: "#c0392b" })); label("3 m", at(X0 + 1.5, g.zB, 0.6));
    [{ id: "a", dx: 0.69, read: "4.62 m" }, { id: "b", dx: 0, read: "5.00 m" }, { id: "c", dx: -0.64, read: "5.41 m" }].forEach(o => {
      const x = X0 + o.dx, d = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 24), new THREE.MeshStandardMaterial({ color: "#fff6d5", emissive: "#5c4a1c", emissiveIntensity: 0.25 }));
      d.position.copy(at(x, zq, 0.08)); d.userData.own = true; add(d, "sq:" + o.id); add(hitBox(x, zq, "sq:" + o.id, 0.55));
      const ln = new THREE.BufferGeometry().setFromPoints(along(foot[0], foot[1], x, zq, 0.12, 10)), line = new THREE.Line(ln, diagMat); line.userData.own = true; add(line);
      const ln2 = new THREE.BufferGeometry().setFromPoints(along(X0, g.zB, x, zq, 0.12, 10)), line2 = new THREE.Line(ln2, diagMat); line2.userData.own = true; add(line2);
      label(o.read, at(x + (o.id === "a" ? 0.9 : o.id === "c" ? -0.9 : 0), zq - (o.id === "b" ? 0.9 : 0.2), 0.5)); if (guided && o.id === "b") {} });
    label("4 m up the side: where does the diagonal read 5 m?", at(X0 + 2.5, g.zB - 6.5, 0.6), "wide");
  }
  let pegMeshes = null;
  function plotGrid(g) {
    const pts = []; g.plots.forEach(p => { [[p.x0, p.z0, p.x1, p.z0], [p.x1, p.z0, p.x1, p.z1], [p.x1, p.z1, p.x0, p.z1], [p.x0, p.z1, p.x0, p.z0]].forEach(([a, b, c, d]) => {
      const seg = along(a, b, c, d, 0.05, 6); for (let k = 0; k < 6; k++) pts.push(seg[k], seg[k + 1]); }); });
    const lg = new THREE.BufferGeometry().setFromPoints(pts), ls = new THREE.LineSegments(lg, lineMat); ls.computeLineDistances(); ls.userData.own = true; add(ls);
    const corners = []; g.plots.forEach(p => corners.push([p.x0, p.z0], [p.x1, p.z0], [p.x0, p.z1], [p.x1, p.z1]));
    const n = Math.min(corners.length, Math.floor(S.pegAnim === undefined ? corners.length : S.pegAnim));
    pegMeshes = []; corners.slice(0, n).forEach(([x, z]) => pegMeshes.push(put(pegProto, x, z, null, 1.3)));
    const id = STAGES[S.stage].id;
    if (id === "random" || id === "layout") g.plots.forEach(p => quadOn(p.x0 + 0.05, p.x1 - 0.05, p.z0 + 0.05, p.z1 - 0.05, plotMat, "plot:" + p.i, 0.04));
  }
  function blockPegs(g, pickable) {
    const sel = S.pegA, guided = S.level === "guided";
    g.alleys.forEach((z, k) => { [["L", X0 - 1.2], ["R", X1 + 1.2]].forEach(([s, x]) => { put(bluePeg, x, z, pickable ? "peg:" + s + (k + 1) : null, 1.8); if (pickable) add(hitBox(x, z, "peg:" + s + (k + 1)));
      if (pickable && (sel === s + (k + 1) || (guided && !S.strings.includes(z) && s === "L" && !sel))) glow(x, z, 1.2); }); });
    if (!pickable) return;
    for (let c = 1; c < 7; c++) { const x = X0 + c * (PW + GX) - GX / 2; [["T", g.zTop - 1.2], ["B", g.zB + 1.2]].forEach(([s, z]) => { put(bluePeg, x, z, "peg:" + s + c, 1.8); add(hitBox(x, z, "peg:" + s + c)); if (sel === s + c) glow(x, z, 1.2); }); }
  }

  // ------------------------------------------------------------------ animations
  let anims = [];
  function anim(dur, fn, done) { anims.push({ t0: performance.now(), dur, fn, done }); }
  function dropIn(o) { const y1 = o.position.y; o.position.y += 2.5; anim(420, k => { o.position.y = y1 + 2.5 * (1 - ease(k)); }); S.justPlaced = -1; }

  // ------------------------------------------------------------------ feedback
  let tt = null;
  function say(kind, title, body) {
    toast.className = "ts-toast show " + kind;
    toast.innerHTML = "<div class='ic'>" + (kind === "good" ? "✓" : kind === "warn" ? "!" : "×") + "</div><div><b>" + esc(title) + "</b><span>" + esc(body) + "</span></div><button class='x' aria-label='Close'>×</button>";
    toast.querySelector(".x").onclick = () => { toast.className = "ts-toast"; };
    clearTimeout(tt); tt = setTimeout(() => { toast.className = "ts-toast"; }, kind === "good" ? 3800 : 8000);
  }
  function wrong(title, body) { S.mistakes++; S.log.push(title); say("bad", title, body); render(); }
  function commit() { history.push(clone(S)); if (history.length > 80) history.shift(); }
  function next() { S.stage++; S.held = null; S.pegA = null; stageStart = clone(S); history = []; const sh = STAGES[S.stage].shot; if (sh) shot(sh); }
  const st = () => STAGES[S.stage];
  const siteName = () => S.site ? S.site.site.name : "the station";
  const envName = () => S.site ? S.site.site.name.split(/[,(]/)[0].trim() : "BreedLab";
  function contextOf(s) {
    if (!S.site) return s.context; const c = S.site.climate, so = S.site.soil, d = S.site.dates;
    const card = "Field card: open land with a 3% slope falling towards the stream (towards you), maize last season with the same fertiliser everywhere. Last season at this site (" + d.start + " to " + d.end + "): " + c.rain + " mm of rain, mean maximum " + c.tmax + " °C, longest dry spell " + c.dryspell + " days. Soil, 0 to 30 cm: pH " + so.ph + ", organic carbon " + so.soc + "%" + (so.clay !== null ? ", clay " + so.clay + "%" : "") + ".";
    if (s.id === "question") return "Six new maize varieties (V1 to V6) from the WACCI programme are ready for testing at " + siteName() + ". " + card + " First write down exactly what the trial must answer.";
    if (s.id === "design") return card + " Last season's trials here had an error SD of about 0.28 t/ha. You want to detect 0.6 t/ha between two varieties.";
    return s.context;
  }
  function siteCard() { if (!S.site) return ""; const x = S.site;
    return "<div class='ts-card t3-site'><b>" + esc(x.site.name) + "</b> <small>" + x.site.lat.toFixed(2) + ", " + x.site.lon.toFixed(2) + "</small><p>Climate: " + esc(x.sources.climate) + ".<br>Soil: " + esc(x.sources.soil) + ".</p>" +
      ((x.approxClimate || x.approxSoil) ? "<p class='t3-warn'>Some values are approximate because live data could not be loaded. Connect to the internet and restart to use measured data.</p>" : "") + "</div>"; }
  function subIdx() {
    const id = st().id;
    if (id === "question") return ["objective", "check", "response", "diff"].filter(k => S.answers[k]).length;
    if (id === "design") return S.design ? 1 : 0;
    if (id === "plough") return S.held === "tractor" ? 1 : 0;
    if (id === "store") return S.kit.length >= 5 ? 1 : 0;
    if (id === "dry") return S.bagged ? 1 : 0;
    if (id === "cold") return !S.coldSet ? 0 : !S.stored ? 1 : 2;
    if (id === "layout") return !S.baseline ? 0 : !S.square ? 1 : !S.pegged ? 2 : 3;
    if (id === "random") { const n = Object.keys(S.labels).length; return n >= 7 ? 3 : n === 0 && !S.ticket ? 0 : S.ticket ? 1 : 2; }
    return 0;
  }

  // ------------------------------------------------------------------ render HUD + rebuild 3D layer
  function render() {
    build(); renderNotebook(); setGhost();
    TOOLS.forEach(t => { t.btn.classList.toggle("held", S.held === t.id); t.btn.classList.toggle("glow", S.level === "guided" && suggestTool() === t.id); });
    tray.style.display = ["layout", "random"].includes(st().id) ? "" : "none";
    hint.textContent = S.held ? "Holding: " + toolName(S.held) + ". Click where to use it; click the tool again to put it back." : (["layout", "random"].includes(st().id) ? "Pick a tool from the tray. Drag to look around." : st().id === "plough" ? "Click the tractor. Drag to look around." : st().id === "store" ? "Click a tool on the shelves to put it in the wheelbarrow." : st().id === "cold" ? "Set the room in the notebook, then carry the bags in." : "Drag to look around the field. Answer in the notebook.");
    bUndo.disabled = !history.length;
  }
  function suggestTool() { const id = st().id; if (S.held) return null;
    if (id === "layout") return !S.baseline || !S.square ? "tape" : !S.pegged ? "pegs" : "reel";
    if (id === "random") return Object.keys(S.labels).length < 7 ? "hat" : null; return null; }

  function renderNotebook() {
    const s = st(), si = subIdx();
    let h1 = "<div class='ts-nb-head'><div><small>Field notebook</small><b>Simulation 1: Plan and lay out the trial</b></div></div>";
    h1 += "<div class='ts-nb-stages'>" + STAGES.map((x, k) => "<span class='" + (k < S.stage ? "done" : k === S.stage ? "now" : "") + "' title='" + esc(x.title) + "'>" + (k + 1) + "</span>").join("") + "</div>";
    h1 += "<div class='ts-nb-title'>" + (S.stage + 1) + ". " + esc(s.title) + "</div><div class='ts-nb-body'><div class='ts-ctx'>" + esc(contextOf(s)) + "</div>" + (s.id === "question" ? siteCard() : "");
    s.subs.forEach((x, k) => { let c = s.id === "done" ? "now" : k < si ? "done" : k === si ? "now" : ""; if (S.level === "own" && c === "") c = "dim";
      h1 += "<div class='ts-sub " + c + "'><div class='k'><span>" + String.fromCharCode(97 + k) + "</span></div><div>" + esc(x) + "</div></div>"; });
    if (s.id === "done") h1 += (S.harvest && !S.growing ? harvestHtml() : "") + summaryHtml();
    if (s.id === "store") h1 += "<div class='ts-card'><b>In the wheelbarrow</b><p>" + (S.kit.length ? S.kit.map(k => esc(toolName(k))).join(", ") : "Nothing yet.") + "</p></div>";
    if (s.id === "dry") h1 += "<div class='ts-card'><b>Moisture meter readings</b><p>" + S.mlog.map((m, d) => "Day " + d + ": " + m.toFixed(1) + "%").join("<br>") + "</p><p class='ts-small'>Safe to store: 13% or below.</p></div>";
    if (s.id === "cold" && S.stored) h1 += "<div class='ts-card'><b>Seed in store</b><p>28 plot bags at " + S.moist.toFixed(1) + "% moisture, kept at 5 °C and 40% relative humidity. Seed kept like this stays viable for several years, so it can be planted again or shared.</p></div>";
    if (s.id === "random" || s.id === "done") h1 += fieldMapHtml();
    h1 += "</div><div class='ts-nb-foot'></div>";
    nb.innerHTML = h1;
    const foot = nb.querySelector(".ts-nb-foot");
    if (s.id === "question") questionForm(foot);
    if (s.id === "design") btn(foot, S.design ? "Change design or replicates" : "Open the design cards", openDesign, "ts-btn");
    if (s.id === "random" && Object.keys(S.labels).length >= 7 && Object.keys(S.labels).length < 7 * S.reps) btn(foot, "Randomise and label the remaining plots", autoRandom, "ts-btn");
    if (s.id === "done" && !S.harvest) btn(foot, "Fast-forward the season to harvest", fastForward, "ts-btn");
    if (s.id === "done" && S.harvest && !S.growing) { btn(foot, "Download harvest data for GenTriSE (CSV)", () => download(fileStem() + "_trial.csv", toCsv(S.harvest)), "ts-btn");
      btn(foot, "Download the site file (CSV)", () => download(fileStem() + "_site.csv", siteCsv()), "ts-btn ghost");
      const a = document.createElement("a"); a.href = GENTRISE_URL; a.target = "_blank"; a.rel = "noopener"; a.className = "ts-btn t3-link"; a.textContent = "Open GenTriSE (opens a new tab)"; foot.appendChild(a);
      btn(foot, "Next: dry and store the seed", () => { next(); S.moist = 26; S.mlog = [26]; stageStart = clone(S); render(); }, "ts-btn ghost"); }
    if (s.id === "store" && S.kit.length >= 5) btn(foot, "Take the wheelbarrow to the field", () => { say("good", "Tools at the field", "Start with the tape measure on the front corners."); next(); render(); }, "ts-btn");
    if (s.id === "dry") { btn(foot, "Dry one more day in the sun", dryDay, "ts-btn ghost"); btn(foot, "Bag the seed now", bagSeed, "ts-btn"); }
    if (s.id === "cold" && !S.coldSet) coldForm(foot);
    if (s.id === "cold" && S.coldSet && !S.stored) btn(foot, "Carry the seed bags into the cold room", carryBags, "ts-btn");
    if (s.id === "cold" && S.stored) btn(foot, "Finish simulation 1", () => { if (opts.onComplete) opts.onComplete(record()); say("good", "Saved", "Your field, design, harvest and stored seed carry over to the next simulation."); }, "ts-btn");
  }
  function questionForm(foot) {
    const Q = [
      { k: "objective", label: "Objective", opts: ["Choose...", "Find which new varieties out-yield the farmers' variety", "Describe how the new varieties look", "Find the best nitrogen rate for maize"], ok: 1 },
      { k: "check", label: "Check variety", opts: ["Choose...", "Include the farmers' variety (CHK) in every replicate", "No check needed: compare the new varieties only"], ok: 1 },
      { k: "response", label: "Main response", opts: ["Choose...", "Grain yield, t/ha at 15% moisture", "Number of cobs on the whole field", "Plant height at harvest"], ok: 1 },
      { k: "diff", label: "Smallest difference worth detecting", opts: ["Choose...", "0.05 t/ha (about 1%)", "0.6 t/ha (about 14%)", "2.5 t/ha (about 60%)"], ok: 2 }];
    const form = document.createElement("div"); form.className = "ts-form";
    Q.forEach(q => { const lab = document.createElement("label"); lab.textContent = q.label; const sel = document.createElement("select"); sel.id = "ts-q-" + q.k;
      q.opts.forEach((o, i) => { const op = document.createElement("option"); op.value = i; op.textContent = o; sel.appendChild(op); });
      sel.value = S.answers[q.k] ? q.ok : 0; if (S.answers[q.k]) sel.disabled = true;
      sel.addEventListener("change", () => { const v = +sel.value; if (!v) return;
        if (v !== q.ok) { const why = { objective: "The trial tests six new varieties against what farmers grow now. Describing them or testing nitrogen is a different trial.",
            check: "Without the farmers' variety in the trial you cannot say whether a new variety is better than what farmers already grow.",
            response: "Yield per hectare, corrected to a standard moisture, is what farmers and the release committee compare. Whole-field counts mix up varieties.",
            diff: v === 1 ? "A 1% difference is far smaller than plot-to-plot variation; no field trial could detect it with a sensible number of plots." : "A 60% difference is so large that it would miss every useful improvement. Pick the smallest gain that matters to farmers." }[q.k];
          sel.value = 0; return wrong("Rethink this choice", why); }
        commit(); S.answers[q.k] = true;
        if (Object.keys(S.answers).length === 4) { say("good", "Question written", "Objective, check, response and target difference are in the protocol. Next, choose the design."); next(); }
        render(); });
      lab.appendChild(sel); form.appendChild(lab); });
    foot.appendChild(form);
  }
  function summaryHtml() {
    const dn = DESIGNS.find(d => d.id === S.design).name, ev = expected();
    return "<div class='ts-card'><b>Your choices</b><p>Field C, " + dn + ", " + S.reps + " replicates (" + 7 * S.reps + " plots), power about " + POWER[S.reps] + "% for 0.6 t/ha.</p>" +
      "<p>On this field the expected LSD (5%) is <b>" + ev.mine.toFixed(2) + " t/ha</b> with your design, against " + ev.other.toFixed(2) + " t/ha with " + (S.design === "rcbd" ? "a CRD" : "an RCBD with blocks across the slope") + ". " +
      (S.design === "rcbd" ? "Blocking across the slope removes the slope from the error." : "The slope stays in the error, so differences must be larger to be detected.") + "</p>" +
      "<p>Mistakes caught: " + S.mistakes + "." + (S.log.length ? " (" + S.log.slice(0, 8).map(esc).join("; ") + ")" : "") + "</p></div>";
  }
  function expected() {
    const g = grid(S.reps), soil = g.plots.map(p => world.soilAt((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2));
    const noise = 0.28 * 0.28 * 0.55, mean = soil.reduce((a, b) => a + b, 0) / soil.length;
    const vcrd = soil.reduce((a, x) => a + (x - mean) ** 2, 0) / (soil.length - 1);
    let vblk = 0, n = 0; for (let r = 0; r < S.reps; r++) { const row = soil.slice(r * 7, r * 7 + 7), m = row.reduce((a, b) => a + b, 0) / 7; row.forEach(x => { vblk += (x - m) ** 2; }); n += 6; } vblk /= n;
    const lsd = v => 2.05 * Math.sqrt(2 * (v + noise) / S.reps);
    return { mine: S.design === "rcbd" ? lsd(vblk) : lsd(vcrd), other: S.design === "rcbd" ? lsd(vcrd) : lsd(vblk) };
  }
  function fieldMapHtml() {
    if (!S.reps) return "";
    let m = "<div class='ts-map'><b>Field map</b> <small>(top = far end, top of the slope)</small><table>";
    for (let r = 0; r < S.reps; r++) { m += "<tr><th>" + (S.design === "rcbd" ? "B" : "R") + (r + 1) + "</th>";
      for (let c = 0; c < 7; c++) { const i = r * 7 + c, lab = S.labels[i]; m += "<td style='background:" + (lab ? ECOL[lab] : "#F4F1E8") + "'><small>" + (i + 1) + "</small>" + (lab || "") + "</td>"; } m += "</tr>"; }
    return m + "</table></div>";
  }
  const record = () => ({ site: S.site, kit: S.kit, seedMoisture: S.moist, storage: S.stored ? { tempC: 5, rh: 40 } : null, design: S.design, reps: S.reps, labels: S.labels, harvest: S.harvest, mistakes: S.mistakes, log: S.log });
  const fileStem = () => envName().toLowerCase().replace(/\W+/g, "_") + "_" + (S.design || "trial");
  function download(name, text) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); window.SIM_LAST_DOWNLOAD = { name, text }; }
  function siteCsv() { const x = S.site; return "env,latitude,longitude,start,end,note\n\"" + envName() + "\"," + x.site.lat.toFixed(2) + "," + x.site.lon.toFixed(2) + "," + x.dates.start + "," + x.dates.end + ",\"BreedLab simulated trial: " + x.site.name.replace(/"/g, "") + "\"\n"; }
  function plotsForEngine() { const g = grid(S.reps), seen = {};
    return g.plots.map(p => { const e = S.labels[p.i]; seen[e] = (seen[e] || 0) + 1;
      return { plot: p.i + 1, rep: S.design === "rcbd" ? p.r + 1 : seen[e], row: p.r + 1, col: p.c + 1, x: (p.x0 + p.x1) / 2, z: (p.z0 + p.z1) / 2, entry: e }; }); }
  function harvestHtml() { const q = quickSummary(S.harvest), sy = siteYield(S.site.climate, S.site.soil);
    return "<div class='ts-card'><b>Harvest: " + S.harvest.length + " plots</b><p>Grain yield at 15% moisture, mean " + q.grand.toFixed(2) + " t/ha. Last season at " + esc(envName()) + " gave an attainable yield of about " + sy.mean.toFixed(1) + " t/ha" +
      (sy.stress > 0.3 ? ", with clear drought stress." : ".") + "</p><p>Variety means (not yet tested for significance): " + q.means.map(m => esc(m.g) + " " + m.m.toFixed(2)).join(", ") + ".</p>" +
      "<p>Download the file and open it in GenTriSE (single trial analysis) to run the ANOVA for your design, compare the varieties with the check, and see whether the differences are real. Add the site file to see the season's climate.</p></div>"; }
  let maize = null;
  function fastForward() {
    if (S.harvest || !S.site) return; commit();
    S.harvest = harvest(plotsForEngine(), S.site, { seed: seed + 7, env: envName(), fieldDepth: FIELD.d }); shot("grow", 1600);
    const g = grid(S.reps), per = tier.low ? [3, 5] : [5, 8], n = g.plots.length * per[0] * per[1], mean = S.harvest.reduce((a, r) => a + r.yield, 0) / S.harvest.length;
    if (maize) { scene.remove(maize); maize.geometry.dispose(); }
    maize = new THREE.InstancedMesh(maizeGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.8 }), n); maize.castShadow = tier.shadows; maize.receiveShadow = true; scene.add(maize);
    const spots = [], col = new THREE.Color(), rr = rng(seed + 3);
    g.plots.forEach((p, k) => { const h1 = S.harvest[k], f = h1.yield / mean;
      for (let a = 0; a < per[0]; a++) for (let b = 0; b < per[1]; b++) { const x = p.x0 + (a + 0.5) * (p.x1 - p.x0) / per[0] + (rr() - 0.5) * 0.08, z = p.z0 + 0.35 + (b + 0.5) * (p.z1 - p.z0 - 0.7) / per[1];
        spots.push({ x, z, ht: h1.plant_height / 100 * (0.9 + 0.2 * rr()), f, rot: rr() * 6.3 }); } });
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
    const setAll = k => spots.forEach((s2, i) => { const gk = Math.min(1, k * 1.15), w = 0.35 + 0.65 * gk;
      M4.compose(V.set(s2.x, h(s2.x, s2.z), s2.z), Q.setFromAxisAngle(UP, s2.rot), SC.set(w, Math.max(0.03, s2.ht * gk), w)); maize.setMatrixAt(i, M4);
      col.setHSL(0.27 - 0.08 * Math.max(0, 1 - s2.f) - (k > 0.85 ? (k - 0.85) * 0.6 : 0), 0.5, 0.36 + 0.05 * Math.min(1.3, s2.f)); maize.setColorAt(i, col); });
    setAll(0);
    S.growing = true; render();
    anim(9000, k => { setAll(k); maize.instanceMatrix.needsUpdate = true; if (maize.instanceColor) maize.instanceColor.needsUpdate = true; hint.textContent = "Season: day " + Math.round(k * (S.site.climate.days || 120)) + " of " + (S.site.climate.days || 120); },
      () => { S.growing = false; say("good", "Harvested " + S.harvest.length + " plots", "Download the data and analyse it in GenTriSE."); render(); });
  }

  // ------------------------------------------------------------------ design cards
  function openDesign() {
    let m = "<div class='ts-modal'><h3>Choose the experimental design</h3><p>Seven entries (V1 to V6 and the check), one 3% slope towards the stream, 2 kg of seed per entry.</p><div class='ts-cards'>";
    DESIGNS.forEach(d => { m += "<button class='ts-dcard" + (S.design === d.id ? " sel" : "") + "' data-d='" + d.id + "'>" + designThumb(d.id) + "<b>" + d.name + "</b><span>" + d.note + "</span></button>"; });
    m += "</div><h4>Replicates</h4><div class='ts-reps'>";
    [2, 3, 4, 5].forEach(r => { m += "<button class='ts-rep" + (S.reps === r ? " sel" : "") + "' data-r='" + r + "'><b>" + r + "</b><span>power " + POWER[r] + "%</span><span>" + 7 * r + " plots</span></button>"; });
    m += "</div><p class='ts-small'>Power = chance of detecting a true 0.6 t/ha difference at 5%, with an error SD of 0.28 t/ha.</p><div class='ts-modal-foot'><button class='ts-btn' id='ts-design-ok'>Confirm design</button></div></div>";
    overlay.innerHTML = m; overlay.className = "ts-overlay show";
    const pick = { d: S.design, r: S.reps };
    overlay.querySelectorAll(".ts-dcard").forEach(b => { b.onclick = () => {
      const id = b.getAttribute("data-d");
      const stop = { split: ["A split-plot needs a second factor", "This trial has one factor, variety. A split-plot is for a second factor, such as irrigation or nitrogen, that must go on large main plots."],
        alpha: ["Too few entries for a lattice", "With 7 entries a complete block is only 7 plots: small and uniform. Incomplete blocks add work and nothing else. Lattices pay off with about 30 or more entries."],
        aug: ["You have seed to replicate", "Augmented designs are for new lines with seed for one plot only. You have 2 kg of each entry, enough to replicate every entry."] }[id];
      if (stop) { S.mistakes++; S.log.push(stop[0]); say("bad", stop[0], stop[1]); return; }
      pick.d = id; overlay.querySelectorAll(".ts-dcard").forEach(x => x.classList.toggle("sel", x === b));
      if (id === "crd") say("warn", "CRD on a sloping field?", "The field has a 3% slope. In a CRD the slope stays in the error. You may go on, but compare the expected LSD at the end.");
      else say("good", "RCBD", "One block per height on the slope keeps plots within a block alike."); }; });
    overlay.querySelectorAll(".ts-rep").forEach(b => { b.onclick = () => {
      const r = +b.getAttribute("data-r");
      if (r === 2) { S.mistakes++; S.log.push("Two replicates only"); say("bad", "Two replicates are too few", "With 2 replicates the power is only 44%: more than half of real 0.6 t/ha differences would be missed, and the error has very few degrees of freedom."); return; }
      pick.r = r; overlay.querySelectorAll(".ts-rep").forEach(x => x.classList.toggle("sel", x === b));
      if (r === 3) say("warn", "Three replicates: power 67%", "One in three real differences of 0.6 t/ha would be missed. Four replicates give 82%.");
      else say("good", r + " replicates: power " + POWER[r] + "%", r === 4 ? "Enough to detect 0.6 t/ha four times out of five." : "More power, but more land, seed and work."); }; });
    overlay.querySelector("#ts-design-ok").onclick = () => {
      if (!pick.d || !pick.r) { say("bad", "Choose both", "Pick a design card and a number of replicates."); return; }
      commit(); S.design = pick.d; S.reps = pick.r; overlay.className = "ts-overlay";
      say("good", "Design set: " + (S.design === "rcbd" ? "RCBD" : "CRD") + ", " + S.reps + " replicates", "Next, prepare the land."); next(); render(); };
  }
  function designThumb(id) {
    let s = "<svg viewBox='0 0 72 40' class='ts-thumb'>";
    for (let i = 0; i < 12; i++) { const x = 4 + (i % 4) * 16, y = 4 + Math.floor(i / 4) * 11; let col = ECOL[ENTRIES[(i * 5 + (id === "aug" ? 0 : i)) % 7]];
      if (id === "split") col = i % 4 < 2 ? "#81B29A" : "#5B8DB8"; s += "<rect x='" + x + "' y='" + y + "' width='14' height='9' fill='" + col + "' stroke='#fff'/>"; }
    if (id === "rcbd") s += "<line x1='2' y1='14' x2='70' y2='14' stroke='#1F2A24' stroke-width='1.4'/><line x1='2' y1='25' x2='70' y2='25' stroke='#1F2A24' stroke-width='1.4'/>";
    if (id === "alpha") s += "<line x1='36' y1='2' x2='36' y2='38' stroke='#1F2A24' stroke-width='1.4'/><line x1='2' y1='20' x2='70' y2='20' stroke='#1F2A24' stroke-width='1.4'/>";
    if (id === "split") s += "<rect x='3' y='3' width='32' height='34' fill='none' stroke='#1F2A24' stroke-width='1.4'/>";
    if (id === "aug") s += "<rect x='4' y='4' width='14' height='9' fill='#E9ECEF' stroke='#C0392B' stroke-width='1.4'/><rect x='52' y='26' width='14' height='9' fill='#E9ECEF' stroke='#C0392B' stroke-width='1.4'/>";
    return s + "</svg>";
  }

  // ------------------------------------------------------------------ actions
  function pickTool(id) {
    const sid = st().id;
    if (S.held === "ticket") return wrong("Place the stake first", "You hold the ticket for " + S.ticket + ". Push its stake into the next plot before picking up anything else.");
    const allowed = { layout: ["tape", "pegs", "reel"], random: ["hat", "stakes"] }[sid] || [];
    const later = { tape: "layout", pegs: "layout", reel: "layout", hat: "random", stakes: "random" }[id];
    if (!allowed.includes(id)) { const order = STAGES.map(x => x.id);
      if (order.indexOf(later) > S.stage) return wrong("Not yet", toolName(id) + " is used later, in “" + STAGES[order.indexOf(later)].title.toLowerCase() + "”. Finish “" + st().title.toLowerCase() + "” first.");
      return wrong("That step is done", toolName(id) + " was needed in an earlier stage."); }
    if (id === "hat") return drawTicket();
    if (id === "stakes") return wrong("Draw a ticket first", "Do not choose which entry goes where. Draw a ticket from the hat; its stake then goes in the next plot.");
    if (id === "reel" && S.design === "crd") return wrong("A CRD has no blocks", "You chose a completely randomised design, so there is nothing to mark with string: all plots are randomised together.");
    if (id === "reel" && !S.pegged) return wrong("Peg the plots first", "Mark the plot corners before marking the blocks.");
    if (id === "pegs" && !S.square) return wrong("Base line and square corner first", "Plot pegs are measured from a straight base line with a square corner; without them every plot would be skewed.");
    if (id === "pegs") { commit(); S.pegged = 1; S.held = null; S.pegAnim = 0; shot("pegs", 1200);
      const total = 28 * 4; anim(2600, k => { S.pegAnim = Math.floor(k * total * (S.reps / 4)); build(); }, () => { delete S.pegAnim;
        say("good", "Plot corners pegged", 7 * S.reps + " plots of 3.75 × 5 m with 1 m alleys. " + (S.design === "rcbd" ? "Now mark the blocks with string, across the slope." : "A CRD needs no block strings: go on to randomise."));
        if (S.design === "crd") next(); render(); });
      render(); return; }
    S.held = id; S.pegA = null; render();
  }
  function drawTicket() {
    if (S.held === "ticket") return wrong("Place the stake first", "You already hold the ticket for " + S.ticket + ".");
    commit(); const n = Object.keys(S.labels).length;
    S.ticket = S.design === "crd" ? world.crd[n] : world.hats[Math.floor(n / 7)][n % 7]; S.held = "ticket"; S.next = n;
    say("good", "Ticket: " + S.ticket, "Push its stake into the next plot of " + (S.design === "rcbd" ? "block 1" : "row 1") + ", left to right (highlighted)."); render();
  }
  function act(hit) {
    if (!hit || S.ploughing || S.growing || S.pegAnim !== undefined) return;
    const [kind, id] = hit.split(":"), sid = st().id;
    if (kind === "tool") { if (S.held && S.held === id) { S.held = null; S.pegA = null; render(); return; } if (S.held && S.held !== "ticket") { S.held = null; S.pegA = null; } return pickTool(id); }
    if (kind === "tractor") { if (sid !== "plough") return wrong("Not now", sid === "question" || sid === "design" ? "The land is prepared after the design is chosen." : "The land is already ploughed."); if (S.ploughed) return; S.held = "tractor"; render(); return; }
    if (kind === "store") return storeItem(id);
    if (kind === "bags") return carryBags();
    if (kind === "plough") return plough(id);
    if (kind === "corner") return corner(id);
    if (kind === "sq") return squareCorner(id);
    if (kind === "peg") return peg(id);
    if (kind === "plot") return plot(+id);
    if (kind === "field") return onField();
  }
  function storeItem(id) {
    if (st().id !== "store") return;
    const it = STORE.find(x => x.id === id); if (!it || S.kit.includes(id)) return;
    if (!it.need) return wrong("Not needed for this job", it.why);
    commit(); S.kit.push(id); say("good", toolName(id) + " in the wheelbarrow", S.kit.length < 5 ? (5 - S.kit.length) + " more to find." : "That is everything for laying out and labelling. Take the wheelbarrow to the field."); render();
  }
  function dryDay() { commit(); const k = Math.min(1.2, Math.max(0.6, ((S.site && S.site.climate.rad) || 18.5) / 18.5)); S.moist = Math.round((S.moist - (S.moist - 9) * 0.27 * k) * 10) / 10; S.mlog.push(S.moist); render(); }
  function bagSeed() {
    if (S.moist > 13) return wrong("Still too wet to store", "At " + S.moist.toFixed(1) + "% moisture the seed respires, heats and moulds in the bag, and storage insects multiply. Dry it to 13% or below first.");
    commit(); S.bagged = true; say("good", "Seed bagged at " + S.moist.toFixed(1) + "% moisture", "Each plot's seed goes in its own bag with the plot label inside and outside."); next(); render();
  }
  function coldForm(foot) {
    const Q = [{ k: "temp", label: "Cold room temperature", opts: ["Choose...", "Leave at room temperature, about 27 °C", "5 °C", "-18 °C (freezer)"], ok: 2,
        why: { 1: "At 27 °C seed ages quickly and weevils breed; germination falls within months.", 3: "Freezing is for genebank seed dried to 3 to 7% moisture and sealed in foil. Seed at about 12% moisture is damaged by ice at -18 °C." } },
      { k: "rh", label: "Relative humidity", opts: ["Choose...", "Leave it as it is, about 78%", "About 40%, with the dehumidifier on"], ok: 2,
        why: { 1: "In cool, humid air the seed takes up water again and the cold no longer protects it. Run the dehumidifier to about 40%." } }];
    S.coldAns = S.coldAns || {};
    const f = document.createElement("div"); f.className = "ts-form";
    Q.forEach(q => { const lab = document.createElement("label"); lab.textContent = q.label; const sel = document.createElement("select"); sel.id = "ts-c-" + q.k;
      q.opts.forEach((o, i) => { const op = document.createElement("option"); op.value = i; op.textContent = o; sel.appendChild(op); });
      sel.value = S.coldAns[q.k] ? q.ok : 0; if (S.coldAns[q.k]) sel.disabled = true;
      sel.addEventListener("change", () => { const v = +sel.value; if (!v) return; if (v !== q.ok) { sel.value = 0; return wrong("Rethink this setting", q.why[v]); }
        commit(); S.coldAns[q.k] = true; if (S.coldAns.temp && S.coldAns.rh) { S.coldSet = true; say("good", "Cold room set to 5 °C and 40% humidity", "A rule of thumb: temperature in °F plus humidity in % should stay below 100. Here it is 41 + 40 = 81."); } render(); });
      lab.appendChild(sel); f.appendChild(lab); });
    foot.appendChild(f);
  }
  function carryBags() {
    if (st().id !== "cold" || S.stored) return;
    if (!S.coldSet) return wrong("Set the room first", "Bring the seed in once the room is at the right temperature and humidity, so it does not sit in warm, damp air.");
    commit(); S.stored = true; say("good", "28 seed bags shelved", "Bags are shelved in plot order, so any plot's seed can be found from the field map."); render();
  }
  function onField() {
    const sid = st().id;
    if (sid === "plough") return S.held === "tractor" ? wrong("Choose a direction", "Click one of the two arrows on the field: across the slope or up and down it.") : wrong("Use the tractor", "Click the tractor to start preparing the land.");
    if (sid === "layout" && S.held === "tape" && !S.baseline) return wrong("Hook the tape on the corner pegs", "Click the two front corner pegs (glowing) to lay the base line.");
    if (sid === "layout" && S.held === "tape" && !S.square) return wrong("Use the marked spots", "Put the side peg on one of the three marked spots 4 m up the side.");
    if (sid === "layout" && S.held === "reel") return wrong("Use the blue pegs", "Stretch the string between the blue pegs at the field edges, along an alley.");
    if (sid === "random" && S.held === "ticket") return wrong("Use the plots", "Push the stake into the highlighted plot.");
  }
  function plough(dir) {
    if (dir === "down") { S.held = null; return wrong("Ploughing up and down the slope", "Furrows running downhill carry water and topsoil down the field, so soil depth and moisture become uneven from top to bottom. Plough across the slope, along the contour."); }
    commit(); S.held = null; S.ploughing = true; render();
    const passes = 8, zA = -FIELD.d / 2 + 1, zB2 = FIELD.d / 2 - 1, xA = -FIELD.w / 2 - 2, xB = FIELD.w / 2 + 2; let lastDraw = 0;
    // drive from the parked spot to the top corner, then up and back across the field
    anim(7000, k => {
      const t = k * passes, p = Math.min(passes - 1, Math.floor(t)), f = t - p, dirn = p % 2 ? -1 : 1, z = zA + (zB2 - zA) * (p + (f > 0.92 ? (f - 0.92) / 0.08 : 0)) / (passes - 1);
      const x = dirn > 0 ? xA + (xB - xA) * Math.min(1, f / 0.92) : xB - (xB - xA) * Math.min(1, f / 0.92);
      placeTractor(x, Math.min(z, zB2), f > 0.92 ? -Math.PI / 2 : dirn > 0 ? 0 : Math.PI);
      tractor.userData.wheels.forEach(w => { w.g.rotation.z = -performance.now() / 300 / w.r; });
      S.ploughed = 0.5; const now = performance.now(); if (now - lastDraw > 140) { W.soil.draw(Math.min(1, (z + FIELD.d / 2 + 1.5) / FIELD.d)); lastDraw = now; }
    }, () => { S.ploughing = false; S.ploughed = 1; W.soil.draw(1); placeTractor(tractorHome.x, tractorHome.z, Math.PI / 2);
      say("good", "Land ploughed and harrowed across the slope", "Furrows follow the contour and hold water evenly. Next, fetch the tools from the store."); next(); render(); });
  }
  function corner(id) {
    if (S.held !== "tape") return wrong("Pick up the tape measure", "The base line is measured with the tape between the two front corner pegs.");
    if (!S.pegA) { S.pegA = id; say("good", "Tape hooked on the " + (id === "FL" ? "left" : "right") + " corner peg", "Now click the other front corner peg."); render(); return; }
    if (S.pegA === id) return;
    commit(); S.baseline = true; S.pegA = null; shot("square"); say("good", "Base line laid: 30.25 m", "7 plots of 3.75 m plus 6 gaps of 0.5 m. Now square the left corner with the 3-4-5 method."); render();
  }
  function squareCorner(id) {
    if (S.held !== "tape") return wrong("Pick up the tape measure", "Use the tape to check the diagonal.");
    if (id !== "b") return wrong("The corner is not square", "With 3 m along the base and 4 m up the side, the diagonal must read exactly 5 m (3² + 4² = 5²). This spot reads " + (id === "a" ? "4.62 m: the angle is less than 90°." : "5.41 m: the angle is more than 90°."));
    commit(); S.square = true; S.held = null; shot("pegs"); say("good", "Corner squared: diagonal 5.00 m", "The side line is at 90° to the base line. Now peg every plot corner."); render();
  }
  function peg(id) {
    if (S.held !== "reel") return wrong("Pick up the string reel", "Blocks are marked with string stretched between two pegs.");
    if (!S.pegA) { S.pegA = id; render(); return; }
    const a = S.pegA, b = id; S.pegA = null; if (a === b) { render(); return; }
    const pair = [a[0], b[0]].sort().join(""), na = +a.slice(1), nb2 = +b.slice(1);
    if (pair === "BT" && na === nb2) return wrong("This string runs down the slope", "A block between these pegs would run from the dry top of the field to the wet bottom, so its plots would differ. Blocks must group similar plots: run the string across the slope, from a left peg to the matching right peg.");
    if (pair !== "LR" || na !== nb2) return wrong("The string must run straight", "Stretch the string between a peg and the matching peg on the other side, along an alley.");
    const z = grid(S.reps).alleys[na - 1]; if (S.strings.includes(z)) { render(); return; }
    commit(); S.strings.push(z);
    if (S.strings.length === S.reps - 1) { say("good", S.reps + " blocks marked across the slope", "Each block is one row of 7 plots at the same height on the slope."); S.held = null; next(); }
    else say("good", "String stretched", (S.reps - 1 - S.strings.length) + " more to go.");
    render();
  }
  function plot(i) {
    const sid = st().id;
    if (sid === "layout") return wrong(S.held === "reel" ? "Use the pegs at the edges" : "Not yet", S.held === "reel" ? "Stretch the string between the blue pegs at the field edges, along the alleys." : "Plots are labelled after randomisation.");
    if (sid !== "random") return;
    if (S.held !== "ticket") return wrong("Draw a ticket first", "Click the hat to draw the next ticket; chance decides which entry goes here.");
    const n = Object.keys(S.labels).length;
    if (S.labels[i]) return wrong("This plot already has a stake", "Each plot gets one entry. Use the highlighted plot.");
    if (Math.floor(i / 7) !== Math.floor(n / 7)) return wrong(S.design === "rcbd" ? "Wrong block" : "Work row by row", S.design === "rcbd" ? "Tickets from this hat belong to block 1. Each block must hold every entry once, so finish block 1 first." : "Fill the plots in order, row by row, so the draw alone decides the layout.");
    if (i !== n) return wrong("Work from left to right", "Put each stake in the next plot in order. If you choose the plot, you, not chance, decide which entry gets which soil.");
    commit(); S.labels[i] = S.ticket; S.justPlaced = i; S.ticket = null; S.held = null; S.next = -1;
    if (n + 1 === 7) say("good", (S.design === "rcbd" ? "Block 1" : "Row 1") + " is labelled", S.design === "rcbd" ? "Every entry appears once, in random order. The other blocks get their own draw." : "Continue with the remaining plots.");
    render();
  }
  function autoRandom() {
    commit(); let n = Object.keys(S.labels).length; const total = 7 * S.reps; shot("wide", 1200);
    const tick = () => { if (n >= total) { say("good", "All " + total + " plots labelled", S.design === "rcbd" ? "Each block has its own random order." : "All plots were randomised together."); next(); render(); return; }
      S.labels[n] = S.design === "crd" ? world.crd[n] : world.hats[Math.floor(n / 7)][n % 7]; S.justPlaced = n; n++; render(); setTimeout(tick, 110); };
    tick();
  }

  // ------------------------------------------------------------------ held tool follows the pointer
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let pointerWorld = null, tapeLine = null;
  function setGhost() { ghost.clear(); if (!S.held || S.held === "tractor") return;
    const m = S.held === "ticket" ? stakeProto[S.ticket].clone() : toolProto[S.held].clone(); m.scale.setScalar(S.held === "ticket" ? 1.5 : 3.2);
    m.traverse(o => { o.castShadow = true; }); ghost.add(m); if (pointerWorld) moveGhost(); }
  function moveGhost() { if (!ghost.children.length || !pointerWorld) return; ghost.position.copy(pointerWorld).add(new THREE.Vector3(0.4, S.held === "ticket" ? 0.3 : 0.6, 0.4));
    if (tapeLine) { scene.remove(tapeLine); tapeLine.geometry.dispose(); tapeLine = null; }
    if ((S.held === "tape" || S.held === "reel") && S.pegA) { const g = grid(S.reps); let a;
      if (S.held === "tape") a = at(S.pegA === "FL" ? X0 : X1, g.zB, 0.3); else { const s = S.pegA[0], k = +S.pegA.slice(1);
        a = s === "L" ? at(X0 - 1.2, g.alleys[k - 1], 0.35) : s === "R" ? at(X1 + 1.2, g.alleys[k - 1], 0.35) : at(X0 + k * (PW + GX) - GX / 2, s === "T" ? g.zTop - 1.2 : g.zB + 1.2, 0.35); }
      const b = pointerWorld.clone(); b.y += 0.3; tapeLine = new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 2, S.held === "tape" ? 0.035 : 0.025, 6), S.held === "tape" ? tapeMat : stringMat); scene.add(tapeLine); } }
  function setNdc(e) { const rb = renderer.domElement.getBoundingClientRect(); ndc.set((e.clientX - rb.left) / rb.width * 2 - 1, -(e.clientY - rb.top) / rb.height * 2 + 1); ray.setFromCamera(ndc, camera); }
  function pick(e) { setNdc(e); const hits = ray.intersectObjects([dyn, tractor, W.field], true);
    for (const x of hits) { let o = x.object; while (o) { if (o.userData.hit) return o.userData.hit; o = o.parent; } } return null; }
  let down = null;
  const cv = renderer.domElement;
  cv.addEventListener("pointermove", e => { if (fake) { const rb = sceneEl.getBoundingClientRect(); fake.style.left = (e.clientX - rb.left) + "px"; fake.style.top = (e.clientY - rb.top) + "px"; }
    setNdc(e); const hh = ray.intersectObject(W.field, false)[0] || ray.intersectObject(W.ground, false)[0];
    if (hh) { pointerWorld = hh.point.clone(); moveGhost(); }
    const hit = pick(e); cv.style.cursor = hit && hit !== "field" ? "pointer" : S.held ? "crosshair" : "grab"; });
  sceneEl.addEventListener("pointermove", e => { if (fake && e.target !== cv) { const rb = sceneEl.getBoundingClientRect(); fake.style.left = (e.clientX - rb.left) + "px"; fake.style.top = (e.clientY - rb.top) + "px"; } });
  cv.addEventListener("pointerdown", e => { down = { x: e.clientX, y: e.clientY }; });
  cv.addEventListener("pointerup", e => { if (!down) return; const moved = Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y) > 7; down = null; if (moved) return; act(pick(e)); });

  // ------------------------------------------------------------------ loop
  function resize() { const w = sceneEl.clientWidth, hh = sceneEl.clientHeight; renderer.setSize(w, hh, false); camera.aspect = w / hh; camera.fov = w / hh < 0.9 ? 52 : 38; camera.updateProjectionMatrix(); }
  new ResizeObserver(resize).observe(sceneEl); resize();
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const now = performance.now(), t = clock.getElapsedTime();
    if (camTween) { const k = Math.min(1, (now - camTween.t0) / camTween.dur), e = ease(k); camera.position.lerpVectors(camTween.p0, camTween.p1, e); controls.target.lerpVectors(camTween.t0v, camTween.t1, e); if (k >= 1) camTween = null; }
    anims = anims.filter(a => { const k = Math.min(1, (now - a.t0) / a.dur); a.fn(k); if (k >= 1) { if (a.done) a.done(); return false; } return true; });
    dyn.traverse(o => { if (o.userData.pulse) { const s = 1 + 0.18 * Math.sin(t * 5); o.scale.set(s, s, s); } });
    workers.forEach((w, i) => { const L = w.userData.limbs; L.a1.rotation.x = 0.15 * Math.sin(t * 1.3 + i); L.a2.rotation.x = -0.15 * Math.sin(t * 1.3 + i); w.rotation.y += Math.sin(t * 0.4 + i) * 0.0015; });
    W.water.material.color.setHSL(0.56, 0.42, 0.5 + 0.03 * Math.sin(t * 1.7));
    controls.enabled = !camTween; controls.update();
    renderer.render(scene, camera); placeLabels();
  });

  // ------------------------------------------------------------------ start screen
  function start() {
    overlay.innerHTML = "<div class='ts-modal ts-start'><div class='ts-kicker'>Simulation 1</div><h2>Maize variety trial</h2>" +
      "<p>You are the breeder in charge of a maize variety trial. Choose where it runs: the simulation loads that site's soil and last season's weather, so the harvest behaves like a real trial there. Then state the question, choose the design, lay out the plots with real tools, and fast-forward to harvest.</p>" +
      "<h4>Where is the trial?</h4><div class='t3-loc'><select id='t3-station'>" + STATIONS.map(x => "<option value='" + x.id + "'>" + esc(x.name) + "</option>").join("") + "<option value='custom'>Another place (enter coordinates)</option></select>" +
      "<div class='t3-custom' hidden><input id='t3-lat' inputmode='decimal' placeholder='Latitude, e.g. 9.40'><input id='t3-lon' inputmode='decimal' placeholder='Longitude, e.g. -1.00'><button type='button' class='ts-btn ghost' id='t3-gps'>Use my location</button></div><small id='t3-zone'></small></div>" +
      "<h4>Choose your level</h4><div class='ts-levels'><button class='ts-level sel' data-l='guided'><b>Guided</b><span>Targets glow and every step is spelled out.</span></button>" +
      "<button class='ts-level' data-l='own'><b>On my own</b><span>No highlights. Mistakes are still caught and explained.</span></button></div>" +
      "<div class='ts-modal-foot'><span id='t3-status'></span><button class='ts-btn' id='ts-start'>Load the site and start</button></div></div>";
    overlay.className = "ts-overlay show";
    const sel = overlay.querySelector("#t3-station"), cust = overlay.querySelector(".t3-custom"), zone = overlay.querySelector("#t3-zone"), status = overlay.querySelector("#t3-status");
    const showZone = () => { const st0 = STATIONS.find(x => x.id === sel.value); cust.hidden = !!st0; zone.textContent = st0 ? st0.zone + ". Main season " + dayMonth(st0.start) + " to " + dayMonth(st0.end) + "." : "Enter decimal degrees (north and east are positive)."; };
    sel.onchange = showZone; showZone();
    overlay.querySelector("#t3-gps").onclick = () => { if (!navigator.geolocation) { status.textContent = "This device cannot share its location."; return; }
      status.textContent = "Finding your location..."; navigator.geolocation.getCurrentPosition(pos => { overlay.querySelector("#t3-lat").value = pos.coords.latitude.toFixed(3); overlay.querySelector("#t3-lon").value = pos.coords.longitude.toFixed(3); status.textContent = ""; },
        () => { status.textContent = "Location was not shared; type the coordinates instead."; }, { timeout: 10000 }); };
    overlay.querySelectorAll(".ts-level").forEach(b => { b.onclick = () => { S.level = b.getAttribute("data-l"); overlay.querySelectorAll(".ts-level").forEach(x => x.classList.toggle("sel", x === b)); }; });
    overlay.querySelector("#ts-start").onclick = async () => {
      let site = STATIONS.find(x => x.id === sel.value);
      if (!site) { const lat = parseFloat(overlay.querySelector("#t3-lat").value), lon = parseFloat(overlay.querySelector("#t3-lon").value);
        if (!(Math.abs(lat) <= 60) || !(Math.abs(lon) <= 180)) { status.textContent = "Enter a latitude between -60 and 60 and a longitude between -180 and 180."; return; }
        const sea = seasonFor(lat, lon); site = { id: "custom", name: "Site at " + lat.toFixed(2) + ", " + lon.toFixed(2), lat, lon, start: sea.start, end: sea.end, zone: sea.zone }; }
      const b = overlay.querySelector("#ts-start"); b.disabled = true; status.textContent = "Loading soil (SoilGrids) and last season's weather (NASA POWER)...";
      S.site = await loadSite(site, opts.siteFetch ? { fetch: opts.siteFetch } : {});
      overlay.className = "ts-overlay"; stageStart = clone(S); render();
      const approx = S.site.approxClimate || S.site.approxSoil;
      say(approx ? "warn" : "good", "Site loaded: " + envName(), approx ? "Live data could not be reached, so approximate zone values are used. The notebook says which." : "Measured soil and last season's weather are in your field card.");
    };
  }
  render(); start();

  // test and demo hooks: screen position of a clickable thing
  function screenOf(hit) {
    if (hit.startsWith("tool:")) { const b = tray.querySelector("[data-tool='" + hit.slice(5) + "']").getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }
    let obj = null; [dyn, tractor].forEach(g => g.traverse(o => { if (!obj && o.userData.hit === hit && (o.isMesh || o.isGroup)) obj = o; }));
    if (!obj) return null; const box = new THREE.Box3().setFromObject(obj), c = box.getCenter(new THREE.Vector3()); if (hit.startsWith("plot:")) c.y = box.max.y;
    c.project(camera); const rb = cv.getBoundingClientRect(); return { x: rb.left + (c.x + 1) / 2 * rb.width, y: rb.top + (1 - c.y) / 2 * rb.height };
  }
  return { state: () => S, screenOf, busy: () => !!camTween || anims.length > 0, tier,
    load: o => { S = Object.assign(freshState(), clone(o)); stageStart = clone(S); history = []; W.soil.draw(S.ploughed ? 1 : 0); overlay.className = "ts-overlay"; render(); } };
}

window.BreedTrial3D = { mount };
