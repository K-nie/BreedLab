/* BreedLab trial simulation 1: plan and lay out the trial. State the question, choose the design
 * and replicates, prepare the land, lay out, randomise and label. The field is given (already
 * chosen and surveyed); its slope and history are on the field card.
 * Every action is checked as it happens; a wrong action is stopped and explained.
 * Original artwork and code. Copyright (c) 2026 Benjamin Narh-Madey. All rights reserved.
 *
 * Usage: BreedTrialSim.mount(element, { seed, demoCursor, onComplete(record) })
 */
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var ENTRIES = ["V1", "V2", "V3", "V4", "V5", "V6", "CHK"];
  var ECOL = { V1: "#F2C14E", V2: "#E07A5F", V3: "#81B29A", V4: "#5B8DB8", V5: "#B392AC", V6: "#F4A261", CHK: "#E9ECEF" };
  var POWER = { 2: 44, 3: 67, 4: 82, 5: 90 }; // % power, 0.6 t/ha, error SD 0.28 t/ha, 7 entries (computed in R)
  var W = 960, H = 720;

  // ---------------------------------------------------------------- utilities
  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function shuffle(a, r) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function f1(x) { return (Math.round(x * 10) / 10).toFixed(1); }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

  // ---------------------------------------------------------------- field geometry (perspective)
  // u runs across the field (0 left, 1 right); v runs from the far edge (0, top of the slope) to the
  // near edge (1, bottom of the slope, closest to the viewer).
  var FAR = { y: 232, x0: 318, x1: 742 }, NEAR = { y: 528, x0: 70, x1: 990 };
  function gv(v) { return 0.6 * v + 0.4 * v * v; }
  function P(u, v) { var t = gv(v), y = FAR.y + (NEAR.y - FAR.y) * t;
    var x0 = FAR.x0 + (NEAR.x0 - FAR.x0) * t, x1 = FAR.x1 + (NEAR.x1 - FAR.x1) * t; return [x0 + (x1 - x0) * u, y]; }
  function depth(v) { var t = gv(v); return 0.46 + 0.54 * t; }
  function pts(list) { return list.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" "); }
  function quad(ua, va, ub, vb) { return [P(ua, va), P(ub, va), P(ub, vb), P(ua, vb)]; }
  var U0 = 0.08, U1 = 0.92, V0 = 0.12, V1 = 0.9, ALLEY = 0.03, CGAP = 0.008;
  function grid(reps) {
    var hv = (V1 - V0 - ALLEY * (reps - 1)) / reps, wu = (U1 - U0 - CGAP * 6) / 7, plots = [];
    for (var r = 0; r < reps; r++) for (var c = 0; c < 7; c++) {
      var ua = U0 + c * (wu + CGAP), va = V0 + r * (hv + ALLEY);
      plots.push({ i: r * 7 + c, r: r, c: c, ua: ua, ub: ua + wu, va: va, vb: va + hv });
    }
    return { plots: plots, hv: hv, wu: wu, alleys: Array.from({ length: reps - 1 }, function (_, k) { return V0 + (k + 1) * hv + k * ALLEY + ALLEY / 2; }) };
  }

  // ---------------------------------------------------------------- the world behind the scene
  function makeWorld(seed) {
    var r = rng(seed);
    return { seed: seed, hats: [0, 1, 2, 3, 4].map(function () { return shuffle(ENTRIES, r); }),
      crd: shuffle([].concat(ENTRIES, ENTRIES, ENTRIES, ENTRIES, ENTRIES), r),
      soilAt: function (u, v) { return 0.9 * (v - 0.5) + 0.08 * Math.sin(5 * u + seed % 7) + (Math.hypot(u - 0.84, v - 0.86) < 0.13 ? 0.25 : 0); },
      trees: Array.from({ length: 34 }, function (_, k) { return { x: k * 30 - 20 + r() * 18, s: 0.7 + r() * 0.7, c: r() }; }) };
  }

  // ---------------------------------------------------------------- protocol
  var STAGES = [
    { id: "question", sim: 1, title: "State the question", scene: "office",
      context: "Six new maize varieties (V1 to V6) from the WACCI programme are ready for testing at Nyankpala. Your field is Field C on the station: open land with a 3% slope falling towards the stream (towards you), maize last season with the same fertiliser everywhere. Before anything else, write down exactly what the trial must answer.",
      subs: ["Choose the objective of the trial.", "Decide whether a check variety is included.", "Name the response you will measure.", "Set the smallest difference worth detecting."] },
    { id: "design", sim: 1, title: "Choose the design and replicates", scene: "field",
      context: "Field card: a 3% slope falls towards the stream (towards you), so plots near the stream are wetter. Last season's trials here had an error SD of about 0.28 t/ha. You want to detect 0.6 t/ha between two varieties.",
      subs: ["Choose an experimental design.", "Choose the number of replicates."] },
    { id: "plough", sim: 1, title: "Prepare the land", scene: "field",
      context: "Plough and harrow the whole field the same way before marking any plot.",
      subs: ["Click the tractor.", "Choose the ploughing direction."] },
    { id: "layout", sim: 1, title: "Lay out the plots", scene: "field",
      context: "Plots are 3.75 m wide (5 rows at 75 cm) and 5 m long, with 1 m alleys between blocks. Start from a straight base line with square corners.",
      subs: ["Pick up the tape measure and run the base line between the two front corner pegs.", "Square the left corner: place the side peg where the 3-4-5 diagonal reads 5.00 m.", "Pick up the pegs and peg every plot corner.", "Mark the blocks with string across the slope."] },
    { id: "random", sim: 1, title: "Randomise and label", scene: "field",
      context: "Chance, not you, decides which entry goes in which plot. Draw a ticket, then put its labelled stake at the front of the next plot.",
      subs: ["Draw a ticket from the hat.", "Put the stake in the next plot, left to right.", "Finish the first block.", "Randomise the remaining plots the same way."] },
    { id: "done", sim: 1, title: "Field map ready", scene: "field",
      context: "Your field is laid out and every plot is labelled. Simulation 2 (seed and planting) starts from this field.",
      subs: ["Check your field map and the summary of your choices."] }
  ];
  var DESIGNS = [
    { id: "crd", name: "Completely randomised (CRD)", note: "All plots randomised together, no blocks." },
    { id: "rcbd", name: "Randomised complete block (RCBD)", note: "Every entry once in each block; blocks group similar plots." },
    { id: "split", name: "Split-plot", note: "A second factor on large main plots, entries on subplots." },
    { id: "alpha", name: "Alpha-lattice", note: "Small incomplete blocks within each replicate." },
    { id: "aug", name: "Augmented", note: "New entries unreplicated; checks repeated in every block." }
  ];

  function freshState() {
    return { stage: 0, level: "guided", started: false, held: null, answers: {}, field: "C", design: null, reps: null,
      ploughed: 0, ploughing: false, baseline: false, square: false, pegged: 0, pegA: null, strings: [],
      tickets: [], labels: {}, mistakes: 0, log: [] };
  }

  // ======================================================================== mount
  function mount(root, opts) {
    opts = opts || {};
    var world = makeWorld(opts.seed || 20261129);
    var S = freshState(), history = [], stageStart = clone(S);
    root.innerHTML = ""; root.classList.add("ts-root");
    var scene = div(root, "ts-scene");
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 " + W + " " + H); svg.setAttribute("preserveAspectRatio", "xMidYMid slice");
    scene.appendChild(svg);
    var gMain = document.createElementNS(NS, "g"); svg.appendChild(gMain);
    var gGhost = document.createElementNS(NS, "g"); gGhost.setAttribute("pointer-events", "none"); svg.appendChild(gGhost);
    var toast = div(scene, "ts-toast"), overlay = div(scene, "ts-overlay"), ctrl = div(scene, "ts-ctrl"), hint = div(scene, "ts-hint");
    var nb = div(root, "ts-nb");
    var fake = opts.demoCursor ? div(scene, "ts-fakecursor") : null;
    btn(ctrl, "↺ Restart step", function () { S = clone(stageStart); history = []; overlay.className = "ts-overlay"; render(); });
    var bUndo = btn(ctrl, "↶ Undo", function () { if (history.length) { S = history.pop(); render(); } });

    function div(p, c) { var d = document.createElement("div"); d.className = c; p.appendChild(d); return d; }
    function btn(p, label, fn, c) { var b = document.createElement("button"); b.type = "button"; b.innerHTML = label; if (c) b.className = c; b.addEventListener("click", fn); p.appendChild(b); return b; }

    // -------------------------------------------------------------- feedback
    var tt = null;
    function say(kind, title, body) {
      toast.className = "ts-toast show " + kind;
      toast.innerHTML = "<div class='ic'>" + (kind === "good" ? "✓" : kind === "warn" ? "!" : "×") + "</div><div><b>" + esc(title) + "</b><span>" + esc(body) + "</span></div><button class='x' aria-label='Close'>×</button>";
      toast.querySelector(".x").onclick = function () { toast.className = "ts-toast"; };
      clearTimeout(tt); tt = setTimeout(function () { toast.className = "ts-toast"; }, kind === "good" ? 3800 : 8000);
    }
    function wrong(title, body) { S.mistakes++; S.log.push(title); say("bad", title, body); render(); }
    function commit() { history.push(clone(S)); if (history.length > 80) history.shift(); }
    function next() { S.stage++; S.held = null; S.pegA = null; stageStart = clone(S); history = []; }
    function st() { return STAGES[S.stage]; }

    // -------------------------------------------------------------- sub-step index
    function subIdx() {
      var id = st().id;
      if (id === "question") return ["objective", "check", "response", "diff"].filter(function (k) { return S.answers[k]; }).length;
      if (id === "design") return S.design ? 1 : 0;
      if (id === "plough") return S.held === "tractor" ? 1 : 0;
      if (id === "layout") return !S.baseline ? 0 : !S.square ? 1 : !S.pegged ? 2 : 3;
      if (id === "random") { var n = Object.keys(S.labels).length; return n >= 7 ? 3 : n === 0 && !S.ticket ? 0 : S.ticket ? 1 : 2; }
      return 0;
    }

    // ============================================================== ART
    function defs() {
      return "<defs>" +
        "<linearGradient id='ts-sky' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#8EC5E8'/><stop offset='0.7' stop-color='#CFE6EF'/><stop offset='1' stop-color='#F3E9CF'/></linearGradient>" +
        "<radialGradient id='ts-sun' cx='0.5' cy='0.5' r='0.5'><stop offset='0' stop-color='#FFF6D5' stop-opacity='1'/><stop offset='1' stop-color='#FFF6D5' stop-opacity='0'/></radialGradient>" +
        "<linearGradient id='ts-hill1' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#9DB98A'/><stop offset='1' stop-color='#7FA06B'/></linearGradient>" +
        "<linearGradient id='ts-hill2' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#7E9F5F'/><stop offset='1' stop-color='#5F8445'/></linearGradient>" +
        "<linearGradient id='ts-grass' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#86A85A'/><stop offset='1' stop-color='#5E8A3A'/></linearGradient>" +
        "<linearGradient id='ts-soil' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#C9A273'/><stop offset='0.55' stop-color='#A47A4B'/><stop offset='1' stop-color='#7A5532'/></linearGradient>" +
        "<linearGradient id='ts-stubble' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#C8B27A'/><stop offset='1' stop-color='#9C8650'/></linearGradient>" +
        "<linearGradient id='ts-woodtop' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#C89463'/><stop offset='1' stop-color='#A9743F'/></linearGradient>" +
        "<linearGradient id='ts-woodfront' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#8A5A2E'/><stop offset='1' stop-color='#5E3B1B'/></linearGradient>" +
        "<linearGradient id='ts-steel' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#F2F4F6'/><stop offset='0.45' stop-color='#AEB6BD'/><stop offset='0.55' stop-color='#D7DCE0'/><stop offset='1' stop-color='#7D868E'/></linearGradient>" +
        "<linearGradient id='ts-yellow' x1='0' y1='0' x2='1' y2='0'><stop offset='0' stop-color='#F7D046'/><stop offset='0.6' stop-color='#E9B51C'/><stop offset='1' stop-color='#C08F0E'/></linearGradient>" +
        "<linearGradient id='ts-blue' x1='0' y1='0' x2='1' y2='0'><stop offset='0' stop-color='#3F8FD1'/><stop offset='0.55' stop-color='#2C6FAE'/><stop offset='1' stop-color='#1D4F80'/></linearGradient>" +
        "<linearGradient id='ts-red' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#E0503D'/><stop offset='1' stop-color='#A52C1F'/></linearGradient>" +
        "<linearGradient id='ts-straw' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#F1D78A'/><stop offset='1' stop-color='#C99A3D'/></linearGradient>" +
        "<linearGradient id='ts-paper' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#FFFFFF'/><stop offset='1' stop-color='#E8E2D3'/></linearGradient>" +
        "<linearGradient id='ts-kraft' x1='0' y1='0' x2='1' y2='0'><stop offset='0' stop-color='#D9B98A'/><stop offset='1' stop-color='#B48F5C'/></linearGradient>" +
        "<linearGradient id='ts-roof' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#B9C3C9'/><stop offset='1' stop-color='#7E8A92'/></linearGradient>" +
        "<pattern id='ts-straw-weave' width='6' height='6' patternUnits='userSpaceOnUse'><rect width='6' height='6' fill='none'/><path d='M0 3 L3 0 M3 6 L6 3' stroke='#B88A33' stroke-width='0.8' opacity='0.6'/></pattern>" +
        "<pattern id='ts-speck' width='14' height='14' patternUnits='userSpaceOnUse'><circle cx='3' cy='4' r='0.9' fill='#5E3E22' opacity='0.35'/><circle cx='10' cy='9' r='0.7' fill='#EAD3AE' opacity='0.4'/><circle cx='7' cy='12' r='0.6' fill='#5E3E22' opacity='0.3'/></pattern>" +
        "<pattern id='ts-grasstex' width='16' height='12' patternUnits='userSpaceOnUse'><path d='M2 11 l1.5 -5 M7 12 l0.5 -6 M12 11 l-1 -5' stroke='#4E7A2F' stroke-width='1' opacity='0.45'/></pattern>" +
        "<filter id='ts-shadow' x='-30%' y='-30%' width='160%' height='160%'><feDropShadow dx='0' dy='3' stdDeviation='2.5' flood-color='#1C130A' flood-opacity='0.38'/></filter>" +
        "<filter id='ts-soft' x='-20%' y='-20%' width='140%' height='140%'><feGaussianBlur stdDeviation='3'/></filter>" +
        "</defs>";
    }

    function sky() {
      var s = "<rect width='960' height='260' fill='url(#ts-sky)'/>" +
        "<circle cx='812' cy='70' r='90' fill='url(#ts-sun)'/><circle cx='812' cy='70' r='22' fill='#FFF3C4'/>" +
        cloud(150, 64, 1) + cloud(420, 40, 0.75) + cloud(640, 92, 0.6) +
        "<path d='M0 214 C 120 168 250 182 360 200 C 470 214 560 170 690 176 C 800 182 880 200 960 192 L960 260 L0 260 Z' fill='url(#ts-hill1)'/>" +
        "<path d='M0 236 C 150 210 300 222 430 230 C 560 238 700 214 960 224 L960 260 L0 260 Z' fill='url(#ts-hill2)'/>";
      world.trees.forEach(function (t) { var y = 236 - 4 * t.s, col = ["#3F6B2E", "#4E7D36", "#36602A"][Math.floor(t.c * 3)];
        s += "<rect x='" + (t.x - 1.2) + "' y='" + y + "' width='2.4' height='" + 8 * t.s + "' fill='#5B4026'/><ellipse cx='" + t.x + "' cy='" + (y - 3 * t.s) + "' rx='" + 11 * t.s + "' ry='" + 8 * t.s + "' fill='" + col + "'/><ellipse cx='" + (t.x - 3 * t.s) + "' cy='" + (y - 6 * t.s) + "' rx='" + 5 * t.s + "' ry='" + 3.5 * t.s + "' fill='#ffffff' opacity='0.08'/>"; });
      // station building on the horizon
      s += "<g transform='translate(842,198)'><rect x='0' y='14' width='70' height='28' fill='#E9E1CE' stroke='#8C7F66'/><path d='M-6 16 L35 -2 L76 16 Z' fill='url(#ts-roof)' stroke='#59636A'/>" +
        "<rect x='10' y='22' width='12' height='10' fill='#6D8FA8'/><rect x='30' y='24' width='10' height='18' fill='#7A5532'/><rect x='48' y='22' width='12' height='10' fill='#6D8FA8'/>" +
        "<rect x='84' y='0' width='4' height='42' fill='#8C8C8C'/><rect x='76' y='-8' width='20' height='14' rx='2' fill='#2E5E8C'/></g>";
      return s;
    }
    function cloud(x, y, s) { return "<g transform='translate(" + x + "," + y + ") scale(" + s + ")' opacity='0.92'><ellipse cx='0' cy='0' rx='46' ry='16' fill='#fff'/><ellipse cx='-22' cy='-8' rx='22' ry='15' fill='#fff'/><ellipse cx='16' cy='-12' rx='26' ry='18' fill='#fff'/><ellipse cx='0' cy='6' rx='50' ry='8' fill='#E3EEF4'/></g>"; }

    // ---------------------------------------------------------------- field scene
    function fieldScene() {
      var s = sky();
      s += "<rect x='0' y='226' width='960' height='494' fill='url(#ts-grass)'/><rect x='0' y='226' width='960' height='494' fill='url(#ts-grasstex)'/>";
      // stream at the bottom of the slope and a farm path on the left
      s += "<path d='M0 548 C 200 540 420 556 620 546 C 780 538 880 552 960 546 L960 566 C 860 572 760 560 620 568 C 420 578 200 562 0 570 Z' fill='#6FA8C8' opacity='0.9'/>";
      s += "<path d='M0 548 C 200 540 420 556 620 546 C 780 538 880 552 960 546' fill='none' stroke='#CFE8F2' stroke-width='2' opacity='0.7'/>";
      s += "<polygon points='" + pts([[250, 232], [292, 232], [40, 546], [-40, 546]]) + "' fill='#D8C29A' opacity='0.85'/>";
      // the field
      var edge = [P(0, 0), P(1, 0), P(1, 1), P(0, 1)];
      s += "<polygon points='" + pts([[edge[0][0] - 6, edge[0][1] - 3], [edge[1][0] + 6, edge[1][1] - 3], [edge[2][0] + 10, edge[2][1] + 6], [edge[3][0] - 10, edge[3][1] + 6]]) + "' fill='#6B4A2A' opacity='0.5'/>";
      var ground = S.ploughed > 0 ? "url(#ts-soil)" : "url(#ts-stubble)";
      s += "<polygon data-hit='field' points='" + pts(edge) + "' fill='" + ground + "'/>";
      s += "<polygon points='" + pts(edge) + "' fill='url(#ts-speck)' pointer-events='none'/>";
      // ploughed furrows (across the slope), drawn up to the ploughing progress
      if (S.ploughed > 0) for (var k = 1; k < 40; k++) { var v = k / 40; if (v > S.ploughed) break;
        var a = P(0, v), b = P(1, v); s += "<line x1='" + a[0] + "' y1='" + a[1] + "' x2='" + b[0] + "' y2='" + b[1] + "' stroke='#5E3E22' stroke-width='" + (0.6 + 1.4 * depth(v)) + "' opacity='0.45' pointer-events='none'/>"; }
      else for (var j = 0; j < 160; j++) { var uu = (j * 0.618) % 1, vv = (j * 0.381) % 1, q = P(uu, vv), d = depth(vv);
        s += "<path d='M" + q[0] + " " + q[1] + " l" + (-2 * d) + " " + (-6 * d) + " M" + q[0] + " " + q[1] + " l" + (2 * d) + " " + (-5 * d) + "' stroke='#8C7440' stroke-width='" + d + "' pointer-events='none'/>"; }
      // wet patch and termite mound
      var wp = P(0.84, 0.86), wd = depth(0.86);
      s += "<ellipse data-hit='wet' cx='" + wp[0] + "' cy='" + wp[1] + "' rx='" + 86 * wd + "' ry='" + 22 * wd + "' fill='#4E3826' opacity='0.55'/>";
      s += "<ellipse cx='" + (wp[0] - 20) + "' cy='" + (wp[1] - 4) + "' rx='" + 30 * wd + "' ry='" + 6 * wd + "' fill='#9FC3D6' opacity='0.35' pointer-events='none'/>";
      var tm = P(0.035, 0.42), td = depth(0.42);
      s += "<g data-hit='mound' transform='translate(" + tm[0] + "," + tm[1] + ") scale(" + td + ")'><ellipse cx='0' cy='4' rx='34' ry='8' fill='#3B2A1A' opacity='0.35'/>" +
        "<path d='M-26 4 C -22 -30 -10 -58 2 -62 C 10 -50 14 -40 16 -30 C 22 -34 26 -20 28 4 Z' fill='#B8814C' stroke='#7C522B' stroke-width='1.5'/>" +
        "<path d='M-8 -40 C -4 -48 0 -52 2 -56 M6 -20 C 10 -24 14 -26 18 -22 M-16 -10 C -10 -14 -4 -12 0 -8' stroke='#8C5D32' stroke-width='1.5' fill='none'/>" +
        "<path d='M2 -62 C -4 -40 -6 -20 -10 4' stroke='#D9A56C' stroke-width='3' opacity='0.5' fill='none'/></g>";
      // the slope, as given on the field card
      if (["question", "design", "plough"].indexOf(st().id) >= 0) { var a1 = P(0.5, 0.1), a2 = P(0.5, 0.86);
        s += "<g pointer-events='none'><line x1='" + a1[0] + "' y1='" + a1[1] + "' x2='" + a2[0] + "' y2='" + a2[1] + "' stroke='#FFF6D5' stroke-width='4' stroke-dasharray='10 7' opacity='0.85'/>" +
          "<path d='M" + (a2[0] - 12) + " " + (a2[1] - 16) + " L" + a2[0] + " " + (a2[1] + 2) + " L" + (a2[0] + 12) + " " + (a2[1] - 16) + " Z' fill='#FFF6D5'/>" +
          pill(a1[0] + 66, a1[1] + 40, "3% slope, falling towards the stream") + "</g>"; }
      // layout
      if (S.baseline) { var b0 = P(U0, V1 + 0.035), b1 = P(U1, V1 + 0.035);
        s += "<line x1='" + b0[0] + "' y1='" + b0[1] + "' x2='" + b1[0] + "' y2='" + b1[1] + "' stroke='#F7D046' stroke-width='3' pointer-events='none'/>"; }
      if (st().id === "layout" && !S.baseline) { s += cornerPeg(U0, V1 + 0.035, "corner:FL", true) + cornerPeg(U1, V1 + 0.035, "corner:FR", true); }
      if (st().id === "layout" && S.baseline && !S.square) s += squareChoices();
      if (S.square) { s += cornerPeg(U0, V1 + 0.035, "x", false) + cornerPeg(U1, V1 + 0.035, "x", false) + cornerPeg(U0, V0 - 0.03, "x", false); }
      if (S.pegged) s += plotGrid();
      if (st().id === "layout" && S.pegged && S.design === "rcbd") s += blockPegs();
      S.strings.forEach(function (v) { var l = P(U0 - 0.035, v), r = P(U1 + 0.035, v), m = P(0.5, v);
        s += "<path d='M" + l[0] + " " + l[1] + " Q " + m[0] + " " + (m[1] + 3) + " " + r[0] + " " + r[1] + "' fill='none' stroke='#FFFFFF' stroke-width='2.2' pointer-events='none'/>"; });
      if (S.design === "rcbd" && S.strings.length === S.reps - 1 && S.pegged) {
        var gr = grid(S.reps); gr.plots.filter(function (p) { return p.c === 0; }).forEach(function (p) { var q = P(U0 - 0.02, (p.va + p.vb) / 2);
          s += pill(q[0] - 30, q[1] + 4, "Block " + (p.r + 1), true); }); }
      // stakes
      if (S.pegged) { var gg = grid(S.reps);
        gg.plots.forEach(function (p) { var lab = S.labels[p.i]; if (lab) s += stake(p, lab); }); }
      s += tractorArt();
      if (S.ploughing) s += "";
      if (st().id === "plough" && S.held === "tractor") s += ploughChoices();
      s += bench();
      return s;
    }

    function flag(x, y, col, label, d) {
      return "<g pointer-events='none' transform='translate(" + x + "," + y + ")'><line x1='0' y1='0' x2='0' y2='" + (-34 * d) + "' stroke='#4A3520' stroke-width='2'/><path d='M0 " + (-34 * d) + " l" + 20 * d + " " + 6 * d + " l" + (-20 * d) + " " + 6 * d + " Z' fill='" + col + "'/>" +
        pill(0, -44 * d - 6, label) + "</g>";
    }
    function pill(x, y, text, dark) {
      var w = text.length * 6.2 + 16;
      return "<g pointer-events='none'><rect x='" + (x - w / 2) + "' y='" + (y - 13) + "' width='" + w + "' height='19' rx='9.5' fill='" + (dark ? "#1E3326" : "rgba(20,32,24,0.86)") + "' stroke='#9BB7A3' stroke-width='0.8'/>" +
        "<text x='" + x + "' y='" + (y + 0.5) + "' font-size='11' fill='#F1F5F0' text-anchor='middle' font-weight='600'>" + esc(text) + "</text></g>";
    }
    function cornerPeg(u, v, hit, glow) {
      var p = P(u, v), d = depth(v);
      return "<g " + (hit !== "x" ? "data-hit='" + hit + "'" : "pointer-events='none'") + " transform='translate(" + p[0] + "," + p[1] + ") scale(" + d + ")'>" +
        "<rect x='-12' y='-34' width='24' height='40' fill='transparent'/>" + (glow && S.level === "guided" ? "<circle cx='0' cy='-10' r='15' fill='#F7D046' opacity='0.35'/>" : "") +
        "<ellipse cx='0' cy='3' rx='7' ry='2.5' fill='#000' opacity='0.3'/><path d='M-3 2 L-3 -22 L3 -22 L3 2 L0 6 Z' fill='#C68B4E' stroke='#6B4A2A'/><rect x='-3.5' y='-20' width='7' height='5' fill='#F05A28'/></g>";
    }
    function squareChoices() {
      // three candidate side-peg positions, each with the diagonal the tape reads there
      var opts3 = [{ id: "a", du: -0.075, read: "4.62 m" }, { id: "b", du: 0.01, read: "5.00 m" }, { id: "c", du: 0.095, read: "5.41 m" }], s = "";
      var c0 = P(U0, V1 + 0.035), foot = P(U0 + 0.11, V1 + 0.035), vq = V1 - 0.22, d = depth(vq);
      s += "<line x1='" + c0[0] + "' y1='" + c0[1] + "' x2='" + foot[0] + "' y2='" + foot[1] + "' stroke='#C0392B' stroke-width='4' pointer-events='none'/>" + pill(foot[0] + 6, foot[1] + 22, "3 m");
      opts3.forEach(function (o) { var q = P(U0 + o.du, vq);
        s += "<line x1='" + c0[0] + "' y1='" + c0[1] + "' x2='" + q[0] + "' y2='" + q[1] + "' stroke='#F7D046' stroke-width='1.5' stroke-dasharray='4 4' pointer-events='none'/>" +
          "<line x1='" + foot[0] + "' y1='" + foot[1] + "' x2='" + q[0] + "' y2='" + q[1] + "' stroke='#FFFFFF' stroke-width='1.2' stroke-dasharray='2 4' opacity='0.8' pointer-events='none'/>"; });
      opts3.forEach(function (o) { var q = P(U0 + o.du, vq);
        s += "<g data-hit='sq:" + o.id + "'><circle cx='" + q[0] + "' cy='" + q[1] + "' r='22' fill='transparent'/>" +
          "<circle cx='" + q[0] + "' cy='" + q[1] + "' r='" + 12 * d + "' fill='#FFF6D5' stroke='#8A5A2B' stroke-width='2.5'/><circle cx='" + q[0] + "' cy='" + q[1] + "' r='3' fill='#8A5A2B'/></g>" +
          pill(q[0], q[1] - 26, o.read); });
      s += pill(P(U0 + 0.3, vq - 0.14)[0] + 30, P(U0, vq - 0.14)[1], "4 m up the side: where does the diagonal read 5 m?");
      return s;
    }
    function plotGrid() {
      var g = grid(S.reps), s = "";
      g.plots.forEach(function (p) {
        s += "<polygon data-hit='plot:" + p.i + "' points='" + pts(quad(p.ua, p.va, p.ub, p.vb)) + "' fill='rgba(255,246,213,0.07)' stroke='rgba(255,246,213,0.75)' stroke-width='1' stroke-dasharray='5 4'/>";
      });
      // corner pegs (drawn in a sweep while pegging)
      var n = 0, lim = S.pegged >= 1 ? 9999 : 0;
      g.plots.forEach(function (p) { [[p.ua, p.vb], [p.ub, p.vb]].forEach(function (c) { if (n++ > lim) return; var q = P(c[0], c[1]), d = depth(c[1]);
        s += "<g pointer-events='none' transform='translate(" + q[0] + "," + q[1] + ") scale(" + d + ")'><path d='M-1.6 1 L-1.6 -11 L1.6 -11 L1.6 1 Z' fill='#C68B4E'/><rect x='-2' y='-11' width='4' height='3' fill='#F05A28'/></g>"; }); });
      if (S.next !== undefined && S.next >= 0 && S.level === "guided") { var np = g.plots[S.next];
        if (np) s += "<polygon points='" + pts(quad(np.ua, np.va, np.ub, np.vb)) + "' fill='rgba(247,208,70,0.25)' stroke='#F7D046' stroke-width='3' pointer-events='none'/>"; }
      return s;
    }
    function blockPegs() {
      var g = grid(S.reps), s = "";
      g.alleys.forEach(function (v, k) { s += sidePeg(U0 - 0.035, v, "peg:L" + (k + 1)) + sidePeg(U1 + 0.035, v, "peg:R" + (k + 1)); });
      for (var c = 1; c < 7; c++) { var u = U0 + c * (g.wu + CGAP) - CGAP / 2; s += sidePeg(u, V0 - 0.045, "peg:T" + c) + sidePeg(u, V1 + 0.075, "peg:B" + c); }
      return s;
    }
    function sidePeg(u, v, hit) {
      var p = P(u, v), d = depth(v), on = S.pegA === hit.slice(4);
      return "<g data-hit='" + hit + "' transform='translate(" + p[0] + "," + p[1] + ") scale(" + d + ")'><rect x='-11' y='-30' width='22' height='36' fill='transparent'/>" +
        (on ? "<circle cx='0' cy='-10' r='13' fill='#F7D046' opacity='0.6'/>" : "") +
        "<ellipse cx='0' cy='3' rx='6' ry='2' fill='#000' opacity='0.3'/><path d='M-3 2 L-3 -22 L3 -22 L3 2 L0 6 Z' fill='#D9A066' stroke='#6B4A2A'/><rect x='-3.5' y='-21' width='7' height='5' fill='#1F77B4'/></g>";
    }
    function stake(p, lab) {
      var q = P(p.ua + 0.012, p.vb - 0.01), d = depth(p.vb);
      return "<g pointer-events='none' transform='translate(" + q[0] + "," + q[1] + ") scale(" + d + ")'><ellipse cx='3' cy='2' rx='6' ry='2' fill='#000' opacity='0.3'/><rect x='1' y='-30' width='3' height='32' fill='#E8E2D3' stroke='#8C7F66' stroke-width='0.6'/>" +
        "<rect x='-6' y='-44' width='26' height='16' rx='2' fill='" + ECOL[lab] + "' stroke='#3A2A18' stroke-width='0.8'/><text x='7' y='-32.5' font-size='9.5' font-weight='800' text-anchor='middle' fill='#1F2A24'>" + lab + "</text></g>";
    }
    function tractorArt() {
      var parked = S.ploughed >= 1 && !S.ploughing, x = S.ploughing ? S.tx : parked ? 905 : 860, y = S.ploughing ? S.ty : parked ? 262 : 300, sc = S.ploughing ? S.ts : parked ? 0.4 : 0.62, hit = st().id === "plough" && !S.ploughing && S.ploughed === 0;
      return "<g " + (hit ? "data-hit='tractor'" : "pointer-events='none'") + " transform='translate(" + x + "," + y + ") scale(" + sc + ")' filter='url(#ts-shadow)'>" +
        "<rect x='-70' y='-60' width='150' height='90' fill='transparent'/>" +
        "<rect x='-58' y='-6' width='34' height='10' fill='#6E6E6E'/><path d='M-60 -4 l-14 18 M-48 -4 l-14 18 M-36 -4 l-14 18' stroke='#9AA3A9' stroke-width='4'/>" +
        "<rect x='-26' y='-30' width='70' height='26' rx='5' fill='url(#ts-red)' stroke='#6E1D14'/><rect x='16' y='-58' width='34' height='30' rx='3' fill='#D8E6EE' stroke='#5D6B73' stroke-width='2' opacity='0.9'/>" +
        "<rect x='14' y='-62' width='38' height='6' rx='2' fill='#A52C1F'/><rect x='-16' y='-46' width='5' height='16' fill='#444'/>" +
        "<circle cx='34' cy='4' r='24' fill='#2B2B2B'/><circle cx='34' cy='4' r='12' fill='#E8C547'/><circle cx='34' cy='4' r='4' fill='#7A5F0D'/>" +
        "<circle cx='-14' cy='12' r='13' fill='#2B2B2B'/><circle cx='-14' cy='12' r='6' fill='#E8C547'/>" +
        "<path d='M14 4 a 20 20 0 0 1 40 0' fill='none' stroke='#555' stroke-width='3'/></g>" +
        (hit && S.level === "guided" && !S.held ? pill(x + 2, y - 52, "Tractor and plough") : (hit ? pill(x + 2, y - 52, "Tractor and plough") : ""));
    }
    function ploughChoices() {
      var s = "", a = P(0.15, 0.5), b = P(0.85, 0.5), c = P(0.5, 0.12), d = P(0.5, 0.88);
      s += "<g data-hit='plough:across'><line x1='" + a[0] + "' y1='" + a[1] + "' x2='" + b[0] + "' y2='" + b[1] + "' stroke='#FFF6D5' stroke-width='10' stroke-linecap='round' opacity='0.9'/>" +
        "<path d='M" + (b[0] - 6) + " " + (b[1] - 16) + " L" + (b[0] + 16) + " " + b[1] + " L" + (b[0] - 6) + " " + (b[1] + 16) + " Z' fill='#FFF6D5'/></g>" + pill((a[0] + b[0]) / 2, a[1] - 18, "Plough across the slope");
      s += "<g data-hit='plough:down'><line x1='" + c[0] + "' y1='" + c[1] + "' x2='" + d[0] + "' y2='" + d[1] + "' stroke='#F7D046' stroke-width='10' stroke-linecap='round' opacity='0.9'/>" +
        "<path d='M" + (d[0] - 16) + " " + (d[1] - 8) + " L" + d[0] + " " + (d[1] + 14) + " L" + (d[0] + 16) + " " + (d[1] - 8) + " Z' fill='#F7D046'/></g>" + pill(d[0] + 4, d[1] + 30, "Plough up and down the slope");
      return s;
    }

    // ---------------------------------------------------------------- tool bench
    var TOOLS = [
      { id: "tape", name: "Tape measure", x: 130 }, { id: "pegs", name: "Pegs and mallet", x: 310 }, { id: "reel", name: "String reel", x: 480 },
      { id: "hat", name: "Hat of tickets", x: 650 }, { id: "stakes", name: "Plot stakes", x: 830 }
    ];
    function toolName(id) { var t = TOOLS.filter(function (t) { return t.id === id; })[0]; return t ? t.name : id === "ticket" ? "Ticket" : id === "tractor" ? "Tractor" : id; }
    function bench() {
      var s = "<g>" +
        "<polygon points='0,598 960,598 960,720 0,720' fill='#2C1C0E' opacity='0.35' filter='url(#ts-soft)'/>" +
        "<polygon points='6,604 954,604 972,648 -12,648' fill='url(#ts-woodtop)'/>" +
        "<path d='M20 616 H 940 M10 630 H 950' stroke='#9A6A3A' stroke-width='1' opacity='0.5'/>" +
        "<rect x='-12' y='648' width='984' height='72' fill='url(#ts-woodfront)'/>" +
        "<path d='M0 668 H 960 M0 692 H 960' stroke='#4A2E14' stroke-width='1.2' opacity='0.5'/>" +
        "<rect x='-12' y='648' width='984' height='4' fill='#D6A472' opacity='0.6'/></g>";
      TOOLS.forEach(function (t) {
        var holding = S.held === t.id && t.id !== "hat";
        s += "<g data-hit='tool:" + t.id + "'><rect x='" + (t.x - 44) + "' y='538' width='88' height='100' fill='transparent'/>";
        s += "<ellipse cx='" + t.x + "' cy='632' rx='34' ry='6' fill='#2C1C0E' opacity='0.35'/>";
        if (!holding) s += "<g transform='translate(" + t.x + ",628)' filter='url(#ts-shadow)'>" + toolArt(t.id) + "</g>";
        else s += "<ellipse cx='" + t.x + "' cy='620' rx='30' ry='9' fill='none' stroke='#F3E6CF' stroke-dasharray='4 4' opacity='0.8'/>";
        s += "</g>";
        s += "<g pointer-events='none'><line x1='" + t.x + "' y1='560' x2='" + t.x + "' y2='572' stroke='#9BB7A3' stroke-width='1'/>" + pill(t.x, 556, t.name) + "</g>";
      });
      return s;
    }

    function toolArt(id) {
      switch (id) {
        case "sketch": return "<rect x='-26' y='-58' width='46' height='60' rx='4' fill='#9C6B3B' stroke='#5E3B1B'/><rect x='-22' y='-52' width='38' height='50' fill='url(#ts-paper)'/>" +
          "<rect x='-10' y='-62' width='14' height='9' rx='2' fill='url(#ts-steel)' stroke='#555'/><path d='M-17 -40 h24 M-17 -32 h28 M-17 -24 h18 M-18 -14 q 8 -8 16 0 t 14 0' stroke='#7A8A99' stroke-width='1' fill='none'/>" +
          "<rect x='14' y='-46' width='4' height='34' rx='1' fill='#E9B51C' transform='rotate(18 16 -30)'/>";
        case "tape": return "<circle cx='0' cy='-24' r='22' fill='url(#ts-yellow)' stroke='#7A5F0D' stroke-width='1.5'/><circle cx='0' cy='-24' r='13' fill='#2B2B2B'/><circle cx='0' cy='-24' r='4' fill='#E9B51C'/>" +
          "<path d='M0 -24 L16 -40' stroke='#2B2B2B' stroke-width='3'/><circle cx='17' cy='-41' r='3' fill='#2B2B2B'/><path d='M18 -10 L44 -4' stroke='#F7E7A1' stroke-width='5'/><path d='M22 -9 v4 M28 -8 v4 M34 -6 v4 M40 -5 v4' stroke='#333' stroke-width='0.6'/>";
        case "pegs": var p = ""; for (var k = 0; k < 7; k++) p += "<path d='M" + (-18 + k * 6) + " 0 L" + (-18 + k * 6) + " -46 L" + (-13 + k * 6) + " -46 L" + (-13 + k * 6) + " 0 L" + (-15.5 + k * 6) + " 5 Z' fill='#D29A5E' stroke='#6B4A2A' stroke-width='0.7'/>";
          return p + "<rect x='-20' y='-42' width='44' height='6' fill='#F05A28' opacity='0.9'/><path d='M-20 -18 h44' stroke='#8C6A3A' stroke-width='2'/>";
        case "reel": return "<ellipse cx='0' cy='-26' rx='28' ry='24' fill='url(#ts-woodtop)' stroke='#6B4A2A' stroke-width='1.5'/><ellipse cx='0' cy='-26' rx='22' ry='18' fill='#F4EEDD'/>" +
          "<path d='M-20 -32 q 20 -6 40 0 M-21 -26 q 21 -6 42 0 M-20 -20 q 20 -6 40 0 M-17 -14 q 17 -5 34 0 M-17 -38 q 17 -5 34 0' stroke='#CFC5AA' stroke-width='1.3' fill='none'/>" +
          "<rect x='-3' y='-58' width='6' height='14' fill='#7A4E25'/><path d='M22 -20 C 34 -12 40 -4 46 -2' stroke='#F4EEDD' stroke-width='1.5' fill='none'/>";
        case "hat": var left = S.design === "crd" ? 7 * (S.reps || 4) - (S.tickets || []).length : 7 - (((S.tickets || []).length) % 7 === 0 && (S.tickets || []).length ? 7 : ((S.tickets || []).length % 7));
          return "<ellipse cx='0' cy='-8' rx='40' ry='12' fill='url(#ts-straw)' stroke='#8A6A22' stroke-width='1.3'/><ellipse cx='0' cy='-8' rx='40' ry='12' fill='url(#ts-straw-weave)'/>" +
            "<path d='M-22 -9 C -22 -40 -10 -48 0 -48 C 10 -48 22 -40 22 -9 Z' fill='url(#ts-straw)' stroke='#8A6A22' stroke-width='1.3'/><path d='M-22 -9 C -22 -40 -10 -48 0 -48 C 10 -48 22 -40 22 -9 Z' fill='url(#ts-straw-weave)'/>" +
            "<path d='M-22 -18 C -10 -14 10 -14 22 -18 L22 -12 C 10 -8 -10 -8 -22 -12 Z' fill='#8A3B2B'/>" +
            "<rect x='-8' y='-58' width='12' height='16' rx='1' fill='#fff' stroke='#999' transform='rotate(-12 -2 -50)'/><rect x='2' y='-56' width='12' height='16' rx='1' fill='#FFF3C4' stroke='#999' transform='rotate(10 8 -48)'/>";
        case "stakes": var q = ""; for (var m = 0; m < 5; m++) q += "<rect x='" + (-16 + m * 7) + "' y='-44' width='4' height='44' fill='#EDE7D8' stroke='#8C7F66' stroke-width='0.6'/><rect x='" + (-19 + m * 7) + "' y='-50' width='10' height='9' fill='" + ["#F2C14E", "#E07A5F", "#81B29A", "#5B8DB8", "#E9ECEF"][m] + "' stroke='#555' stroke-width='0.5'/>";
          return q + "<path d='M-20 -14 h40' stroke='#8C6A3A' stroke-width='2'/>";
        case "ticket": return "<rect x='-12' y='-20' width='30' height='22' rx='2' fill='#FFF8E1' stroke='#8C7F66'/><text x='3' y='-5' font-size='10' font-weight='800' text-anchor='middle' fill='#1F2A24'>" + (S.ticket || "") + "</text>";
      }
      return "";
    }

    // ---------------------------------------------------------------- office scene (stage 1)
    function officeScene() {
      var s = "<rect width='960' height='720' fill='#E9DFC9'/><rect y='470' width='960' height='250' fill='#B98C5A'/><rect y='470' width='960' height='8' fill='#8A5A2E'/>";
      s += "<rect x='120' y='70' width='330' height='220' rx='6' fill='#FFFFFF' stroke='#8C7F66' stroke-width='3'/><rect x='132' y='82' width='306' height='196' fill='#8EC5E8'/>" +
        "<path d='M132 220 C 220 190 320 210 438 196 L438 278 L132 278 Z' fill='#7FA06B'/><path d='M132 250 C 260 232 360 246 438 240 L438 278 L132 278 Z' fill='#B58B57'/>" + pill(285, 312, "Window onto the station fields");
      s += "<rect x='540' y='60' width='300' height='240' fill='#3E5A44' stroke='#6B4A2A' stroke-width='8'/><text x='690' y='105' font-size='18' fill='#F1F5F0' text-anchor='middle' font-weight='700'>Season plan 2026</text>" +
        "<text x='560' y='140' font-size='13' fill='#DCE7DC'>Trial: 6 new maize varieties + check</text><text x='560' y='166' font-size='13' fill='#DCE7DC'>Station: Nyankpala</text><text x='560' y='192' font-size='13' fill='#DCE7DC'>Planting: first rains, June</text><text x='560' y='218' font-size='13' fill='#DCE7DC'>Seed: 2 kg of each entry</text><text x='560' y='244' font-size='13' fill='#DCE7DC'>Field C: 3% slope to the stream</text>";
      s += "<polygon points='120,520 840,520 900,640 60,640' fill='#8A5A2E'/><polygon points='120,520 840,520 852,540 108,540' fill='#A9743F'/>";
      s += "<g transform='translate(300,560) rotate(-4)' filter='url(#ts-shadow)'><rect x='-90' y='-50' width='180' height='110' fill='url(#ts-paper)'/><text x='0' y='-28' font-size='13' text-anchor='middle' font-weight='700'>Trial protocol</text><path d='M-70 -10 h140 M-70 6 h120 M-70 22 h130 M-70 38 h90' stroke='#9AA' stroke-width='2'/></g>";
      s += "<g transform='translate(560,580)' filter='url(#ts-shadow)'>" + "<rect x='-40' y='-26' width='80' height='40' rx='4' fill='#E9E3D2' stroke='#8C7F66'/>" + "<text x='0' y='-2' font-size='10' text-anchor='middle'>V1 to V6, CHK</text></g>";
      s += "<g transform='translate(700,590)' filter='url(#ts-shadow)'>" + toolArt("sketch") + "</g>";
      return s;
    }

    // ================================================================= render
    function render() {
      var sc = st().scene;
      gMain.innerHTML = defs() + (sc === "office" ? officeScene() : fieldScene());
      renderNotebook();
      hint.textContent = S.held ? "Holding: " + toolName(S.held) + ". Click where to use it; click its place on the bench to put it back." : (sc === "field" ? "Click a tool on the bench to pick it up." : "Answer in the field notebook.");
      bUndo.disabled = !history.length;
    }

    function renderNotebook() {
      var s = st(), si = subIdx(), sims = { 1: "Simulation 1: Plan and lay out the trial" };
      var h = "<div class='ts-nb-head'><div class='ts-nb-badge'>❖</div><div><small>Field notebook</small><b>" + sims[s.sim] + "</b></div></div>";
      h += "<div class='ts-nb-stages'>" + STAGES.map(function (x, k) { return "<span class='" + (k < S.stage ? "done" : k === S.stage ? "now" : "") + "' title='" + esc(x.title) + "'>" + (k + 1) + "</span>"; }).join("") + "</div>";
      h += "<div class='ts-nb-title'>" + (S.stage + 1) + ". " + esc(s.title) + "</div><div class='ts-nb-body'><div class='ts-ctx'>" + esc(s.context) + "</div>";
      s.subs.forEach(function (x, k) { var c = s.id === "done" ? "now" : k < si ? "done" : k === si ? "now" : "";
        if (S.level === "own" && c === "" ) c = "dim";
        h += "<div class='ts-sub " + c + "'><div class='k'><span>" + String.fromCharCode(97 + k) + "</span></div><div>" + esc(x) + "</div></div>"; });
      if (s.id === "done") h += summaryHtml();
      if (s.id === "random" || s.id === "done") h += fieldMapHtml();
      h += "</div><div class='ts-nb-foot'></div>";
      nb.innerHTML = h;
      var foot = nb.querySelector(".ts-nb-foot");
      if (s.id === "question") questionForm(foot);
      if (s.id === "design") btn(foot, S.design ? "Change design or replicates" : "Open the design cards", openDesign, "ts-btn");
      if (s.id === "random" && Object.keys(S.labels).length >= 7 && Object.keys(S.labels).length < 7 * S.reps) btn(foot, "Randomise and label the remaining plots", autoRandom, "ts-btn");
      if (s.id === "done") btn(foot, "Finish simulation 1", function () { if (opts.onComplete) opts.onComplete(record()); say("good", "Saved", "Your field, design and field map carry over to simulation 2."); }, "ts-btn");
    }

    function questionForm(foot) {
      var Q = [
        { k: "objective", label: "Objective", opts: ["Choose...", "Find which new varieties out-yield the farmers' variety", "Describe how the new varieties look", "Find the best nitrogen rate for maize"], ok: 1 },
        { k: "check", label: "Check variety", opts: ["Choose...", "Include the farmers' variety (CHK) in every replicate", "No check needed: compare the new varieties only"], ok: 1 },
        { k: "response", label: "Main response", opts: ["Choose...", "Grain yield, t/ha at 15% moisture", "Number of cobs on the whole field", "Plant height at harvest"], ok: 1 },
        { k: "diff", label: "Smallest difference worth detecting", opts: ["Choose...", "0.05 t/ha (about 1%)", "0.6 t/ha (about 14%)", "2.5 t/ha (about 60%)"], ok: 2 }
      ];
      var form = document.createElement("div"); form.className = "ts-form";
      Q.forEach(function (q) {
        var lab = document.createElement("label"); lab.textContent = q.label; var sel = document.createElement("select"); sel.id = "ts-q-" + q.k;
        q.opts.forEach(function (o, i) { var op = document.createElement("option"); op.value = i; op.textContent = o; sel.appendChild(op); });
        sel.value = S.answers[q.k] ? q.ok : 0; if (S.answers[q.k]) sel.disabled = true;
        sel.addEventListener("change", function () {
          var v = +sel.value; if (!v) return;
          if (v !== q.ok) {
            var why = { objective: "The trial tests six new varieties against what farmers grow now. Describing them or testing nitrogen is a different trial.",
              check: "Without the farmers' variety in the trial you cannot say whether a new variety is better than what farmers already grow.",
              response: "Yield per hectare, corrected to a standard moisture, is what farmers and the release committee compare. Whole-field counts mix up varieties.",
              diff: v === 1 ? "A 1% difference is far smaller than plot-to-plot variation; no field trial could detect it with a sensible number of plots." : "A 60% difference is so large that it would miss every useful improvement. Pick the smallest gain that matters to farmers." }[q.k];
            sel.value = 0; return wrong("Rethink this choice", why);
          }
          commit(); S.answers[q.k] = true;
          if (Object.keys(S.answers).length === 4) { say("good", "Question written", "Objective, check, response and target difference are in the protocol. Next, choose the design."); next(); }
          render();
        });
        lab.appendChild(sel); form.appendChild(lab);
      });
      foot.appendChild(form);
    }

    function summaryHtml() {
      var dn = DESIGNS.filter(function (d) { return d.id === S.design; })[0].name, ev = expected();
      return "<div class='ts-card'><b>Your choices</b><p>Field C, " + dn + ", " + S.reps + " replicates (" + 7 * S.reps + " plots), power about " + POWER[S.reps] + "% for 0.6 t/ha.</p>" +
        "<p>On this field the expected LSD (5%) is <b>" + ev.mine.toFixed(2) + " t/ha</b> with your design, against " + ev.other.toFixed(2) + " t/ha with " + (S.design === "rcbd" ? "a CRD" : "an RCBD with blocks across the slope") + ". " +
        (S.design === "rcbd" ? "Blocking across the slope removes the slope from the error." : "The slope stays in the error, so differences must be larger to be detected.") + "</p>" +
        "<p>Mistakes caught: " + S.mistakes + "." + (S.log.length ? " (" + S.log.slice(0, 6).map(esc).join("; ") + ")" : "") + "</p></div>";
    }
    function expected() {
      // expected error variance = within-group variance of the soil effect + plot noise
      var g = grid(S.reps), soil = g.plots.map(function (p) { return world.soilAt((p.ua + p.ub) / 2, (p.va + p.vb) / 2); });
      var noise = 0.28 * 0.28 * 0.55, mean = soil.reduce(function (a, b) { return a + b; }, 0) / soil.length;
      var vcrd = soil.reduce(function (a, x) { return a + (x - mean) * (x - mean); }, 0) / (soil.length - 1);
      var vblk = 0, n = 0; for (var r = 0; r < S.reps; r++) { var row = soil.slice(r * 7, r * 7 + 7), m = row.reduce(function (a, b) { return a + b; }, 0) / 7;
        row.forEach(function (x) { vblk += (x - m) * (x - m); }); n += 6; } vblk /= n;
      var tq = { 2: 2.179, 3: 2.069, 4: 2.048, 5: 2.042 }, lsd = function (v) { return 2.05 * Math.sqrt(2 * (v + noise) / S.reps); };
      return { mine: S.design === "rcbd" ? lsd(vblk) : lsd(vcrd), other: S.design === "rcbd" ? lsd(vcrd) : lsd(vblk) };
    }
    function fieldMapHtml() {
      if (!S.reps) return "";
      var h = "<div class='ts-map'><b>Field map</b> <small>(top = far end, top of the slope)</small><table>";
      for (var r = 0; r < S.reps; r++) { h += "<tr><th>" + (S.design === "rcbd" ? "B" + (r + 1) : "R" + (r + 1)) + "</th>";
        for (var c = 0; c < 7; c++) { var i = r * 7 + c, lab = S.labels[i];
          h += "<td style='background:" + (lab ? ECOL[lab] : "#F4F1E8") + "'><small>" + (i + 1) + "</small>" + (lab || "") + "</td>"; } h += "</tr>"; }
      return h + "</table></div>";
    }
    function record() { return { field: S.field, design: S.design, reps: S.reps, labels: S.labels, mistakes: S.mistakes, log: S.log }; }

    // ================================================================= ACTIONS
    function openDesign() {
      var h = "<div class='ts-modal'><h3>Choose the experimental design</h3><p>Seven entries (V1 to V6 and the check), one 3% slope towards the stream, 2 kg of seed per entry.</p><div class='ts-cards'>";
      DESIGNS.forEach(function (d) { h += "<button class='ts-dcard" + (S.design === d.id ? " sel" : "") + "' data-d='" + d.id + "'>" + designThumb(d.id) + "<b>" + d.name + "</b><span>" + d.note + "</span></button>"; });
      h += "</div><h4>Replicates</h4><div class='ts-reps'>";
      [2, 3, 4, 5].forEach(function (r) { h += "<button class='ts-rep" + (S.reps === r ? " sel" : "") + "' data-r='" + r + "'><b>" + r + "</b><span>power " + POWER[r] + "%</span><span>" + 7 * r + " plots</span></button>"; });
      h += "</div><p class='ts-small'>Power = chance of detecting a true 0.6 t/ha difference at 5%, with an error SD of 0.28 t/ha.</p><div class='ts-modal-foot'><button class='ts-btn' id='ts-design-ok'>Confirm design</button></div></div>";
      overlay.innerHTML = h; overlay.className = "ts-overlay show";
      var pick = { d: S.design, r: S.reps };
      overlay.querySelectorAll(".ts-dcard").forEach(function (b) { b.onclick = function () {
        var id = b.getAttribute("data-d");
        var stop = { split: ["A split-plot needs a second factor", "This trial has one factor, variety. A split-plot is for a second factor, such as irrigation or nitrogen, that must go on large main plots."],
          alpha: ["Too few entries for a lattice", "With 7 entries a complete block is only 7 plots: small and uniform. Incomplete blocks add work and nothing else. Lattices pay off with about 30 or more entries."],
          aug: ["You have seed to replicate", "Augmented designs are for new lines with seed for one plot only. You have 2 kg of each entry, enough to replicate every entry."] }[id];
        if (stop) { S.mistakes++; S.log.push(stop[0]); say("bad", stop[0], stop[1]); return; }
        pick.d = id; overlay.querySelectorAll(".ts-dcard").forEach(function (x) { x.classList.toggle("sel", x === b); });
        if (id === "crd") say("warn", "CRD on a sloping field?", "The field has a 3% slope. In a CRD the slope stays in the error. You may go on, but compare the expected LSD at the end.");
        else say("good", "RCBD", "One block per height on the slope keeps plots within a block alike.");
      }; });
      overlay.querySelectorAll(".ts-rep").forEach(function (b) { b.onclick = function () {
        var r = +b.getAttribute("data-r");
        if (r === 2) { S.mistakes++; S.log.push("Two replicates only"); say("bad", "Two replicates are too few", "With 2 replicates the power is only 44%: more than half of real 0.6 t/ha differences would be missed, and the error has very few degrees of freedom."); return; }
        pick.r = r; overlay.querySelectorAll(".ts-rep").forEach(function (x) { x.classList.toggle("sel", x === b); });
        if (r === 3) say("warn", "Three replicates: power 67%", "One in three real differences of 0.6 t/ha would be missed. Four replicates give 82%.");
        else say("good", r + " replicates: power " + POWER[r] + "%", r === 4 ? "Enough to detect 0.6 t/ha four times out of five." : "More power, but more land, seed and work.");
      }; });
      overlay.querySelector("#ts-design-ok").onclick = function () {
        if (!pick.d || !pick.r) { say("bad", "Choose both", "Pick a design card and a number of replicates."); return; }
        commit(); S.design = pick.d; S.reps = pick.r; overlay.className = "ts-overlay";
        say("good", "Design set: " + (S.design === "rcbd" ? "RCBD" : "CRD") + ", " + S.reps + " replicates", "Next, prepare the land."); next(); render();
      };
    }
    function designThumb(id) {
      var c = { crd: ["#81B29A", "#F2C14E", "#5B8DB8", "#E07A5F", "#B392AC", "#F2C14E", "#E9ECEF", "#5B8DB8", "#81B29A", "#E07A5F", "#E9ECEF", "#B392AC"] }, s = "<svg viewBox='0 0 72 40' class='ts-thumb'>";
      for (var i = 0; i < 12; i++) { var x = 4 + (i % 4) * 16, y = 4 + Math.floor(i / 4) * 11, col = ECOL[ENTRIES[(i * 5 + (id === "aug" ? 0 : i)) % 7]];
        if (id === "split") col = i % 4 < 2 ? "#81B29A" : "#5B8DB8";
        s += "<rect x='" + x + "' y='" + y + "' width='14' height='9' fill='" + col + "' stroke='#fff'/>"; }
      if (id === "rcbd") s += "<line x1='2' y1='14' x2='70' y2='14' stroke='#1F2A24' stroke-width='1.4'/><line x1='2' y1='25' x2='70' y2='25' stroke='#1F2A24' stroke-width='1.4'/>";
      if (id === "alpha") s += "<line x1='36' y1='2' x2='36' y2='38' stroke='#1F2A24' stroke-width='1.4'/><line x1='2' y1='20' x2='70' y2='20' stroke='#1F2A24' stroke-width='1.4'/>";
      if (id === "split") s += "<rect x='3' y='3' width='32' height='34' fill='none' stroke='#1F2A24' stroke-width='1.4'/>";
      if (id === "aug") s += "<rect x='4' y='4' width='14' height='9' fill='#E9ECEF' stroke='#C0392B' stroke-width='1.4'/><rect x='52' y='26' width='14' height='9' fill='#E9ECEF' stroke='#C0392B' stroke-width='1.4'/>";
      return s + "</svg>";
    }

    function pickTool(id) {
      var sid = st().id;
      if (S.held === "ticket") return wrong("Place the stake first", "You hold the ticket for " + S.ticket + ". Put its stake in the next plot before picking up anything else.");
      var allowed = { layout: ["tape", "pegs", "reel"], random: ["hat", "stakes"] }[sid] || [];
      var later = { tape: "layout", pegs: "layout", reel: "layout", hat: "random", stakes: "random" }[id];
      if (allowed.indexOf(id) < 0) {
        var order = STAGES.map(function (x) { return x.id; });
        if (order.indexOf(later) > S.stage) return wrong("Not yet", toolName(id) + " is used later, in “" + STAGES[order.indexOf(later)].title.toLowerCase() + "”. Finish “" + st().title.toLowerCase() + "” first.");
        return wrong("That step is done", toolName(id) + " was needed in an earlier stage.");
      }
      if (id === "hat") return drawTicket();
      if (id === "stakes") return wrong("Draw a ticket first", "Do not choose which entry goes where. Draw a ticket from the hat; its stake then goes in the next plot.");
      if (id === "reel" && S.design === "crd") return wrong("A CRD has no blocks", "You chose a completely randomised design, so there is nothing to mark with string: all plots are randomised together.");
      if (id === "reel" && !S.pegged) return wrong("Peg the plots first", "Mark the plot corners before marking the blocks.");
      if (id === "pegs" && !S.square) return wrong("Base line and square corner first", "Plot pegs are measured from a straight base line with a square corner; without them every plot would be skewed.");
      if (id === "pegs") { commit(); S.pegged = 1; S.held = null;
        say("good", "Plot corners pegged", 7 * S.reps + " plots of 3.75 × 5 m with 1 m alleys. " + (S.design === "rcbd" ? "Now mark the blocks with string, across the slope." : "A CRD needs no block strings: go on to randomise.")); if (S.design === "crd") next(); render(); return; }
      S.held = id; S.pegA = null; render();
    }

    function drawTicket() {
      if (S.held === "ticket") return wrong("Place the stake first", "You already hold the ticket for " + S.ticket + ".");
      commit();
      var n = Object.keys(S.labels).length;
      S.ticket = S.design === "crd" ? world.crd[n] : world.hats[Math.floor(n / 7)][n % 7]; S.held = "ticket"; S.next = n;
      say("good", "Ticket: " + S.ticket, "Put its stake in the next plot of " + (S.design === "rcbd" ? "block 1" : "row 1") + ", left to right (outlined).");
      render();
    }

    function act(hit) {
      if (!hit) return;
      var k = hit.split(":"), kind = k[0], id = k[1], sid = st().id;
      if (kind === "tool") {
        if (S.held && S.held === id) { S.held = null; S.pegA = null; render(); return; }
        if (S.held && S.held !== "ticket") { S.held = null; S.pegA = null; }
        return pickTool(id);
      }
      if (kind === "tractor") { if (sid !== "plough") return wrong("Not yet", "The land is prepared after the design is chosen."); S.held = "tractor"; render(); return; }
      if (kind === "plough") return plough(id);
      if (kind === "corner") return corner(id);
      if (kind === "sq") return squareCorner(id);
      if (kind === "peg") return peg(id);
      if (kind === "plot") return plot(+id);
      if (kind === "field" || kind === "wet" || kind === "mound") return onField(kind);
    }

    var lastPt = null;
    function onField(what) {
      var sid = st().id;
      if (sid === "plough" && S.held !== "tractor") return wrong("Use the tractor", "Click the tractor to start preparing the land.");
      if (sid === "layout" && S.held === "tape") return wrong("Run the tape between the corner pegs", "Click the two front corner pegs (highlighted) to lay the base line.");
      if (sid === "random") return wrong("Use the plots", "Put the stake in the outlined plot.");
    }

    function plough(dir) {
      if (dir === "down") { S.held = null; return wrong("Ploughing up and down the slope", "Furrows running downhill carry water and topsoil down the field, so soil depth and moisture become uneven from top to bottom. Plough across the slope, along the contour."); }
      commit(); S.held = null; S.ploughing = true; var t = 0;
      var tick = function () { t += 0.025; S.ploughed = Math.min(1, t); var row = Math.floor(t * 10), dir2 = row % 2 ? -1 : 1, fu = ((t * 10) % 1), u = dir2 > 0 ? fu : 1 - fu, p = P(u, Math.min(1, t)), d = depth(Math.min(1, t));
        S.tx = p[0]; S.ty = p[1] - 6; S.ts = 0.42 * d * 1.4; render();
        if (t < 1) setTimeout(tick, 45); else { S.ploughing = false; say("good", "Land ploughed and harrowed across the slope", "Furrows follow the contour and hold water evenly. Next, lay out the plots."); next(); render(); } };
      tick();
    }
    function corner(id) {
      if (S.held !== "tape") return wrong("Pick up the tape measure", "The base line is measured with the tape between the two front corner pegs.");
      if (!S.pegA) { S.pegA = id; say("good", "Tape hooked on the " + (id === "FL" ? "left" : "right") + " corner peg", "Now click the other front corner peg."); render(); return; }
      if (S.pegA === id) return;
      commit(); S.baseline = true; S.pegA = null; say("good", "Base line laid: 30.25 m", "7 plots of 3.75 m plus 6 gaps of 0.5 m. Now square the left corner with the 3-4-5 method."); render();
    }
    function squareCorner(id) {
      if (S.held !== "tape") return wrong("Pick up the tape measure", "Use the tape to check the diagonal.");
      if (id !== "b") return wrong("The corner is not square", "With 3 m along the base and 4 m up the side, the diagonal must read exactly 5 m (3² + 4² = 5²). This position reads " + (id === "a" ? "4.62 m: the angle is less than 90°." : "5.41 m: the angle is more than 90°."));
      commit(); S.square = true; S.held = null; say("good", "Corner squared: diagonal 5.00 m", "The side line is at 90° to the base line. Now peg every plot corner."); render();
    }
    function peg(id) {
      if (S.held !== "reel") return wrong("Pick up the string reel", "Blocks are marked with string stretched between two pegs.");
      if (!S.pegA) { S.pegA = id; render(); return; }
      var a = S.pegA, b = id; S.pegA = null; if (a === b) { render(); return; }
      var pair = [a[0], b[0]].sort().join(""), na = +a.slice(1), nb2 = +b.slice(1);
      if (pair === "BT" && na === nb2) return wrong("This string runs down the slope", "A block between these pegs would run from the dry top of the field to the wet bottom, so its plots would differ. Blocks must group similar plots: run the string across the slope, from a left peg to the matching right peg.");
      if (pair !== "LR" || na !== nb2) return wrong("The string must run straight", "Stretch the string between a peg and the matching peg on the other side, along an alley.");
      var v = grid(S.reps).alleys[na - 1]; if (S.strings.indexOf(v) >= 0) { render(); return; }
      commit(); S.strings.push(v);
      if (S.strings.length === S.reps - 1) { say("good", S.reps + " blocks marked across the slope", "Each block is one row of 7 plots at the same height on the slope."); S.held = null; next(); }
      else say("good", "String stretched", (S.reps - 1 - S.strings.length) + " more to go.");
      render();
    }
    function plot(i) {
      var sid = st().id;
      if (sid === "layout") return wrong(S.held === "reel" ? "Use the pegs at the edges" : "Not yet", S.held === "reel" ? "Stretch the string between the blue-flagged pegs at the field edges, along the alleys." : "Plots are labelled after randomisation.");
      if (sid !== "random") return;
      if (S.held !== "ticket") return wrong("Draw a ticket first", "Click the hat to draw the next ticket; chance decides which entry goes here.");
      var n = Object.keys(S.labels).length;
      if (S.labels[i]) return wrong("This plot already has a stake", "Each plot gets one entry. Use the outlined plot.");
      if (Math.floor(i / 7) !== Math.floor(n / 7)) return wrong(S.design === "rcbd" ? "Wrong block" : "Work row by row", S.design === "rcbd" ? "Tickets from this hat belong to block 1. Each block must hold every entry once, so finish block 1 first." : "Fill the plots in order, row by row, so the draw alone decides the layout.");
      if (i !== n) return wrong("Work from left to right", "Put each stake in the next plot in order. If you choose the plot, you, not chance, decide which entry gets which soil.");
      commit(); S.labels[i] = S.ticket; S.ticket = null; S.held = null; S.next = -1;
      if (n + 1 === 7) say("good", (S.design === "rcbd" ? "Block 1" : "Row 1") + " is labelled", S.design === "rcbd" ? "Every entry appears once, in random order. The other blocks get their own draw." : "Continue with the remaining plots.");
      render();
    }
    function autoRandom() {
      commit(); var n = Object.keys(S.labels).length, total = 7 * S.reps;
      var tick = function () {
        if (n >= total) { say("good", "All " + total + " plots labelled", S.design === "rcbd" ? "Each block has its own random order." : "All plots were randomised together."); next(); render(); return; }
        S.labels[n] = S.design === "crd" ? world.crd[n] : world.hats[Math.floor(n / 7)][n % 7]; n++; render(); setTimeout(tick, 70);
      };
      tick();
    }

    // ================================================================= pointer
    var down = null;
    function hitAt(x, y) { var e = document.elementFromPoint(x, y); while (e && e !== svg && e.getAttribute) { var h = e.getAttribute("data-hit"); if (h) return h; e = e.parentNode; } return null; }
    function svgPt(evt) { var p = svg.createSVGPoint(); p.x = evt.clientX; p.y = evt.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
    function toUV(x, y) { // invert the projection
      var lo = 0, hi = 1; for (var k = 0; k < 30; k++) { var m = (lo + hi) / 2; if (P(0, m)[1] < y) lo = m; else hi = m; }
      var v = (lo + hi) / 2, a = P(0, v)[0], b = P(1, v)[0]; return [(x - a) / (b - a), v];
    }
    function ghost(evt) {
      if (fake) { var rb = scene.getBoundingClientRect(); fake.style.left = (evt.clientX - rb.left) + "px"; fake.style.top = (evt.clientY - rb.top) + "px"; }
      if (!S.held || S.held === "tractor") { gGhost.innerHTML = ""; return; }
      var p = svgPt(evt), extra = "";
      if (S.held === "reel" && S.pegA) { var el2 = svg.querySelector("[data-hit='peg:" + S.pegA + "']"); if (el2) { var bb = el2.getBBox(), m = el2.getCTM(), q = svg.createSVGPoint(); q.x = 0; q.y = -10; q = q.matrixTransform(m);
        extra = "<line x1='" + q.x + "' y1='" + q.y + "' x2='" + p.x + "' y2='" + p.y + "' stroke='#fff' stroke-width='2' stroke-dasharray='6 4'/>"; } }
      if (S.held === "tape" && S.pegA) { var c = P(S.pegA === "FL" ? U0 : U1, V1 + 0.035); extra = "<line x1='" + c[0] + "' y1='" + c[1] + "' x2='" + p.x + "' y2='" + p.y + "' stroke='#F7D046' stroke-width='3'/>"; }
      gGhost.innerHTML = extra + "<g transform='translate(" + (p.x + 26) + "," + (p.y + 40) + ") scale(0.85)' opacity='0.96' filter='url(#ts-shadow)'>" + toolArt(S.held) + "</g>";
    }
    scene.addEventListener("pointermove", ghost);
    scene.addEventListener("pointerdown", function (e) { if (e.target.closest && e.target.closest(".ts-toast,.ts-ctrl,.ts-overlay")) return; var p = svgPt(e); lastPt = toUV(p.x, p.y); down = { x: e.clientX, y: e.clientY, hit: hitAt(e.clientX, e.clientY) }; ghost(e); });
    scene.addEventListener("pointerup", function (e) {
      if (!down) return; var moved = Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y) > 12, start = down.hit; down = null;
      if (S.ploughing) return;
      act(start);
      if (moved && S.held) { var p = svgPt(e); lastPt = toUV(p.x, p.y); var end = hitAt(e.clientX, e.clientY); if (end && end !== start) act(end); }
      ghost(e);
    });

    // ================================================================= start screen
    function start() {
      overlay.innerHTML = "<div class='ts-modal ts-start'><div class='ts-kicker'>BreedLab simulation</div><h2>From question to field map</h2>" +
        "<p>You are the breeder in charge of a maize variety trial at Nyankpala. The field has been chosen for you. State the question, choose the design and the number of replicates, then prepare, lay out, randomise and label the plots. Use the tools on the bench; the notebook on the right guides you.</p>" +
        "<h4>Choose your level</h4><div class='ts-levels'><button class='ts-level sel' data-l='guided'><b>Guided</b><span>Targets are highlighted and every step is spelled out.</span></button>" +
        "<button class='ts-level' data-l='own'><b>On my own</b><span>No highlights. Mistakes are still caught and explained.</span></button></div>" +
        "<div class='ts-modal-foot'><button class='ts-btn' id='ts-start'>▶ Start</button></div></div>";
      overlay.className = "ts-overlay show";
      overlay.querySelectorAll(".ts-level").forEach(function (b) { b.onclick = function () { S.level = b.getAttribute("data-l"); overlay.querySelectorAll(".ts-level").forEach(function (x) { x.classList.toggle("sel", x === b); }); }; });
      overlay.querySelector("#ts-start").onclick = function () { S.started = true; overlay.className = "ts-overlay"; stageStart = clone(S); render(); };
    }

    render(); start();
    return { state: function () { return S; }, world: world, P: P, grid: function () { return grid(S.reps); } };
  }

  window.BreedTrialSim = { mount: mount };
})();
