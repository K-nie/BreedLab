/* Laying out Field C: choose the design, collect the layout kit, run the base line, square the corner
 * with 3-4-5, peg the plot corners, string the blocks across the slope, randomise and label the plots.
 * Copyright (c) 2026 Benjamin Narh-Madey. All rights reserved. */
import * as THREE from "three";
import { canvasTex } from "./assets.js";
import { terrainH, FIELD } from "./ground.js";

export const DESIGN_TASK = { id: "design", t: "Plan the trial: state the objective and choose the design and number of replicates." };
export const LAYOUT_TASKS = [
  { id: "kit", t: "Collect the layout kit from the tool store: pegs and mallet, string reel, ticket tin and plot stakes." },
  { id: "base", t: "Run the tape along the front edge to lay the base line." },
  { id: "square", t: "Square the left corner with the 3-4-5 method." },
  { id: "pegs", t: "Peg every plot corner." },
  { id: "strings", t: "Mark the blocks with string along the alleys." },
  { id: "label", t: "Draw a ticket for each plot and push in its labelled stake." },
];

// 7 entries, plots 3.75 m wide (5 rows at 75 cm) x 5 m long, 0.5 m paths between plots, 1 m alleys between blocks
export const ENTRIES = ["V1", "V2", "V3", "V4", "V5", "V6", "Check"];
const PW = 3.75, PL = 5, GX = 0.5, AL = 1, NC = 7;
const X0 = 19.4, ZF = 14;                       // front-left corner; the front edge is downhill, towards the stream (+z)
const WIDTH = NC * PW + (NC - 1) * GX;          // 29.25 m

export function buildLayout(ctx) {
  const { scene, mistake, complete, logBook, toast, audio } = ctx;
  const S = { design: null, reps: null, kit: {}, base: 0, square: false, pegs: 0, pegT: -1, strings: [], stringA: null, labels: {}, ticket: null, hats: [], auto: false, autoT: 0 };
  const Y = (x, z) => terrainH(x, z);
  const grid = () => { const reps = S.reps || 4, plots = [];
    for (let r = 0; r < reps; r++) for (let c = 0; c < NC; c++) { const x0 = X0 + c * (PW + GX), z1 = ZF - r * (PL + AL);
      plots.push({ i: r * NC + c, r, c, x0, x1: x0 + PW, z0: z1 - PL, z1, no: (r + 1) * 100 + c + 1 }); }
    return { reps, plots, zBack: ZF - reps * PL - (reps - 1) * AL, alleys: Array.from({ length: reps - 1 }, (_, k) => ZF - (k + 1) * PL - k * AL - AL / 2) }; };
  // one shuffled hat per block (seeded so the same student gets the same draw on reload)
  let seed = 20260601; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---------------------------------------------------------------- materials and small props
  const wood = new THREE.MeshStandardMaterial({ color: 0xb08a5a, roughness: 0.85 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.6 }), white = new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.6 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x2f6fb0, roughness: 0.5 });
  const twine = new THREE.MeshStandardMaterial({ color: 0xf3e9c8, roughness: 0.9 }), tapeM = new THREE.MeshStandardMaterial({ color: 0xf2c21b, roughness: 0.5 });
  const glow = new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.55, depthWrite: false });
  const G = new THREE.Group(); G.name = "layout"; scene.add(G);
  const mesh = (geo, mat, x, y, z, p = G) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; p.add(m); return m; };
  function peg(x, z, top = red, h = 0.45) { const g = new THREE.Group(); g.position.set(x, Y(x, z), z); G.add(g);
    mesh(new THREE.BoxGeometry(0.04, h, 0.04), wood, 0, h / 2 - 0.12, 0, g); mesh(new THREE.BoxGeometry(0.042, 0.06, 0.042), top, 0, h - 0.15, 0, g); return g; }
  function pole(x, z) { const g = new THREE.Group(); g.position.set(x, Y(x, z), z); G.add(g);   // red and white ranging pole at the corners
    for (let k = 0; k < 4; k++) mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 8), k % 2 ? white : red, 0, k * 0.5 + 0.1, 0, g); return g; }
  function line(a, b, mat, r = 0.006) { const c = new THREE.LineCurve3(a, b); const m = new THREE.Mesh(new THREE.TubeGeometry(c, 1, r, 5), mat); m.castShadow = true; G.add(m); return m; }
  const marker = (x, z, rad = 0.45) => { const m = new THREE.Mesh(new THREE.RingGeometry(rad * 0.7, rad, 32), glow); m.rotation.x = -Math.PI / 2; m.position.set(x, Y(x, z) + 0.06, z); m.userData.noAO = true; m.renderOrder = 2; G.add(m); return m; };

  // corner poles of the trial area are already set (from the field card)
  const FL = new THREE.Vector3(X0, 0, ZF), FR = new THREE.Vector3(X0 + WIDTH, 0, ZF);
  pole(FL.x, FL.z); pole(FR.x, FR.z);
  // three trial spots 4 m up the left side for the 3-4-5 check: only "b" gives a 5.00 m diagonal
  const SQ = [{ id: "a", dx: 0.69, read: "4.62 m" }, { id: "b", dx: 0, read: "5.00 m" }, { id: "c", dx: -0.64, read: "5.41 m" }].map(o => ({ ...o, x: X0 + o.dx, z: ZF - 4 }));
  const sqMarks = SQ.map(o => { const f = new THREE.Group(); f.position.set(o.x, Y(o.x, o.z), o.z); G.add(f); mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 6), wood, 0, 0.25, 0, f);
    mesh(new THREE.BoxGeometry(0.12, 0.08, 0.004), new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.6, side: THREE.DoubleSide }), 0.06, 0.46, 0, f); f.visible = false; return f; });
  // ticket tin on a crate at the front-left
  const tinAt = new THREE.Vector3(X0 - 1.6, 0, ZF + 1.2);
  const crate = mesh(new THREE.BoxGeometry(0.5, 0.42, 0.4), wood, tinAt.x, Y(tinAt.x, tinAt.z) + 0.21, tinAt.z);
  const tin = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.16, 20), new THREE.MeshStandardMaterial({ color: 0x9aa3a8, metalness: 0.8, roughness: 0.35 }), tinAt.x, Y(tinAt.x, tinAt.z) + 0.5, tinAt.z);
  crate.visible = tin.visible = false;

  // ---------------------------------------------------------------- the layout kit in the store (on the back shelf and against the wall)
  const F = 0.25, kitGroup = new THREE.Group(); scene.add(kitGroup);
  const kit = {
    pegs: { label: "bundle of pegs and the mallet", pos: [-0.75, F + 0.58, -5.5], where: "Pegs and mallet: lower-middle shelf of the far unit on the right wall of the tool store." },
    reel: { label: "string reel", pos: [-1.55, F + 0.58, -5.5], where: "String reel (blue): same shelf as the pegs, at its far end." },
    tin: { label: "ticket tin", pos: [-1.15, F + 1.4, -5.5], where: "Ticket tin: top shelf of the far unit on the right wall." },
    stakes: { label: "bundle of plot stakes", pos: [0.95, F + 0.05, -5.65], where: "Plot stakes: leaning against the right wall, between the bag shelf and the tool rack." },
  };
  { const k = kit.pegs, g = new THREE.Group(); g.position.set(...k.pos); kitGroup.add(g);
    for (let i = 0; i < 9; i++) { const m = mesh(new THREE.BoxGeometry(0.035, 0.42, 0.035), wood, (i % 3) * 0.04 - 0.04, 0.05, Math.floor(i / 3) * 0.04 - 0.04, g); m.rotation.z = Math.PI / 2; }
    const head = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.14, 14), new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.7 }), 0.25, 0.05, 0.05, g); head.rotation.z = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 8), wood, 0.25, 0.05, -0.08, g).rotation.x = Math.PI / 2; k.g = g; }
  { const k = kit.reel, g = new THREE.Group(); g.position.set(...k.pos); kitGroup.add(g);
    const sp = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 20), twine, 0, 0.06, 0, g); sp.rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) { const d = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 20), blue, 0, 0.06, s * 0.055, g); d.rotation.x = Math.PI / 2; } k.g = g; }
  { const k = kit.tin, g = new THREE.Group(); g.position.set(...k.pos); kitGroup.add(g);
    mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.16, 20), new THREE.MeshStandardMaterial({ color: 0x9aa3a8, metalness: 0.8, roughness: 0.35 }), 0, 0.08, 0, g); k.g = g; }
  { const k = kit.stakes, g = new THREE.Group(); g.position.set(...k.pos); kitGroup.add(g);
    for (let i = 0; i < 10; i++) { const m = mesh(new THREE.BoxGeometry(0.04, 0.9, 0.012), wood, (i % 5) * 0.045 - 0.09, 0.45, Math.floor(i / 5) * 0.02, g); m.rotation.x = -0.12;
      mesh(new THREE.BoxGeometry(0.14, 0.1, 0.006), white, 0, 0.36, 0.008, m); } k.g = g; }

  // ---------------------------------------------------------------- stakes with plot labels
  const labelTex = (no, entry) => canvasTex(128, 96, (c) => { c.fillStyle = "#f4f1e8"; c.fillRect(0, 0, 128, 96); c.strokeStyle = "#333"; c.lineWidth = 3; c.strokeRect(3, 3, 122, 90);
    c.fillStyle = "#111"; c.font = "bold 34px Arial"; c.textAlign = "center"; c.fillText(String(no), 64, 42); c.font = "bold 30px Arial"; c.fillStyle = entry === "Check" ? "#b03020" : "#1d3f8a"; c.fillText(entry, 64, 80); });
  function stake(p, entry) { const x = p.x0 + 0.35, z = p.z1 - 0.25, g = new THREE.Group(); g.position.set(x, Y(x, z), z); G.add(g);
    mesh(new THREE.BoxGeometry(0.04, 0.95, 0.015), wood, 0, 0.35, 0, g);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.15), new THREE.MeshStandardMaterial({ map: labelTex(p.no, entry), roughness: 0.7 })); plate.position.set(0, 0.72, 0.009); g.add(plate);
    const back = mesh(new THREE.BoxGeometry(0.2, 0.15, 0.006), white, 0, 0.72, 0.004, g); return g; }

  // ---------------------------------------------------------------- pegs, strings, highlights
  let cornerPegs = [], sidePegs = [], tapeMesh = null, sqLine = null, hl = null, holdLine = null;
  function buildCornerPegs(n) { const g = grid(), pts = []; g.plots.forEach(p => { pts.push([p.x0, p.z0], [p.x1, p.z0], [p.x0, p.z1], [p.x1, p.z1]); });
    const done = cornerPegs.length; for (let k = done; k < Math.min(n, pts.length); k++) cornerPegs.push(peg(pts[k][0], pts[k][1], white, 0.35)); return pts.length; }
  function buildSidePegs() { const g = grid();
    g.alleys.forEach((z, k) => { sidePegs.push({ id: "L" + (k + 1), x: X0 - 1.2, z }, { id: "R" + (k + 1), x: X0 + WIDTH + 1.2, z }); });
    // pegs at the top and bottom of the first column gap tempt a string down the slope
    [1, 4].forEach(c => { const x = X0 + c * (PW + GX) - GX / 2; sidePegs.push({ id: "B" + c, x, z: ZF + 1.2 }, { id: "T" + c, x, z: g.zBack - 1.2 }); });
    sidePegs.forEach(s => { s.g = peg(s.x, s.z, blue, 0.55); }); }
  function setHighlight(x, z, rad) { if (hl) { G.remove(hl); hl.geometry.dispose(); hl = null; } if (x !== undefined) hl = marker(x, z, rad); }

  // ---------------------------------------------------------------- tasks
  const nextPlot = () => { const n = Object.keys(S.labels).length; return grid().plots[n]; };
  function chooseDesign(design, reps) {
    const why = {
      crd: "Field C slopes by 3% towards the stream, so plots near the stream are wetter. A completely randomised design ignores that gradient, and the difference between wet and dry plots ends up in the error, which hides real differences between varieties. Group plots into blocks across the slope.",
      split: "A split-plot needs two factors, with one applied to large main plots (for example irrigation or sowing date). This trial compares varieties only.",
      alpha: "An alpha-lattice is for many entries (often 30 or more), when a full block would be too long to be uniform. Seven entries fit easily in a short block across the slope.",
      aug: "An augmented design is for early generations with too little seed to replicate new entries. These varieties have enough seed for full replication.",
    };
    if (design !== "rcbd") { mistake("Rethink the design", why[design]); return false; }
    if (reps < 4) { mistake("Too few replicates", "With an error SD of about 0.28 t/ha and a 0.6 t/ha difference to detect, " + reps + " replicates give a power of only about " + (reps === 2 ? "35" : "60") + "%. About four replicates are needed for 80% power at the 5% level."); return false; }
    if (reps > 4) { mistake("More than you need", "Six replicates would detect 0.6 t/ha with more than 95% power, but they use 50% more land, seed and labour than four. Four already give about 80% power."); return false; }
    S.design = design; S.reps = reps; for (let r = 0; r < reps; r++) S.hats.push(shuffle(ENTRIES));
    complete("design", "Design: RCBD with 4 blocks across the slope, 7 entries (V1 to V6 and the check), 28 plots of 3.75 m x 5 m.");
    return true; }
  function pickKit(id) { const k = kit[id]; if (S.kit[id]) return; S.kit[id] = true; k.g.visible = false; audio && audio.pickup(); logBook("Took the " + k.label + ".");
    if (Object.keys(kit).every(i => S.kit[i])) complete("kit", "Layout kit collected: tape, pegs and mallet, string reel, ticket tin and stakes."); ctx.renderNB(); }
  const hasTape = () => ctx.hasTape();
  function baseLine(which) {
    if (!S.design) return mistake("Choose the design first", "The layout depends on the design: how many blocks, which way they run and how many plots each holds. Open the menu and plan the trial first.");
    if (!hasTape()) return mistake("Fetch the tape measure", "The base line is measured with the 30 m tape. It is on the back shelf of the tool store.");
    if (!S.kit.pegs) return mistake("Fetch the pegs first", "You will need pegs to mark the corners as you measure. Collect the layout kit from the tool store.");
    if (S.base === 0 && which === "FL") { S.base = 1; audio && audio.click(); toast("Tape hooked on the left corner", "Walk to the right corner pole and pull the tape tight.", "good"); ctx.renderNB(); return; }
    if (S.base === 0) return toast("Start at the left corner", "Hook the tape on the left corner pole first, then walk it out to the right.");
    if (S.base === 1 && which === "FR") { S.base = 2; if (holdLine) { G.remove(holdLine); holdLine = null; }
      tapeMesh = line(FL.clone().setY(Y(FL.x, FL.z) + 0.05), FR.clone().setY(Y(FR.x, FR.z) + 0.05), tapeM, 0.01);
      complete("base", "Base line laid along the front edge: " + WIDTH.toFixed(2) + " m (7 plots of 3.75 m and 6 paths of 0.5 m).");
      sqMarks.forEach(f => { f.visible = true; }); return; } }
  function squareCorner(id) {
    if (S.base < 2) return mistake("Lay the base line first", "The corner is squared off the base line.");
    const o = SQ.find(s => s.id === id);
    if (sqLine) { G.remove(sqLine); } sqLine = line(new THREE.Vector3(X0 + 3, Y(X0 + 3, ZF) + 0.06, ZF), new THREE.Vector3(o.x, Y(o.x, o.z) + 0.06, o.z), tapeM, 0.008);
    if (id !== "b") return mistake("The corner is not square", "With 3 m along the base line and 4 m up the side, the diagonal must read exactly 5.00 m (3² + 4² = 5²). This spot reads " + o.read + (id === "a" ? ": the angle is less than 90°." : ": the angle is more than 90°.") + " Try another spot.");
    S.square = true; sqMarks.forEach(f => { f.visible = false; }); peg(o.x, o.z, red, 0.45);
    complete("square", "Left corner squared: the 3-4-5 diagonal reads 5.00 m, so the side line is at 90° to the base line."); }
  function startPegging() {
    if (!S.square) return mistake("Square the corner first", "Plot pegs are measured from the base line and the square corner. Without them every plot would be skewed.");
    S.pegT = 0; ctx.setTimeScale(6); toast("Pegging the plot corners", "Measuring 3.75 m along and 5 m up for every plot. Time runs faster while you peg.", "good"); }
  function stringPeg(id) {
    if (S.pegT >= 0 && !S.task_pegs) return;
    if (!S.kit.reel) return mistake("Fetch the string reel", "Blocks are marked with string between pegs. The reel is on the back shelf of the tool store.");
    if (!S.stringA) { S.stringA = id; audio && audio.click(); toast("String tied", "Walk the reel to the matching peg on the other side.", "good"); return; }
    const a = S.stringA, b = id; S.stringA = null; if (holdLine) { G.remove(holdLine); holdLine = null; } if (a === b) return;
    const pair = [a[0], b[0]].sort().join(""), na = +a.slice(1), nb = +b.slice(1);
    if (pair === "BT") return mistake("This string runs down the slope", "A block between these pegs would run from the dry top of the field to the wet bottom, so its plots would differ. Blocks must group similar plots: run the string across the slope, along an alley, from a left peg to the matching right peg.");
    if (pair !== "LR" || na !== nb) return mistake("The string must run straight", "Stretch the string between a peg and the matching peg on the other side of the same alley.");
    if (S.strings.includes(na)) return; S.strings.push(na);
    const z = grid().alleys[na - 1]; line(new THREE.Vector3(X0 - 1.2, Y(X0 - 1.2, z) + 0.2, z), new THREE.Vector3(X0 + WIDTH + 1.2, Y(X0 + WIDTH + 1.2, z) + 0.2, z), twine, 0.004);
    if (S.strings.length === S.reps - 1) complete("strings", "4 blocks marked with string across the slope. Each block is one row of 7 plots at the same height on the slope.");
    else toast("String stretched", (S.reps - 1 - S.strings.length) + " more alley" + (S.reps - 1 - S.strings.length > 1 ? "s" : "") + " to mark.", "good"); ctx.renderNB(); }
  function drawTicket() {
    if (!ctx.task("strings")) return mistake("Mark the blocks first", "Randomise within blocks once the blocks are marked.");
    if (!S.kit.tin || !S.kit.stakes) return mistake("Fetch the ticket tin and stakes", "They are in the tool store.");
    if (S.ticket) return toast("You already hold a ticket", "Push the " + S.ticket + " stake into the highlighted plot.");
    const n = Object.keys(S.labels).length, p = grid().plots[n]; if (!p) return;
    S.ticket = S.hats[p.r][p.c]; audio && audio.click(); toast("Ticket: " + S.ticket, "Push its stake into plot " + p.no + " (highlighted), the next plot of block " + (p.r + 1) + " from left to right.", "good"); ctx.renderNB(); }
  function placeStake(p) {
    const n = Object.keys(S.labels).length;
    if (!S.ticket) return mistake("Draw a ticket first", "Chance, not you, decides which entry goes in each plot. Draw the next ticket from the tin.");
    if (p.i !== n) return mistake(p.r !== Math.floor(n / NC) ? "Wrong block" : "Work from left to right", p.r !== Math.floor(n / NC) ? "Tickets from this draw belong to block " + (Math.floor(n / NC) + 1) + ". Each block must hold every entry once." : "Put each stake in the next plot in order. If you pick the plot, you, not chance, decide which entry gets which soil.");
    S.labels[p.i] = S.ticket; stake(p, S.ticket); logBook("Plot " + p.no + ": " + S.ticket + "."); S.ticket = null; audio && audio.thud(0.25);
    if (n + 1 === NC) toast("Block 1 labelled", "Every entry appears once, in random order. Each block gets its own draw. You can let the technician label the other blocks.", "good");
    if (n + 1 === NC * S.reps) finish(); ctx.renderNB(); }
  function autoLabel() { if (!S.ticket) S.auto = true; }
  function finish() { setHighlight(); complete("label", "All 28 plots labelled. Each block holds every entry once in its own random order."); }

  // ---------------------------------------------------------------- interactions for the walking researcher
  function interact() {
    const L = []; const T = ctx.task, V = (x, z, y = 0.9) => new THREE.Vector3(x, Y(x, z) + y, z);
    if (T("design")) for (const id of Object.keys(kit)) if (!S.kit[id]) L.push({ id: "item:kit-" + id, pos: new THREE.Vector3(...kit[id].pos).add(new THREE.Vector3(0, 0.15, 0)), r: 1.3, inside: "store", label: () => "Take the " + kit[id].label, act: () => pickKit(id) });
    if (!T("base")) { L.push({ id: "pole:FL", pos: V(FL.x, FL.z), r: 1.6, label: () => S.base === 1 ? "Holding the tape: walk to the right corner pole" : "Hook the tape on the left corner pole", act: () => baseLine("FL") });
      L.push({ id: "pole:FR", pos: V(FR.x, FR.z), r: 1.6, label: () => S.base === 1 ? "Pull the tape tight to the right corner pole" : "Right corner pole", act: () => baseLine("FR") }); }
    if (T("base") && !T("square")) SQ.forEach(o => L.push({ id: "sq:" + o.id, pos: V(o.x, o.z, 0.6), r: 1.0, label: () => "Check the 3-4-5 diagonal at this spot", act: () => squareCorner(o.id) }));
    if (T("square") && !T("pegs") && S.pegT < 0) L.push({ id: "pegs", pos: V(X0 + 0.5, ZF - 0.5), r: 2.2, label: () => "Peg every plot corner (3.75 m by 5 m)", act: startPegging });
    if (T("pegs") && !T("strings")) sidePegs.forEach(s => { if (S.strings.includes(+s.id.slice(1)) && "LR".includes(s.id[0])) return;
      L.push({ id: "str:" + s.id, pos: V(s.x, s.z, 0.5), r: 1.4, label: () => S.stringA ? (S.stringA === s.id ? "Untie the string" : "Tie the string to this peg") : "Tie the string reel to this peg", act: () => stringPeg(s.id) }); });
    if (T("strings") && !T("label")) { L.push({ id: "tin", pos: V(tinAt.x, tinAt.z, 0.6), r: 1.5, label: () => S.ticket ? "Ticket in hand: " + S.ticket : "Draw a ticket from the tin", act: drawTicket });
      const p = nextPlot(); if (p && S.ticket) L.push({ id: "plot:" + p.i, pos: V(p.x0 + 0.5, p.z1 - 0.2, 0.4), r: 1.8, label: () => "Push in the stake for " + S.ticket + " (plot " + p.no + ")", act: () => placeStake(p) }); }
    return L; }

  // ---------------------------------------------------------------- per-frame
  const tmp = new THREE.Vector3();
  function tick(dt, P) {
    if (ctx.task("harrow") && !crate.visible) { crate.visible = tin.visible = true; ctx.solids && ctx.solids.push({ x0: tinAt.x - 0.28, x1: tinAt.x + 0.28, z0: tinAt.z - 0.23, z1: tinAt.z + 0.23 }); }
    // tape or string follows the researcher while held
    if ((S.base === 1 || S.stringA) && P) { if (holdLine) { G.remove(holdLine); holdLine.geometry.dispose(); }
      let a; if (S.base === 1) a = FL.clone().setY(Y(FL.x, FL.z) + 0.05); else { const s = sidePegs.find(k => k.id === S.stringA); a = new THREE.Vector3(s.x, Y(s.x, s.z) + 0.2, s.z); }
      holdLine = line(a, tmp.set(P.x, P.y + 0.85, P.z).clone(), S.base === 1 ? tapeM : twine, S.base === 1 ? 0.01 : 0.004); }
    if (S.pegT >= 0 && !ctx.task("pegs")) { S.pegT += dt; const total = buildCornerPegs(0); const n = Math.floor(S.pegT / 9 * total); buildCornerPegs(n);
      if (n >= total) { S.pegT = -1; S.task_pegs = true; ctx.setTimeScale(1); buildSidePegs(); if (tapeMesh) tapeMesh.visible = false; if (sqLine) sqLine.visible = false; complete("pegs", "All 112 plot corners pegged: 28 plots of 3.75 m x 5 m with 0.5 m paths and 1 m alleys."); } }
    // highlight what to do next in the field
    const p = nextPlot();
    if (ctx.task("strings") && !ctx.task("label") && p && S.ticket) { if (!hl || hl.userData.i !== p.i) { setHighlight(p.x0 + 0.5, p.z1 - 0.3, 0.55); hl.userData.i = p.i; } }
    else if (hl && hl.userData.i !== undefined) setHighlight();
    if (S.auto && p) { S.autoT += dt; if (S.autoT > 0.18) { S.autoT = 0; S.ticket = S.hats[p.r][p.c]; placeStake(p); } } else if (S.auto) S.auto = false;
    if (hl) hl.material.opacity = 0.35 + 0.25 * Math.sin(performance.now() / 250);
  }

  // ---------------------------------------------------------------- hints: where to go next (sidebar line and markers)
  function hint(id) { const V = (x, z, y = 0.9) => new THREE.Vector3(x, Y(x, z) + y, z);
    if (id === "kit") { const miss = Object.keys(kit).filter(k => !S.kit[k]); const L = miss.map(k => ({ pos: new THREE.Vector3(...kit[k].pos).add(new THREE.Vector3(0, 0.2, 0)), obj: kit[k].g }));
      return { where: (ctx.hasTape() ? "" : ctx.tapeWhere() + " ") + miss.map(k => kit[k].where).join(" ") + " Switch the store light on, stand close and press E.", at: L, store: true }; }
    if (id === "base") return S.base === 1 ? { where: "Holding the tape: walk along the front edge to the red-and-white pole at the front-right corner and press E.", at: [{ pos: V(FR.x, FR.z, 2.2) }] }
      : { where: "Walk to the red-and-white pole at the front-left corner of Field C (the downhill, stream side) and press E to hook the tape.", at: [{ pos: V(FL.x, FL.z, 2.2) }] };
    if (id === "square") return { where: "Three orange flags stand 4 m up the left edge. Press E at a flag to read the diagonal from the 3 m mark; 5.00 m means square. Tip: it is the middle flag.", at: SQ.map(o => ({ pos: V(o.x, o.z, 0.75) })) };
    if (id === "pegs") return S.pegT >= 0 ? { where: "Pegging is under way. Wait a few seconds.", at: [] } : { where: "Stand at the squared front-left corner (the marker) and press E to peg every plot corner.", at: [{ pos: V(X0 + 0.5, ZF - 0.5, 0.8) }] };
    if (id === "strings") { const na = Array.from({ length: (S.reps || 4) - 1 }, (_, k) => k + 1).find(k => !S.strings.includes(k)); if (!na) return null;
      const L = sidePegs.find(k => k.id === "L" + na), R = sidePegs.find(k => k.id === "R" + na); if (!L) return null;
      return S.stringA ? { where: "String tied. Walk across to the blue peg at the right end of the same alley and press E. Keep the string across the slope.", at: [{ pos: V(R.x, R.z, 0.9) }] }
        : { where: "Walk to the blue peg at the left end of alley " + na + " (left of the plots) and press E to tie the string.", at: [{ pos: V(L.x, L.z, 0.9) }] }; }
    if (id === "label") { const p = nextPlot(); if (!p) return null;
      return S.ticket ? { where: "Ticket " + S.ticket + ": push its stake into the glowing plot " + p.no + " (stand at its front-left corner and press E).", at: [{ pos: V(p.x0 + 0.5, p.z1 - 0.3, 0.8) }] }
        : { where: "Ticket tin: on the wooden crate just outside the front-left corner of the field. Press E to draw a ticket." + (Object.keys(S.labels).length >= NC ? " Or use the button below to let the technician label the rest." : ""), at: [{ pos: V(tinAt.x, tinAt.z, 0.75), obj: tin }] }; }
    return null; }

  // ---------------------------------------------------------------- sidebar content
  function card() {
    if (!S.design || !ctx.task("pegs")) return S.design ? `<div class="ts-card"><b>Your plan</b><p>RCBD, 4 blocks across the slope, 7 entries (V1 to V6 and the check), 28 plots of 3.75 m x 5 m with 1 m alleys.</p></div>` : "";
    const g = grid();
    const map = `<div class="rs-map">${Array.from({ length: g.reps }, (_, r) => g.reps - 1 - r).map(r => `<div class="rs-map-row"><i>B${r + 1}</i>${Array.from({ length: NC }, (_, c) => { const i = r * NC + c, v = S.labels[i]; return `<span class="${v ? (v === "Check" ? "chk" : "on") : ""}">${v ? esc(v) : (r + 1) * 100 + c + 1}</span>`; }).join("")}</div>`).join("")}<small>Stream side (front, downhill)</small></div>`;
    return `<div class="ts-card"><b>Field map, RCBD, 4 blocks</b>${map}</div>`; }
  function bind(root) {
    const ds = root.querySelector(".rs-design"), rs = root.querySelector(".rs-reps"); if (ds) ds.onchange = () => { S.dDraft = ds.value; }; if (rs) rs.onchange = () => { S.rDraft = rs.value; };
    const ok = root.querySelector(".rs-design-ok"); if (ok) ok.onclick = () => { const d = root.querySelector(".rs-design").value, r = +root.querySelector(".rs-reps").value;
      if (!d || !r) return toast("Choose both", "Pick a design and a number of replicates."); if (chooseDesign(d, r)) ctx.renderNB(); };
    const au = root.querySelector(".rs-autolabel"); if (au) au.onclick = () => { autoLabel(); ctx.renderNB(); }; }
  const foot = () => ctx.task("strings") && !ctx.task("label") && Object.keys(S.labels).length >= NC && !S.auto ? `<button class="ts-btn ghost rs-autolabel">Let the technician label the other blocks</button>` : "";
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  function save() { return { design: S.design, reps: S.reps, kit: S.kit, base: S.base === 2 ? 2 : 0, square: S.square, pegsDone: !!ctx.task("pegs"), strings: S.strings, labels: S.labels, hats: S.hats }; }
  function restore(o) { if (!o || !o.design) return; S.design = o.design; S.reps = o.reps; S.hats = o.hats || []; S.kit = o.kit || {};
    for (const id of Object.keys(kit)) if (S.kit[id]) kit[id].g.visible = false;
    if (o.base === 2) { S.base = 2; if (!o.pegsDone) { tapeMesh = line(FL.clone().setY(Y(FL.x, FL.z) + 0.05), FR.clone().setY(Y(FR.x, FR.z) + 0.05), tapeM, 0.01); if (!o.square) sqMarks.forEach(f => { f.visible = true; }); } }
    if (o.square) { S.square = true; const b = SQ[1]; peg(b.x, b.z, red, 0.45); }
    if (o.pegsDone) { S.task_pegs = true; buildCornerPegs(1e6); buildSidePegs(); }
    (o.strings || []).forEach(na => { S.strings.push(na); const z = grid().alleys[na - 1]; line(new THREE.Vector3(X0 - 1.2, Y(X0 - 1.2, z) + 0.2, z), new THREE.Vector3(X0 + WIDTH + 1.2, Y(X0 + WIDTH + 1.2, z) + 0.2, z), twine, 0.004); });
    const g = grid(); Object.keys(o.labels || {}).forEach(i => { S.labels[i] = o.labels[i]; stake(g.plots[+i], o.labels[i]); }); }
  return { S, save, restore, interact, tick, card, foot, bind, grid, chooseDesign, pickKit, autoLabel, hint, kitObj: id => kit[id] && kit[id].g, X0, ZF, WIDTH };
}
