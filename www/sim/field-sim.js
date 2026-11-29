/* BreedLab field simulation: lay out, randomise, sow, grow and harvest a randomised complete
 * block trial with real field tools. Every action is checked as it happens; a wrong action is
 * stopped and explained. Original artwork and code. Copyright (c) 2026 Benjamin Narh-Madey.
 *
 * Usage: BreedSim.mount(element, { seed, onComplete(record) })
 */
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var VAR = ["A", "B", "C", "D", "E", "F"];
  var VCOL = { A: "#E9C46A", B: "#E76F51", C: "#8AB17D", D: "#5B8DB8", E: "#B392AC", F: "#F4A261" };
  var ROWS = 4, COLS = 6, FX = 150, FY = 60, PW = 100, PH = 90;
  var AREA_M2 = 7.5, BAG_KG = 0.12;

  // ---------- small helpers ----------
  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gauss(r) { var u = 1 - r(), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function shuffle(a, r) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function el(tag, attrs, parent) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  function txt(parent, x, y, s, attrs) { var t = el("text", Object.assign({ x: x, y: y }, attrs || {}), parent); t.textContent = s; return t; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function plotXY(i) { var r = Math.floor(i / COLS), c = i % COLS; return { r: r, c: c, x: FX + c * PW, y: FY + r * PH }; }

  // ---------- the field and the truth behind it ----------
  function makeWorld(seed) {
    var r = rng(seed), soil = [], eff = {}, i;
    var bump = [gauss(r), gauss(r), gauss(r)];
    for (i = 0; i < ROWS * COLS; i++) {
      var p = plotXY(i);
      soil.push(0.95 * (p.r / (ROWS - 1) - 0.5) + 0.12 * Math.sin(p.c * 1.3 + bump[0]) + 0.1 * bump[1] * (p.c === 5 && p.r === 3 ? 1 : 0) + 0.08 * gauss(r));
    }
    var e = VAR.map(function () { return 0.18 * gauss(r); }); e[Math.floor(r() * 6)] += 0.45;
    var m = e.reduce(function (s, v) { return s + v; }, 0) / 6;
    VAR.forEach(function (v, k) { eff[v] = e[k] - m; });
    return { seed: seed, soil: soil, eff: eff, noise: soil.map(function () { return 0.22 * gauss(r); }),
      moist: soil.map(function () { return 17 + 5 * r(); }), hats: [0, 1, 2, 3].map(function () { return shuffle(VAR, r); }) };
  }

  // ---------- protocol ----------
  var STEPS = [
    { id: "blocks", title: "Mark the blocks", subs: ["Pick up the string reel from the tool bench.",
      "Stretch string between two matching pegs, across the slope.", "Make three strings, so the field has four blocks of six plots."] },
    { id: "sow", title: "Randomise and sow", subs: ["Click the hat to draw a seed packet for block 1.",
      "Sow the packet in the next empty plot of block 1, working from left to right.", "Draw and sow until block 1 holds all six varieties.",
      "Sow blocks 2 to 4 the same way."] },
    { id: "season", title: "Grow the crop", subs: ["Press “Run the season” and watch the crop grow."] },
    { id: "harvest", title: "Harvest and weigh", subs: ["Pick up the sickle and harvest the marked plot.",
      "Put an empty bag on the scale and press TARE.", "Put the harvested bag on the scale.",
      "Measure grain moisture with the moisture meter.", "Write the weight and moisture in the field book.",
      "Harvest, weigh and record the next marked plot.", "Harvest the remaining plots."] },
    { id: "done", title: "Your field book", subs: ["Check your field book, then send the data to the analysis."] }
  ];

  function freshState(world) {
    return { step: 0, held: null, pegA: null, strings: [], drawn: null, block: 0, sown: {}, drawnCount: [0, 0, 0, 0],
      grown: 0, harvestOrder: [0, 1], hIdx: 0, cut: {}, bagOnPlot: null, scale: { bag: null, tared: false }, moisture: null,
      book: {}, mistakes: 0, auto: false };
  }

  // ---------- mount ----------
  function mount(root, opts) {
    opts = opts || {};
    var world = makeWorld(opts.seed || 12345);
    var S = freshState(world), history = [], stepStart = clone(S);
    root.innerHTML = "";
    root.classList.add("fs-root");
    var scene = document.createElement("div"); scene.className = "fs-scene"; root.appendChild(scene);
    var svg = el("svg", { viewBox: "0 0 900 640", preserveAspectRatio: "xMidYMid meet", role: "img", "aria-label": "Field station" }, scene);
    var defs = el("defs", {}, svg);
    var g = el("g", {}, svg), ghost = el("g", { "pointer-events": "none" }, svg);
    var toast = document.createElement("div"); toast.className = "fs-toast"; scene.appendChild(toast);
    var ctrl = document.createElement("div"); ctrl.className = "fs-ctrl"; scene.appendChild(ctrl);
    var hint = document.createElement("div"); hint.className = "fs-hint"; scene.appendChild(hint);
    var bRestart = button(ctrl, "Restart step", function () { S = clone(stepStart); history = []; render(); });
    var bUndo = button(ctrl, "Undo", function () { if (history.length) { S = history.pop(); render(); } });
    var nb = document.createElement("div"); nb.className = "fs-nb"; root.appendChild(nb);
    var fake = null, draft = { w: "", m: "" };
    if (opts.demoCursor) { fake = document.createElement("div"); fake.className = "fs-fakecursor"; scene.appendChild(fake); }

    // gradients and patterns
    var lg = el("linearGradient", { id: "fs-slope", x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el("stop", { offset: "0%", "stop-color": "#D8B98A" }, lg); el("stop", { offset: "100%", "stop-color": "#8C6239" }, lg);
    var pat = el("pattern", { id: "fs-grass", width: 18, height: 18, patternUnits: "userSpaceOnUse" }, defs);
    el("rect", { width: 18, height: 18, fill: "#6E9A4E" }, pat);
    el("path", { d: "M3 14 l2 -6 M9 16 l1 -7 M14 13 l-1 -6", stroke: "#5D8A41", "stroke-width": 1.2 }, pat);
    var wood = el("linearGradient", { id: "fs-wood", x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el("stop", { offset: "0%", "stop-color": "#A8743F" }, wood); el("stop", { offset: "100%", "stop-color": "#7A5128" }, wood);

    function button(parent, label, fn, cls) { var b = document.createElement("button"); b.type = "button"; b.textContent = label;
      if (cls) b.className = cls; b.addEventListener("click", fn); parent.appendChild(b); return b; }

    // ---------- feedback ----------
    var toastTimer = null;
    function say(kind, title, body) {
      toast.className = "fs-toast show" + (kind === "good" ? " good" : "");
      toast.innerHTML = "<span class='x'>×</span><b></b><span></span>";
      toast.querySelector("b").textContent = title; toast.querySelector("span:last-child").textContent = body;
      toast.querySelector(".x").onclick = function () { toast.className = "fs-toast"; };
      clearTimeout(toastTimer); toastTimer = setTimeout(function () { toast.className = "fs-toast"; }, kind === "good" ? 3500 : 7000);
    }
    function wrong(title, body) { S.mistakes++; say("bad", title, body); render(); }
    function commit() { history.push(clone(S)); if (history.length > 60) history.shift(); }
    function nextStep() { S.step++; S.held = null; stepStart = clone(S); history = []; }

    // ---------- current sub-step (index into STEPS[step].subs) ----------
    function subIndex() {
      var st = STEPS[S.step].id;
      if (st === "blocks") return S.held !== "reel" && !S.strings.length ? 0 : (S.strings.length < 1 ? 1 : 2);
      if (st === "sow") { if (S.block > 0) return 3; return S.drawn ? 1 : (S.drawnCount[0] ? 2 : 0); }
      if (st === "season") return 0;
      if (st === "harvest") {
        if (S.hIdx >= 2) return 6;
        var p = S.harvestOrder[S.hIdx], base = 0;
        if (!S.cut[p]) return S.hIdx === 1 ? 5 : 0;
        if (!S.scale.tared) return S.hIdx === 1 ? 5 : 1;
        if (S.scale.bag !== "full") return S.hIdx === 1 ? 5 : 2;
        if (S.moisture === null) return S.hIdx === 1 ? 5 : 3;
        return S.hIdx === 1 ? 5 : 4;
      }
      return 0;
    }

    // ---------- truth ----------
    function yield15(i) { return 4.2 + world.eff[S.sown[i]] + world.soil[i] + world.noise[i]; } // t/ha at 15% moisture
    function fieldKg(i) { var w15 = yield15(i) * AREA_M2 / 10; return Math.round(w15 * 85 / (100 - world.moist[i]) * 100) / 100; }
    function moistureOf(i) { return Math.round(world.moist[i] * 10) / 10; }
    function adjYield(kg, m) { return Math.round(kg * (100 - m) / 85 * 10 / AREA_M2 * 100) / 100; }
    function blockOf(i) { return Math.floor(i / COLS); }

    // ---------- drawing ----------
    function render() {
      while (g.firstChild) g.removeChild(g.firstChild);
      el("rect", { x: 0, y: 0, width: 900, height: 640, fill: "url(#fs-grass)" }, g);
      // tree and its shade (top left), path, wet corner
      el("ellipse", { cx: 70, cy: 70, rx: 58, ry: 40, fill: "#3F6A33", opacity: 0.5 }, g);
      el("circle", { cx: 62, cy: 58, r: 38, fill: "#2F5A2A" }, g); el("circle", { cx: 84, cy: 72, r: 26, fill: "#3A6B30" }, g);
      txt(g, 62, 118, "shade tree", { "font-size": 11, fill: "#F3F0E2", "text-anchor": "middle" });
      // field
      el("rect", { x: FX - 6, y: FY - 6, width: COLS * PW + 12, height: ROWS * PH + 12, rx: 6, fill: "#5B3E22" }, g);
      el("rect", { x: FX, y: FY, width: COLS * PW, height: ROWS * PH, fill: "url(#fs-slope)" }, g);
      el("ellipse", { cx: FX + 5.4 * PW, cy: FY + 3.55 * PH, rx: 70, ry: 34, fill: "#5E4227", opacity: 0.55 }, g);
      txt(g, FX + 5.4 * PW, FY + 3.6 * PH + 4, "wet patch", { "font-size": 11, fill: "#F3E6CF", "text-anchor": "middle" });
      for (var k = 1; k <= 7; k++) {
        var yy = FY + k * ROWS * PH / 8;
        el("path", { d: "M" + FX + " " + yy + " q 150 " + (k % 2 ? 8 : -8) + " 300 0 t 300 0", fill: "none", stroke: "#6B4A2A", "stroke-width": 0.8, "stroke-dasharray": "5 6", opacity: 0.55 }, g);
      }
      // plots
      for (var i = 0; i < ROWS * COLS; i++) drawPlot(i);
      // plot grid (surveyed) and corner marks
      for (var c = 1; c < COLS; c++) el("line", { x1: FX + c * PW, y1: FY, x2: FX + c * PW, y2: FY + ROWS * PH, stroke: "#F3E6CF", "stroke-width": 1, "stroke-dasharray": "2 6", opacity: 0.7, "pointer-events": "none" }, g);
      for (var r = 1; r < ROWS; r++) el("line", { x1: FX, y1: FY + r * PH, x2: FX + COLS * PW, y2: FY + r * PH, stroke: "#F3E6CF", "stroke-width": 1, "stroke-dasharray": "2 6", opacity: 0.7, "pointer-events": "none" }, g);
      // strings
      S.strings.forEach(function (b) { var y = FY + b * PH;
        el("line", { x1: FX - 14, y1: y, x2: FX + COLS * PW + 14, y2: y, stroke: "#FFFFFF", "stroke-width": 3, "pointer-events": "none" }, g); });
      if (S.strings.length === 3) for (var bb = 0; bb < 4; bb++) {
        el("rect", { x: FX + COLS * PW + 20, y: FY + bb * PH + PH / 2 - 11, width: 58, height: 22, rx: 4, fill: "#1F3327" }, g);
        txt(g, FX + COLS * PW + 49, FY + bb * PH + PH / 2 + 4, "Block " + (bb + 1), { "font-size": 12, fill: "#fff", "text-anchor": "middle", "font-weight": 700 });
      }
      // downhill arrow
      el("line", { x1: 120, y1: FY + 40, x2: 120, y2: FY + ROWS * PH - 10, stroke: "#F6EFC4", "stroke-width": 3 }, g);
      el("path", { d: "M112 " + (FY + ROWS * PH - 18) + " L120 " + (FY + ROWS * PH - 2) + " L128 " + (FY + ROWS * PH - 18) + " Z", fill: "#F6EFC4" }, g);
      txt(g, 106, FY + ROWS * PH / 2 + 30, "downhill (3% slope)", { "font-size": 12, fill: "#F6EFC4", transform: "rotate(-90 106 " + (FY + ROWS * PH / 2 + 30) + ")", "text-anchor": "middle" });
      // pegs
      for (var b = 1; b < ROWS; b++) { peg(FX - 18, FY + b * PH, "L" + b); peg(FX + COLS * PW + 8, FY + b * PH, "R" + b); }
      for (var cc = 1; cc < COLS; cc++) { peg(FX + cc * PW - 5, FY - 22, "T" + cc); peg(FX + cc * PW - 5, FY + ROWS * PH + 8, "B" + cc); }
      bench();
      renderNotebook();
      hint.textContent = S.held ? "Holding: " + toolName(S.held) + ". Click where to use it, or click the bench to put it back." : "Click a tool on the bench to pick it up.";
      bUndo.disabled = !history.length;
    }

    function drawPlot(i) {
      var p = plotXY(i), gp = el("g", { "data-hit": "plot:" + i, style: "cursor:pointer" }, g);
      el("rect", { x: p.x + 4, y: p.y + 4, width: PW - 8, height: PH - 8, rx: 3, fill: "transparent" }, gp);
      var v = S.sown[i];
      if (v && S.grown > 0 && !S.cut[i]) {
        var h = Math.max(0.12, Math.min(1.15, S.grown * (0.4 + 0.6 * (yield15(i) - 3.0) / 2.2)));
        for (var rr = 0; rr < 4; rr++) for (var k = 0; k < 6; k++) {
          var cx = p.x + 14 + k * 14.5, cy = p.y + 18 + rr * 18;
          el("path", { d: "M" + cx + " " + (cy + 7) + " l-" + (5 * h) + " -" + (9 * h) + " M" + cx + " " + (cy + 7) + " l" + (5 * h) + " -" + (10 * h) + " M" + cx + " " + (cy + 7) + " l0 -" + (13 * h),
            stroke: S.grown >= 1 ? "#C2A23A" : (S.grown > 0.6 ? "#4F8A2E" : "#3E8E3A"), "stroke-width": 2.2, "stroke-linecap": "round", "pointer-events": "none" }, gp);
        }
      } else if (S.cut[i]) {
        for (var s = 0; s < 18; s++) el("line", { x1: p.x + 12 + (s % 6) * 15, y1: p.y + 22 + Math.floor(s / 6) * 22, x2: p.x + 12 + (s % 6) * 15, y2: p.y + 17 + Math.floor(s / 6) * 22, stroke: "#C9B37A", "stroke-width": 2, "pointer-events": "none" }, gp);
      } else if (v) {
        for (var q = 0; q < 4; q++) el("line", { x1: p.x + 12, y1: p.y + 20 + q * 17, x2: p.x + PW - 12, y2: p.y + 20 + q * 17, stroke: "#5A3B1F", "stroke-width": 1.5, "stroke-dasharray": "3 5", "pointer-events": "none" }, gp);
      }
      if (v) { // plot label on a stick
        el("line", { x1: p.x + 10, y1: p.y + 12, x2: p.x + 10, y2: p.y + 30, stroke: "#6B4A2A", "stroke-width": 2, "pointer-events": "none" }, gp);
        el("rect", { x: p.x + 4, y: p.y + 4, width: 30, height: 15, rx: 2, fill: VCOL[v], stroke: "#3A2A18", "stroke-width": 0.8, "pointer-events": "none" }, gp);
        txt(gp, p.x + 19, p.y + 15, v + (i + 1 < 10 ? " " : "") , { "font-size": 10, "font-weight": 700, "text-anchor": "middle", fill: "#1F2A24", "pointer-events": "none" });
      }
      var marked = (STEPS[S.step].id === "sow" && S.block === 0 && blockOf(i) === 0 && !S.sown[i] && i === nextEmpty(0) && S.drawn) ||
        (STEPS[S.step].id === "harvest" && S.hIdx < 2 && S.harvestOrder[S.hIdx] === i);
      if (marked) el("rect", { x: p.x + 3, y: p.y + 3, width: PW - 6, height: PH - 6, rx: 4, fill: "none", stroke: "#F6C96B", "stroke-width": 3, "stroke-dasharray": "8 4", "pointer-events": "none" }, gp);
      if (S.bagOnPlot === i) drawBag(gp, p.x + PW / 2 - 14, p.y + PH / 2 - 6, true, "bag:plot");
      txt(gp, p.x + PW - 8, p.y + PH - 8, "" + (i + 1), { "font-size": 10, fill: "#F3E6CF", "text-anchor": "end", "pointer-events": "none" });
    }

    function peg(x, y, id) {
      var gp = el("g", { "data-hit": "peg:" + id, style: "cursor:pointer" }, g);
      el("rect", { x: x - 6, y: y - 10, width: 22, height: 22, fill: "transparent" }, gp);
      var on = S.pegA === id;
      el("rect", { x: x, y: y - 6, width: 10, height: 12, rx: 2, fill: on ? "#F6C96B" : "#C68B4E", stroke: "#4A2F16", "stroke-width": 1.2 }, gp);
      el("circle", { cx: x + 5, cy: y, r: 2, fill: "#4A2F16" }, gp);
    }

    // ---------- tool bench ----------
    var TOOLS = [
      { id: "reel", name: "String reel", x: 30 }, { id: "hat", name: "Hat (draw seed)", x: 130 },
      { id: "crate", name: "Seed crate", x: 235 }, { id: "sickle", name: "Sickle", x: 330 },
      { id: "bags", name: "Empty bags", x: 425 }, { id: "meter", name: "Moisture meter", x: 525 },
      { id: "scale", name: "Weighing scale", x: 650 }
    ];
    function toolName(id) { var t = TOOLS.filter(function (t) { return t.id === id; })[0]; return t ? t.name : id === "fullbag" ? "Harvested bag" : id === "emptybag" ? "Empty bag" : id; }

    function bench() {
      el("rect", { x: 0, y: 462, width: 900, height: 178, fill: "#2A4733" }, g);
      el("rect", { x: 20, y: 560, width: 860, height: 18, rx: 3, fill: "url(#fs-wood)" }, g);
      el("rect", { x: 40, y: 578, width: 14, height: 50, fill: "#6A4522" }, g); el("rect", { x: 846, y: 578, width: 14, height: 50, fill: "#6A4522" }, g);
      TOOLS.forEach(function (t) {
        var gp = el("g", { "data-hit": "tool:" + t.id, style: "cursor:pointer" }, g);
        el("rect", { x: t.x - 8, y: 478, width: t.id === "scale" ? 170 : 86, height: 84, fill: "transparent" }, gp);
        var empty = S.held === t.id && t.id !== "scale" && t.id !== "bags" && t.id !== "crate";
        if (!empty) drawTool(gp, t.id, t.x, 500);
        else el("rect", { x: t.x + 6, y: 528, width: 56, height: 30, rx: 4, fill: "none", stroke: "#9FB8A5", "stroke-dasharray": "4 4" }, gp);
        var w = t.name.length * 6.1 + 12, lx = t.x + (t.id === "scale" ? 77 : 35);
        el("rect", { x: lx - w / 2, y: 470, width: w, height: 17, rx: 3, fill: "#1A2B21", stroke: "#3E5C48" }, gp);
        txt(gp, lx, 482, t.name, { "font-size": 10.5, fill: "#E8F0E9", "text-anchor": "middle" });
      });
    }

    function drawTool(p, id, x, y) {
      if (id === "reel") {
        el("ellipse", { cx: x + 34, cy: y + 38, rx: 26, ry: 20, fill: "#E9E3D2", stroke: "#6B5B3E", "stroke-width": 2 }, p);
        for (var k = 0; k < 5; k++) el("ellipse", { cx: x + 34, cy: y + 38, rx: 22 - k * 3.5, ry: 16 - k * 2.6, fill: "none", stroke: "#C9C0A8" }, p);
        el("rect", { x: x + 30, y: y + 8, width: 8, height: 14, fill: "#8A5A2B" }, p);
      } else if (id === "hat") {
        el("ellipse", { cx: x + 35, cy: y + 48, rx: 36, ry: 11, fill: "#D9B45A", stroke: "#8A6A22", "stroke-width": 1.5 }, p);
        el("path", { d: "M" + (x + 14) + " " + (y + 47) + " Q " + (x + 16) + " " + (y + 14) + " " + (x + 35) + " " + (y + 13) + " Q " + (x + 54) + " " + (y + 14) + " " + (x + 56) + " " + (y + 47) + " Z", fill: "#E6C46E", stroke: "#8A6A22", "stroke-width": 1.5 }, p);
        el("rect", { x: x + 16, y: y + 36, width: 39, height: 6, fill: "#8A3B2B" }, p);
        if (STEPS[S.step].id === "sow" && S.block < 4) txt(p, x + 35, y + 72, (6 - S.drawnCount[Math.min(S.block, 3)]) + " packets left", { "font-size": 9.5, fill: "#F6EFC4", "text-anchor": "middle" });
      } else if (id === "crate") {
        el("rect", { x: x + 2, y: y + 20, width: 66, height: 40, rx: 3, fill: "#B07A45", stroke: "#5E3D1C", "stroke-width": 1.5 }, p);
        VAR.forEach(function (v, k) { packet(p, x + 6 + k * 10, y + 8, v, 0.55); });
      } else if (id === "sickle") {
        el("path", { d: "M" + (x + 20) + " " + (y + 60) + " l10 -14", stroke: "#6B4A2A", "stroke-width": 7, "stroke-linecap": "round" }, p);
        el("path", { d: "M" + (x + 30) + " " + (y + 46) + " C " + (x + 30) + " " + (y + 6) + " " + (x + 74) + " " + (y + 8) + " " + (x + 66) + " " + (y + 34) + " C " + (x + 62) + " " + (y + 18) + " " + (x + 40) + " " + (y + 18) + " " + (x + 34) + " " + (y + 46) + " Z", fill: "#C8CED3", stroke: "#5E666C", "stroke-width": 1.2 }, p);
      } else if (id === "bags") {
        for (var b = 0; b < 3; b++) drawBag(p, x + 6 + b * 6, y + 18 - b * 4, false);
      } else if (id === "meter") {
        el("rect", { x: x + 12, y: y + 10, width: 34, height: 50, rx: 6, fill: "#F2C230", stroke: "#7A5F0D", "stroke-width": 1.5 }, p);
        el("rect", { x: x + 17, y: y + 16, width: 24, height: 13, rx: 2, fill: "#BFD8B8" }, p);
        txt(p, x + 29, y + 26, S.moisture !== null && S.held !== "meter" ? S.moisture.toFixed(1) : "--.-", { "font-size": 8.5, "font-family": "monospace", "text-anchor": "middle", fill: "#1F2A24" }, p);
        el("rect", { x: x + 25, y: y + 60, width: 8, height: 14, fill: "#5E666C" }, p);
      } else if (id === "scale") scaleArt(p, x, y);
    }

    function packet(p, x, y, v, s) {
      s = s || 1;
      el("rect", { x: x, y: y, width: 18 * s * 1.6, height: 26 * s * 1.6, rx: 2, fill: "#F3EBD8", stroke: "#7A6A4A", "stroke-width": 1 }, p);
      el("rect", { x: x, y: y + 8 * s * 1.6, width: 18 * s * 1.6, height: 9 * s * 1.6, fill: VCOL[v] }, p);
      txt(p, x + 9 * s * 1.6, y + 15.5 * s * 1.6, v, { "font-size": 9 * s * 1.6, "font-weight": 700, "text-anchor": "middle", fill: "#1F2A24" });
    }

    function drawBag(p, x, y, full, hit) {
      var gp = hit ? el("g", { "data-hit": hit, style: "cursor:pointer" }, p) : p;
      el("path", { d: "M" + x + " " + (y + 6) + " Q " + (x + 14) + " " + (y - 2) + " " + (x + 28) + " " + (y + 6) + " L " + (x + 32) + " " + (y + (full ? 42 : 38)) + " Q " + (x + 14) + " " + (y + (full ? 50 : 42)) + " " + (x - 4) + " " + (y + (full ? 42 : 38)) + " Z",
        fill: full ? "#C9A36A" : "#E2CDA4", stroke: "#6B4A2A", "stroke-width": 1.4 }, gp);
      for (var k = 1; k < 4; k++) el("line", { x1: x + k * 7, y1: y + 8, x2: x + k * 7 + 1, y2: y + 36, stroke: "#A88758", "stroke-width": 0.8 }, gp);
      if (full) txt(gp, x + 14, y + 30, "grain", { "font-size": 8, "text-anchor": "middle", fill: "#4A2F16" });
    }

    function scaleArt(p, x, y) {
      el("rect", { x: x + 4, y: y + 40, width: 150, height: 22, rx: 4, fill: "#5E666C", stroke: "#2B3034", "stroke-width": 1.5 }, p);
      el("rect", { x: x + 10, y: y + 32, width: 138, height: 10, rx: 3, fill: "#AEB6BB", stroke: "#2B3034" }, p);
      el("rect", { x: x + 98, y: y + 4, width: 58, height: 32, rx: 4, fill: "#2B3034" }, p);
      el("rect", { x: x + 102, y: y + 8, width: 50, height: 14, rx: 2, fill: "#BFD8B8" }, p);
      var shown = scaleReading();
      txt(p, x + 149, y + 19, shown, { "font-size": 10, "font-family": "monospace", "text-anchor": "end", fill: "#1F2A24" });
      var tg = el("g", { "data-hit": "tare", style: "cursor:pointer" }, p);
      el("rect", { x: x + 104, y: y + 24, width: 46, height: 10, rx: 3, fill: "#B03A2E" }, tg);
      txt(tg, x + 127, y + 32, "TARE", { "font-size": 8, "font-weight": 700, fill: "#fff", "text-anchor": "middle" });
      if (S.scale.bag) drawBag(p, x + 40, y - 6, S.scale.bag === "full", "bag:scale");
    }

    function scaleReading() {
      var cur = S.harvestOrder[S.hIdx];
      var load = S.scale.bag === "empty" ? BAG_KG : S.scale.bag === "full" ? BAG_KG + fieldKg(cur) : 0;
      var r = load - (S.scale.tared ? BAG_KG : 0);
      return (Math.round(r * 100) / 100).toFixed(2) + " kg";
    }

    // ---------- notebook ----------
    function renderNotebook() {
      var st = STEPS[S.step], si = subIndex();
      var html = "<div class='fs-nb-head'><small>Field notebook</small><b>RCBD trial: six maize varieties, Nyankpala</b></div>" +
        "<div class='fs-nb-prog'><div class='fs-nb-bar'><i style='width:" + Math.round(100 * S.step / (STEPS.length - 1)) + "%'></i></div>" + (S.step + 1) + "/" + STEPS.length + "</div>" +
        "<div class='fs-nb-title'>" + (S.step + 1) + ". " + st.title + "</div><div class='fs-nb-body'>";
      st.subs.forEach(function (s, k) {
        var cls = k < si ? "done" : (k === si ? "now" : "");
        if (st.id === "done") cls = "now";
        html += "<div class='fs-sub " + cls + "'><div class='k'><span>" + String.fromCharCode(97 + k) + "</span></div><div>" + s + "</div></div>";
      });
      if (st.id === "harvest" || st.id === "done") html += bookTable();
      html += "</div><div class='fs-nb-foot'></div>";
      nb.innerHTML = html;
      var foot = nb.querySelector(".fs-nb-foot");
      if (st.id === "sow" && S.block >= 1 && S.block < 4) button(foot, "Draw and sow blocks 2 to 4", autoSow, "fs-btn");
      if (st.id === "season") button(foot, "Run the season", runSeason, "fs-btn");
      if (st.id === "harvest" && S.hIdx < 2 && S.scale.bag === "full") {
        var rec = document.createElement("div"); rec.className = "fs-rec";
        rec.innerHTML = "<label>Grain weight (kg)<input id='fs-w' inputmode='decimal'></label><label>Moisture (%)<input id='fs-m' inputmode='decimal'></label>";
        foot.appendChild(rec); button(foot, "Record in the field book", record, "fs-btn");
        var iw = rec.querySelector("#fs-w"), im = rec.querySelector("#fs-m");
        iw.value = draft.w; im.value = draft.m;
        iw.addEventListener("input", function () { draft.w = iw.value; }); im.addEventListener("input", function () { draft.m = im.value; });
      }
      if (st.id === "harvest" && S.hIdx >= 2) button(foot, "Harvest the remaining plots", autoHarvest, "fs-btn");
      if (st.id === "done") {
        var info = document.createElement("div"); info.style.fontSize = "12.5px";
        info.textContent = "Mistakes caught: " + S.mistakes + ". Yields are corrected to 15% moisture: t/ha = kg x (100 - moisture) / 85 x 10 / " + AREA_M2 + " m².";
        foot.appendChild(info);
        button(foot, "Send my data to the analysis", function () { if (opts.onComplete) opts.onComplete(exportData()); say("good", "Data sent", "Your field book goes to the analysis step of the lab."); }, "fs-btn");
      }
    }

    function bookTable() {
      var keys = Object.keys(S.book).map(Number).sort(function (a, b) { return a - b; });
      if (!keys.length) return "<p style='font-size:12px;color:#6B776F;margin:8px'>No plots recorded yet.</p>";
      var h = "<table class='fs-book'><tr><th>Plot</th><th>Block</th><th>Var.</th><th>kg</th><th>Moist.</th><th>t/ha</th></tr>";
      keys.forEach(function (i) { var b = S.book[i];
        h += "<tr><td>" + (i + 1) + "</td><td>" + (blockOf(i) + 1) + "</td><td>" + S.sown[i] + "</td><td>" + b.kg.toFixed(2) + "</td><td>" + b.m.toFixed(1) + "</td><td>" + adjYield(b.kg, b.m).toFixed(2) + "</td></tr>"; });
      return h + "</table>";
    }

    function exportData() {
      return Object.keys(S.book).map(Number).sort(function (a, b) { return a - b; }).map(function (i) {
        var p = plotXY(i), b = S.book[i];
        return { plot: i + 1, row: p.r + 1, col: p.c + 1, block: blockOf(i) + 1, trt: S.sown[i], kg: b.kg, moisture: b.m, yield: adjYield(b.kg, b.m) };
      }).concat([]).reduce(function (acc, r) { acc.push(r); return acc; }, []);
    }

    // ---------- actions ----------
    function nextEmpty(b) { for (var c = 0; c < COLS; c++) if (!S.sown[b * COLS + c]) return b * COLS + c; return -1; }

    function pickTool(id) {
      var st = STEPS[S.step].id;
      if (S.held === id) { S.held = null; S.pegA = null; render(); return; }
      if (id === "crate") {
        if (st === "sow") return wrong("Don't choose the variety yourself", "If you pick the packet, your choice (and any hunch about good plots) decides which variety gets which soil. Draw from the hat so chance decides.");
        return wrong("Not now", "The seed crate is for sowing, which comes later.");
      }
      if (id === "hat") {
        if (st !== "sow") return wrong(st === "blocks" ? "Blocks first" : "Sowing is finished", st === "blocks" ? "Mark the blocks before you sow: randomisation is done separately within each block." : "All plots are already sown.");
        if (S.drawn) return wrong("Sow the packet you hold first", "You already drew packet " + S.drawn + ". Sow it in the next empty plot of block 1 before drawing again.");
        commit(); S.drawn = world.hats[0][S.drawnCount[0]]; S.drawnCount[0]++; S.held = "packet";
        say("good", "You drew packet " + S.drawn, "Sow it in the next empty plot of block 1 (outlined)."); render(); return;
      }
      if (id === "scale") return wrong("The scale stays on the bench", "Bring the bag to the scale, not the scale to the field.");
      if (id === "sickle" && st !== "harvest") return wrong("Nothing to harvest yet", st === "season" ? "Run the season first." : "The plots are not sown and grown yet.");
      if (id === "reel" && st !== "blocks") return wrong("The blocks are already marked", "The string reel is only needed to mark the blocks.");
      if (id === "bags" && st !== "harvest") return wrong("Not now", "Bags are for the harvest.");
      if (id === "meter" && st !== "harvest") return wrong("Not now", "The moisture meter is used on harvested grain.");
      if (S.held === "packet") return wrong("Your hands are full", "Sow packet " + S.drawn + " first.");
      if (S.held === "fullbag") return wrong("Your hands are full", "Put the harvested bag on the scale first.");
      S.held = id === "bags" ? "emptybag" : id; S.pegA = null; render();
    }

    function onPeg(id) {
      if (S.held !== "reel") return wrong("Pick up the string reel first", "You need the string reel to stretch a line between two pegs.");
      if (!S.pegA) { S.pegA = id; render(); return; }
      var a = S.pegA, b = id; S.pegA = null;
      if (a === b) { render(); return; }
      var side = function (p) { return p[0]; }, num = function (p) { return +p.slice(1); };
      var pair = [side(a), side(b)].sort().join("");
      if (pair === "BT" && num(a) === num(b)) return wrong("This block runs down the slope", "A string from the top peg to the bottom peg makes long blocks that run downhill, so each block holds both dry upper plots and wet lower plots. Blocks should group similar plots: run the string across the slope, from a left peg to the matching right peg.");
      if (pair !== "LR" || num(a) !== num(b)) return wrong("The string must run straight", "Stretch the string between a peg and the matching peg on the opposite side, so each block is a straight row of plots.");
      if (S.strings.indexOf(num(a)) >= 0) { say("bad", "Already marked", "There is already a string between these pegs."); render(); return; }
      commit(); S.strings.push(num(a)); S.strings.sort();
      if (S.strings.length === 3) { say("good", "Four blocks marked", "Each block is one row across the slope, so plots within a block share the same height and soil water."); nextStep(); }
      else say("good", "String stretched", (3 - S.strings.length) + " more to go.");
      render();
    }

    function onPlot(i) {
      var st = STEPS[S.step].id;
      if (st === "blocks") {
        if (S.held === "reel") return wrong("Use the pegs", "Stretch the string between the pegs at the edge of the field, not across a plot.");
        return wrong("Pick up a tool", "Start by picking up the string reel from the bench.");
      }
      if (st === "sow") {
        if (S.held !== "packet") return wrong("Draw a packet first", "Click the hat to draw the next packet for block 1.");
        if (blockOf(i) !== 0) return wrong("Wrong block", "Packets from this hat belong to block 1. Every block must hold each variety exactly once, so finish block 1 first.");
        if (S.sown[i]) return wrong("This plot is already sown", "Each plot gets one variety. Use the next empty plot.");
        if (i !== nextEmpty(0)) return wrong("Work from left to right", "Put each packet in the next empty plot, in the order drawn. If you choose the plot, you, not chance, decide which variety gets which soil.");
        commit(); S.sown[i] = S.drawn; S.drawn = null; S.held = null;
        if (S.drawnCount[0] === 6) { S.block = 1; say("good", "Block 1 is sown", "Every variety appears once, in a random order. Now sow blocks 2 to 4 the same way."); }
        render(); return;
      }
      if (st === "season") return wrong("Run the season", "Press “Run the season” in the notebook.");
      if (st === "harvest") {
        var cur = S.harvestOrder[S.hIdx];
        if (S.held === "sickle") {
          if (S.cut[i]) return wrong("Already harvested", "This plot has been cut.");
          if (i !== cur) return wrong("Harvest the marked plot", "Harvest plots in order (plot " + (cur + 1) + " now), so every bag matches the right line in the field book.");
          commit(); S.cut[i] = true; S.bagOnPlot = i; S.held = null;
          say("good", "Plot " + (i + 1) + " harvested", "The grain is in a bag on the plot. Tare the scale with an empty bag before you weigh it."); render(); return;
        }
        if (S.held === "meter") return wrong("Measure the grain, not the soil", "Put the moisture meter into the grain in the bag on the scale.");
        if (S.held) return wrong("That tool doesn't work here", toolName(S.held) + " can't be used on a plot.");
        return wrong("Pick up a tool", "Pick up the sickle to harvest.");
      }
    }

    function onBagPlot() {
      if (STEPS[S.step].id !== "harvest") return;
      if (S.held) return wrong("Your hands are full", "Put down the " + toolName(S.held).toLowerCase() + " first: click its place on the bench.");
      if (!S.scale.tared) return wrong("Tare the scale first", "Put an empty bag on the scale and press TARE, so the scale shows only the grain and not the bag.");
      S.held = "fullbag"; render();
    }

    function onScale() {
      var st = STEPS[S.step].id; if (st !== "harvest") return wrong("Not now", "The scale is used at harvest.");
      if (S.held === "emptybag") {
        if (S.scale.bag) return wrong("The scale is not empty", "Take the other bag off first.");
        commit(); S.scale.bag = "empty"; S.held = null; render(); return;
      }
      if (S.held === "fullbag") {
        if (!S.scale.tared) { S.held = null; return wrong("The scale is not tared", "Put an empty bag on the scale and press TARE first; otherwise the bag's weight is recorded as grain."); }
        commit(); S.scale.bag = "full"; S.bagOnPlot = null; S.held = null;
        say("good", "Bag on the scale", "Now measure the grain moisture: pick up the moisture meter and click the bag."); render(); return;
      }
      if (S.held === "meter") return onBagScale();
      if (S.held) return wrong("That doesn't go on the scale", toolName(S.held) + " is not weighed.");
    }

    function onBagScale() {
      if (S.held === "meter") {
        if (S.scale.bag !== "full") return wrong("Nothing to measure", "Measure moisture in the harvested grain once it is on the scale.");
        commit(); S.moisture = moistureOf(S.harvestOrder[S.hIdx]); S.held = null;
        say("good", "Moisture " + S.moisture.toFixed(1) + "%", "Write the weight shown on the scale and this moisture in the field book."); render(); return;
      }
      if (!S.held && S.scale.bag === "empty" && !S.scale.tared) { commit(); S.scale.bag = null; render(); return; }
      if (!S.held && S.scale.bag === "empty" && S.scale.tared) { commit(); S.scale.bag = null; render(); return; }
      onScale();
    }

    function onTare() {
      if (STEPS[S.step].id !== "harvest") return;
      if (S.scale.bag === "full") return wrong("Don't tare with grain on the scale", "TARE sets the current load to zero. With the grain on it, the scale would read 0.00 kg for your harvest. Tare with an empty bag.");
      if (S.scale.bag !== "empty") return wrong("Put an empty bag on first", "Tare with an empty bag on the scale, so the bag's own weight is not counted as grain.");
      commit(); S.scale.tared = true;
      say("good", "Scale tared with an empty bag", "The display reads 0.00 kg. Now bring the harvested bag to the scale."); S.scale.bag = null; render();
    }

    function record() {
      var w = parseFloat((nb.querySelector("#fs-w") || {}).value), m = parseFloat((nb.querySelector("#fs-m") || {}).value);
      var cur = S.harvestOrder[S.hIdx];
      if (S.moisture === null) return wrong("Measure moisture first", "Grain weight means little without its moisture: yields are corrected to 15% moisture. Use the moisture meter on the bag.");
      if (!isFinite(w) || Math.abs(w - fieldKg(cur)) > 0.005) return wrong("Check the weight", "Copy the weight exactly as the scale shows it (" + fieldKg(cur).toFixed(2) + " kg). Copying errors are a common source of outliers.");
      if (!isFinite(m) || Math.abs(m - S.moisture) > 0.05) return wrong("Check the moisture", "Copy the moisture exactly as the meter shows it (" + S.moisture.toFixed(1) + "%).");
      commit(); draft = { w: "", m: "" }; S.book[cur] = { kg: w, m: m }; S.scale = { bag: null, tared: false }; S.moisture = null; S.hIdx++;
      say("good", "Plot " + (cur + 1) + " recorded", S.hIdx < 2 ? "Tare the scale again with an empty bag for the next plot: tare is reset each time." : "Well done. The remaining plots can now be harvested the same way.");
      render();
    }

    // ---------- automatic parts ----------
    function autoSow() {
      commit(); var b = 1;
      var tick = function () {
        if (b > 3) { S.block = 4; say("good", "All four blocks sown", "Each block has its own random order. Next, grow the crop."); nextStep(); render(); return; }
        var c = S.drawnCount[b];
        S.sown[b * COLS + c] = world.hats[b][c]; S.drawnCount[b]++; if (S.drawnCount[b] === 6) b++;
        S.block = b; render(); setTimeout(tick, 90);
      };
      tick();
    }
    function runSeason() {
      commit(); var t = 0;
      var tick = function () { t += 0.05; S.grown = Math.min(1, t); render(); if (t < 1) setTimeout(tick, 70); else { say("good", "The crop is mature", "Notice the taller, darker crop lower on the slope. Blocking across the slope keeps that difference out of the error."); nextStep(); render(); } };
      tick();
    }
    function autoHarvest() {
      commit(); var order = [];
      for (var i = 0; i < ROWS * COLS; i++) if (!S.book[i]) order.push(i);
      var k = 0;
      var tick = function () {
        if (k >= order.length) { nextStep(); say("good", "Harvest complete", "All 24 plots are in the field book."); render(); return; }
        var i = order[k++]; S.cut[i] = true; S.book[i] = { kg: fieldKg(i), m: moistureOf(i) }; render(); setTimeout(tick, 60);
      };
      tick();
    }

    // ---------- pointer handling (click to pick up, click to use; drag also works) ----------
    var down = null;
    function hitAt(x, y) {
      var e = document.elementFromPoint(x, y);
      while (e && e !== svg && e.getAttribute) { var h = e.getAttribute("data-hit"); if (h) return h; e = e.parentNode; }
      return null;
    }
    function act(hit) {
      if (!hit) return;
      var k = hit.split(":"), kind = k[0], id = k[1];
      if (kind === "tool") {
        if (id === "scale") return onScale();
        if (S.held && S.held !== id && !(S.held === "emptybag" && id === "bags")) {
          if ((S.held === "packet") || (S.held === "fullbag")) return pickTool(id);
          S.held = null; S.pegA = null; return pickTool(id); // put the tool back and take the new one
        }
        if (S.held === "emptybag" && id === "bags") { S.held = null; render(); return; }
        return pickTool(id);
      }
      if (kind === "peg") return onPeg(id);
      if (kind === "plot") return onPlot(+id);
      if (kind === "bag") return id === "plot" ? onBagPlot() : onBagScale();
      if (kind === "tare") return onTare();
    }
    function svgPoint(evt) { var pt = svg.createSVGPoint(); pt.x = evt.clientX; pt.y = evt.clientY; return pt.matrixTransform(svg.getScreenCTM().inverse()); }
    function drawGhost(evt) {
      while (ghost.firstChild) ghost.removeChild(ghost.firstChild);
      if (fake) { var rb = scene.getBoundingClientRect(); fake.style.left = (evt.clientX - rb.left) + "px"; fake.style.top = (evt.clientY - rb.top) + "px"; }
      if (!S.held) return;
      var p = svgPoint(evt), gg = el("g", { transform: "translate(" + (p.x + 6) + "," + (p.y + 6) + ") scale(0.8)", opacity: 0.95 }, ghost);
      if (S.held === "packet") packet(gg, 0, 0, S.drawn, 1);
      else if (S.held === "fullbag" || S.held === "emptybag") drawBag(gg, 4, 4, S.held === "fullbag");
      else drawTool(gg, S.held, -10, -10);
      if (S.held === "reel" && S.pegA) {
        var pe = svg.querySelector("[data-hit='peg:" + S.pegA + "'] rect:nth-child(2)");
        if (pe) el("line", { x1: +pe.getAttribute("x") + 5, y1: +pe.getAttribute("y") + 6, x2: p.x, y2: p.y, stroke: "#fff", "stroke-width": 2.5, "stroke-dasharray": "6 4" }, ghost);
      }
    }
    scene.addEventListener("pointermove", drawGhost);
    scene.addEventListener("pointerdown", function (evt) { if (evt.target.closest && evt.target.closest(".fs-toast,.fs-ctrl")) return; down = { x: evt.clientX, y: evt.clientY, hit: hitAt(evt.clientX, evt.clientY) }; drawGhost(evt); });
    scene.addEventListener("pointerup", function (evt) {
      if (!down) return;
      var moved = Math.abs(evt.clientX - down.x) + Math.abs(evt.clientY - down.y) > 12, start = down.hit; down = null;
      act(start);
      if (moved && S.held) { var end = hitAt(evt.clientX, evt.clientY); if (end && end !== start) act(end); }
      drawGhost(evt);
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && S.held && S.held !== "packet" && S.held !== "fullbag") { S.held = null; render(); } });

    render();
    return { state: function () { return S; }, world: world, fieldKg: fieldKg, moisture: moistureOf, exportData: exportData };
  }

  window.BreedSim = { mount: mount, _makeWorld: makeWorld };
})();
