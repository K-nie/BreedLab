/* Sound made in the browser (Web Audio): engine, compressor, doors, switches, footsteps, birds.
 * Copyright (c) 2026 Benjamin Narh-Madey. All rights reserved. */
export function makeAudio() {
  let ac = null, master = null, noiseBuf = null;
  const A = { on: false };
  const st = { comp: null, alarm: null, eng: null, amb: null, alarmOn: false, compOn: false };
  function init() { if (ac) return; const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    ac = new C(); master = ac.createGain(); master.gain.value = 0.7; master.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noiseBuf.getChannelData(0); let b = 0;
    for (let i = 0; i < d.length; i++) { b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); d[i] = b * 6 + (Math.random() * 2 - 1) * 0.15; }
    ambience(); A.on = true; }
  A.unlock = () => { init(); if (ac && ac.state === "suspended") ac.resume(); };
  const now = () => ac.currentTime;
  function noise(loop = true) { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = loop; return s; }
  function env(g, a, peak, d) { const t = now(); g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function ambience() {   // wind and distant birds
    const n = noise(), f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 500; const g = ac.createGain(); g.gain.value = 0.05;
    n.connect(f).connect(g).connect(master); n.start(); st.amb = { g, f };
    const bird = () => { if (!ac) return; const o = ac.createOscillator(), gg = ac.createGain(); o.type = "sine"; const t = now(), base = 2400 + Math.random() * 1800;
      o.frequency.setValueAtTime(base, t); for (let k = 0; k < 4; k++) { o.frequency.linearRampToValueAtTime(base * (1.3 + Math.random() * 0.4), t + k * 0.09 + 0.04); o.frequency.linearRampToValueAtTime(base, t + k * 0.09 + 0.08); }
      gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.025 * Math.random() + 0.01, t + 0.02); gg.gain.linearRampToValueAtTime(0, t + 0.4);
      o.connect(gg).connect(master); o.start(t); o.stop(t + 0.45); setTimeout(bird, 1500 + Math.random() * 5000); };
    setTimeout(bird, 1200); }
  A.wind = k => { if (st.amb) st.amb.g.gain.setTargetAtTime(0.03 + 0.05 * k, now(), 0.5); };
  A.creak = (pitch = 1) => { if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter(); o.type = "sawtooth";
    const t = now(); o.frequency.setValueAtTime(140 * pitch, t); o.frequency.linearRampToValueAtTime(220 * pitch, t + 0.35); o.frequency.linearRampToValueAtTime(110 * pitch, t + 0.8);
    f.type = "bandpass"; f.frequency.value = 900; f.Q.value = 6; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.06, t + 0.1); g.gain.linearRampToValueAtTime(0, t + 0.85);
    o.connect(f).connect(g).connect(master); o.start(t); o.stop(t + 0.9); };
  A.thud = (k = 0.5) => { if (!ac) return; const n = noise(false), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = "lowpass"; f.frequency.value = 220; n.connect(f).connect(g).connect(master); env(g, 0.005, 0.5 * k, 0.25); n.start(); n.stop(now() + 0.4); };
  A.click = () => { if (!ac) return; const n = noise(false), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = "highpass"; f.frequency.value = 2500; n.connect(f).connect(g).connect(master); env(g, 0.001, 0.35, 0.03); n.start(); n.stop(now() + 0.06); };
  A.tubeStart = () => { if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 100; o.type = "square"; o.connect(g).connect(master); g.gain.value = 0; const t = now();
    for (let k = 0; k < 6; k++) { g.gain.setValueAtTime(0.012, t + k * 0.11); g.gain.setValueAtTime(0, t + k * 0.11 + 0.05); } g.gain.setValueAtTime(0.004, t + 0.8); g.gain.linearRampToValueAtTime(0, t + 2.5); o.start(t); o.stop(t + 2.6); };
  A.pickup = () => { if (!ac) return; const n = noise(false), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = "bandpass"; f.frequency.value = 1400; n.connect(f).connect(g).connect(master); env(g, 0.01, 0.2, 0.15); n.start(); n.stop(now() + 0.3); };
  A.step = (surface) => { if (!ac) return; const n = noise(false), f = ac.createBiquadFilter(), g = ac.createGain(); f.type = surface === "concrete" ? "bandpass" : "lowpass";
    f.frequency.value = surface === "concrete" ? 1800 : 700 + Math.random() * 300; n.connect(f).connect(g).connect(master); env(g, 0.004, surface === "concrete" ? 0.12 : 0.09, surface === "soil" ? 0.12 : 0.06); n.start(); n.stop(now() + 0.2); };
  A.compressor = on => { if (!ac || on === st.compOn) return; st.compOn = on;
    if (on) { const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter(); o.type = "sawtooth"; o.frequency.value = 50; o2.type = "sine"; o2.frequency.value = 100;
      f.type = "lowpass"; f.frequency.value = 300; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g).connect(master); o.start(); o2.start(); g.gain.setTargetAtTime(0.05, now(), 0.4); st.comp = { o, o2, g }; }
    else if (st.comp) { const c = st.comp; c.g.gain.setTargetAtTime(0, now(), 0.3); setTimeout(() => { c.o.stop(); c.o2.stop(); }, 1500); st.comp = null; } };
  A.alarm = on => { if (!ac || on === st.alarmOn) return; st.alarmOn = on;
    if (on) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 2900; o.type = "square"; g.gain.value = 0; o.connect(g).connect(master); o.start();
      const iv = setInterval(() => { const t = now(); g.gain.setValueAtTime(0.03, t); g.gain.setValueAtTime(0, t + 0.15); }, 600); st.alarm = { o, iv }; }
    else if (st.alarm) { clearInterval(st.alarm.iv); st.alarm.o.stop(); st.alarm = null; } };
  // diesel engine: firing pulses (filtered sawtooth at rpm/30 per cylinder count) plus mechanical noise
  A.engine = { start() { if (!ac || st.eng) return; const o = ac.createOscillator(), sub = ac.createOscillator(), n = noise(), fN = ac.createBiquadFilter(), f = ac.createBiquadFilter(), g = ac.createGain(), gn = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
      o.type = "sawtooth"; sub.type = "square"; f.type = "lowpass"; f.frequency.value = 380; f.Q.value = 3; fN.type = "bandpass"; fN.frequency.value = 1200; fN.Q.value = 0.8;
      lfo.frequency.value = 7; lg.gain.value = 0.25; lfo.connect(lg).connect(g.gain);
      o.connect(f); sub.connect(f); f.connect(g); n.connect(fN).connect(gn); g.connect(master); gn.connect(master); g.gain.value = 0; gn.gain.value = 0;
      o.start(); sub.start(); n.start(); lfo.start(); st.eng = { o, sub, n, f, g, gn, lfo }; A.engine.set(0, 0); },
    set(rpm, load) { const e = st.eng; if (!e) return; const t = now(), hz = (650 + rpm * 1700) / 60 * 2;   // 4-cylinder, 2 firings per rev
      e.o.frequency.setTargetAtTime(hz, t, 0.15); e.sub.frequency.setTargetAtTime(hz / 2, t, 0.15); e.lfo.frequency.setTargetAtTime(hz / 4, t, 0.2);
      e.f.frequency.setTargetAtTime(320 + rpm * 900 + load * 300, t, 0.2); e.g.gain.setTargetAtTime(0.11 + rpm * 0.08 + load * 0.06, t, 0.15); e.gn.gain.setTargetAtTime(0.02 + rpm * 0.03, t, 0.2); },
    stop() { const e = st.eng; if (!e) return; const t = now(); e.g.gain.setTargetAtTime(0, t, 0.25); e.gn.gain.setTargetAtTime(0, t, 0.2); e.o.frequency.setTargetAtTime(20, t, 0.4);
      setTimeout(() => { [e.o, e.sub, e.n, e.lfo].forEach(x => x.stop()); }, 1800); st.eng = null; },
    crank(ms) { if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter(), l = ac.createOscillator(), lg = ac.createGain(); o.type = "sawtooth"; o.frequency.value = 75; f.type = "lowpass"; f.frequency.value = 600;
      l.frequency.value = 5; lg.gain.value = 0.06; l.connect(lg).connect(g.gain); g.gain.value = 0.07; o.connect(f).connect(g).connect(master); o.start(); l.start(); const t = now(); o.stop(t + ms / 1000); l.stop(t + ms / 1000); } };
  return A;
}
