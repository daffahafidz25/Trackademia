/* =====================================================================
   AUDIO — musik prosedural + SFX + voice over (dirender offline, deterministik)
   Waktu musik & VO = waktu video final (T). SFX ditulis di waktu scene (t) → warpInv.
   ===================================================================== */
const BPM = 124, BEAT = 60 / BPM, G0 = 46.6;                 // groove demo
const GROOVE = [[46.6, 82.4], [88.4, 92.27]];
function groovePulse(T) {
  for (const [a, b] of GROOVE) if (T >= a && T < b) { const ph = ((T - G0) / BEAT) % 1; return Math.exp(-ph * BEAT * 14); }
  if (T >= 18.0 && T < 31.0) { const ph = (T / 0.5) % 1; return 0.6 * Math.exp(-ph * 0.5 * 14); }
  return 0;
}
// voice over: id → waktu mulai (detik video final)
const VO_T = { v01: 0.9, v02: 3.6, v03: 7.9, v04: 11.9, v05: 17.6, v06: 22.3, v07: 31.3, v08: 37.4, v09: 41.9, v10: 43.8,
  v11: 48.1, v12: 55.2, v13: 61.9, v14: 68.7, v15: 75.8, v16: 84.0, v17: 89.9, v18: 92.6 };

async function renderAudio(voB64 = {}) {
  const SR = 48000, ctx = new OfflineAudioContext(2, Math.ceil(SR * DUR), SR);
  const limiter = ctx.createDynamicsCompressor(); limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.002; limiter.release.value = 0.12;
  const master = ctx.createGain(); master.gain.value = 0.85; master.connect(limiter); limiter.connect(ctx.destination);
  const glue = ctx.createDynamicsCompressor(); glue.threshold.value = -16; glue.ratio.value = 3; glue.attack.value = 0.01; glue.release.value = 0.2;
  const musicBus = ctx.createGain(); musicBus.connect(glue); glue.connect(master);
  const sfxBus = ctx.createGain(); sfxBus.gain.value = 0.85; sfxBus.connect(master);
  const voBus = ctx.createGain(); voBus.gain.value = 1.25; voBus.connect(master);
  // reverb (impuls sintetis) & delay
  const ir = ctx.createBuffer(2, SR * 3, SR);
  { const r = rng(5); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (r() * 2 - 1) * Math.pow(1 - i / d.length, 3.2); } }
  const verb = ctx.createConvolver(); verb.buffer = ir; const verbOut = ctx.createGain(); verbOut.gain.value = 0.55; verb.connect(verbOut); verbOut.connect(musicBus);
  const dly = ctx.createDelay(2); dly.delayTime.value = BEAT * 0.75; const fb = ctx.createGain(); fb.gain.value = 0.32; const dlp = ctx.createBiquadFilter(); dlp.type = "lowpass"; dlp.frequency.value = 3500;
  dly.connect(dlp); dlp.connect(fb); fb.connect(dly); const dOut = ctx.createGain(); dOut.gain.value = 0.5; dlp.connect(dOut); dOut.connect(musicBus);

  const nb = ctx.createBuffer(1, SR * 2, SR); { const d = nb.getChannelData(0); const r = rng(99); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; }
  let TW = (x) => x, BUS = musicBus;
  const env = (g, t, a, peak, d, sus = 0) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sus), t + a + d); };
  function out(node, p = 0, { rev = 0, del = 0 } = {}) {
    const pn = ctx.createStereoPanner(); pn.pan.value = p; node.connect(pn); pn.connect(BUS);
    if (rev) { const g = ctx.createGain(); g.gain.value = rev; node.connect(g); g.connect(verb); }
    if (del) { const g = ctx.createGain(); g.gain.value = del; node.connect(g); g.connect(dly); }
  }
  function noise(t, dur, { type = "bandpass", f0 = 800, f1 = 800, q = 1, vol = 0.3, a = 0.01, p = 0, rev = 0 } = {}) {
    t = TW(t); if (t < 0) return;
    const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + a + dur);
    const g = ctx.createGain(); env(g, t, a, vol, dur);
    s.connect(f); f.connect(g); out(g, p, { rev }); s.start(t, rng(Math.floor(t * 100))() * 1.5); s.stop(t + dur + a + 0.1);
  }
  function tone(t, freq, dur, { type = "sine", vol = 0.2, a = 0.005, f1 = null, p = 0, rev = 0, del = 0, lp = 0 } = {}) {
    t = TW(t); if (t < 0) return;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + a + dur);
    const g = ctx.createGain(); env(g, t, a, vol, dur);
    if (lp) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(lp, t); f.frequency.exponentialRampToValueAtTime(Math.max(120, lp * 0.25), t + a + dur); o.connect(f); f.connect(g); } else o.connect(g);
    out(g, p, { rev, del }); o.start(t); o.stop(t + a + dur + 0.05);
  }
  /* ---------- instrumen ---------- */
  const kick = (t, v = 0.9) => { tone(t, 150, 0.32, { vol: v, f1: 42, a: 0.002 }); tone(t, 1800, 0.012, { type: "square", vol: v * 0.12 }); };
  const clap = (t, v = 0.35) => { [0, 0.011, 0.023].forEach((d) => noise(t + d, 0.09, { f0: 1500, f1: 1100, q: 1.3, vol: v, a: 0.001 })); noise(t, 0.35, { f0: 1300, f1: 900, q: 0.8, vol: v * 0.25, a: 0.002, rev: 0.4 }); };
  const hat = (t, v = 0.12, open = false, p = 0.2) => noise(t, open ? 0.28 : 0.045, { type: "highpass", f0: 7500, f1: 9000, q: 0.7, vol: v, a: 0.001, p });
  const crash = (t, v = 0.3) => noise(t, 2.6, { type: "highpass", f0: 5000, f1: 3000, q: 0.5, vol: v, a: 0.004, rev: 0.6 });
  const bass = (t, f, d, v = 0.32) => { tone(t, f, d, { type: "sawtooth", vol: v * 0.55, a: 0.004, lp: 900 }); tone(t, f / 2 > 30 ? f : f, d, { vol: v, a: 0.004 }); };
  const pluck = (t, f, v = 0.07, p = 0) => tone(t, f, 0.22, { type: "square", vol: v, a: 0.002, lp: 3800, p, del: 0.55, rev: 0.25 });
  const bell = (t, f, v = 0.06, p = 0) => { tone(t, f, 1.2, { vol: v, a: 0.002, p, rev: 0.5, del: 0.4 }); tone(t, f * 2.01, 0.6, { vol: v * 0.3, a: 0.002, p, rev: 0.5 }); };
  function pad(t, dur, freqs, vol = 0.05, cutoff = 1400) {
    t = TW(t);
    freqs.forEach((f, i) => [-8, 8].forEach((det) => {
      const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.detune.value = det + i * 1.3;
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = cutoff; lp.Q.value = 0.5;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(1.2, dur * 0.3)); g.gain.setValueAtTime(vol, t + dur * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + dur);
      o.connect(lp); lp.connect(g); out(g, det > 0 ? 0.45 : -0.45, { rev: 0.5 }); o.start(t); o.stop(t + dur + 0.1);
    }));
  }
  const riser = (t, d, v = 0.22) => { noise(t, d, { f0: 300, f1: 9000, q: 1.6, vol: v, a: d * 0.95, rev: 0.3 }); tone(t, 180, d, { type: "sawtooth", vol: v * 0.18, f1: 1400, a: d * 0.95, lp: 3000 }); };
  const downlift = (t, d = 1.2, v = 0.16) => noise(t, d, { f0: 6000, f1: 300, q: 1.4, vol: v, a: 0.01, rev: 0.3 });
  const hit = (t, v = 1) => { kick(t, v); tone(t, 55, 2.2, { vol: v * 0.55, f1: 38, a: 0.003 }); crash(t, 0.34 * v); noise(t, 0.6, { type: "lowpass", f0: 2500, f1: 120, vol: v * 0.35, a: 0.002 }); };
  const N = { C2: 65.41, D2: 73.42, E2: 82.41, F2: 87.31, G2: 98, A2: 110, B2: 123.47, C3: 130.81, D3: 146.83, Eb3: 155.56, E3: 164.81, F3: 174.61, G3: 196, A3: 220, B3: 246.94, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880 };

  /* ---------- MUSIK (waktu video final) ---------- */
  TW = (x) => x; BUS = musicBus;
  // babak 1 — kekacauan (D minor, 120 bpm)
  pad(0.0, 31.0, [N.D2, N.A2, N.D3], 0.03, 500);
  for (let x = 1.0; x < 7.6; x += 1.0) { kick(x, 0.35); kick(x + 0.22, 0.22); }
  for (let x = 7.7; x < 31.0; x += 0.25) {
    const k = clamp((x - 7.7) / 23.3);
    tone(x, N.D2 * (Math.floor(x / 2) % 4 === 3 ? 1.189 : 1), 0.2, { type: "sawtooth", vol: 0.12 + k * 0.08, a: 0.003, lp: 280 + k * 2200 });
  }
  for (let x = 12.0; x < 31.0; x += 0.25) hat(x + (Math.round(x * 4) % 2 ? 0 : 0), x > 25.6 ? 0.08 : 0.05 + 0.02 * (Math.round(x * 4) % 2), false, Math.round(x * 4) % 2 ? 0.3 : -0.3);
  for (let x = 18.0; x < 31.0; x += 0.5) kick(x, 0.75);
  for (let x = 22.5; x < 31.0; x += 1.0) clap(x, 0.3);
  [7.7, 12.1, 18.0, 22.4].forEach((x) => { tone(x, N.D3, 1.4, { type: "sawtooth", vol: 0.06, lp: 1800, rev: 0.6 }); tone(x, N.Eb3, 1.4, { type: "sawtooth", vol: 0.05, lp: 1800, rev: 0.6, p: 0.3 }); tone(x, N.D2 / 2, 0.8, { vol: 0.3 }); });
  riser(26.0, 5.0, 0.24);
  let sr = 29.0, sg = 0.25; while (sr < 31.0) { clap(sr, 0.18 + (sr - 29) * 0.08); sr += sg; sg = Math.max(0.0625, sg * 0.86); }
  tone(31.0, 48, 3.0, { vol: 0.35, f1: 32 });                      // sub drop di "cut"
  // babak 2 — hening & harapan (C major)
  pad(31.2, 3.0, [N.C2, N.G2], 0.025, 400);
  pad(34.0, 6.8, [N.C3, N.E3, N.G3, N.B3, N.D4], 0.03, 1200);
  [N.C5, N.E5, N.G5, N.B4, N.D5, N.G5, N.E5, N.A5].forEach((f, i) => { for (let r = 0; r < 2; r++) bell(34.6 + i * 0.6 + r * 4.8, f, 0.035, (i % 2 ? 0.4 : -0.4)); });
  riser(38.5, 2.16, 0.26);
  noise(39.9, 0.76, { f0: 200, f1: 6000, q: 0.7, vol: 0.12, a: 0.74 });
  hit(40.66, 1.0);
  pad(40.66, 6.2, [N.C2, N.C3, N.G3, N.E4, N.B4, N.D5], 0.04, 2200);
  bell(40.66, N.G5, 0.06, -0.2); bell(40.9, N.C5 * 2, 0.04, 0.3);
  for (let x = 43.0; x < 46.6; x += BEAT) kick(x, 0.3 + (x - 43) * 0.12);
  riser(45.0, 1.6, 0.25);
  for (let x = 45.63; x < 46.6; x += BEAT / 4) clap(x, 0.08 + (x - 45.6) * 0.25);
  // babak 3 — groove demo (124 bpm: C – Am – F – G)
  const PROG = [[N.C2, [N.C4, N.E4, N.G4, N.B4]], [N.A2 / 2 * 2, [N.A3, N.C4, N.E4, N.G4]], [N.F2, [N.F3, N.A3, N.C4, N.E4]], [N.G2, [N.G3, N.B3, N.D4, N.G4]]];
  function groove(a, b, { drums = true, arp = true, hats16 = false } = {}) {
    for (let x = a, i = 0; x < b - 0.01; x += BEAT, i++) {
      const bar = Math.floor(i / 4), beatIn = i % 4;
      const [root, chord] = PROG[bar % 4];
      if (drums) {
        kick(x, 0.85);
        if (beatIn === 1 || beatIn === 3) clap(x, 0.3);
        hat(x + BEAT / 2, 0.09, beatIn === 3, 0.25);
        if (hats16) { hat(x + BEAT / 4, 0.04, false, -0.3); hat(x + BEAT * 0.75, 0.04, false, -0.3); }
      }
      bass(x, root, BEAT * 0.45, 0.24); bass(x + BEAT / 2, beatIn === 3 ? root * 2 : root, BEAT * 0.4, 0.18);
      if (arp) for (let s = 0; s < 4; s++) pluck(x + s * BEAT / 4, chord[(i * 4 + s) % 4] * (s === 3 ? 2 : 1), 0.045, (s % 2 ? 0.35 : -0.35));
      if (beatIn === 0) pad(x, BEAT * 4, chord, 0.016, 1600);
    }
  }
  crash(46.6, 0.32); groove(46.6, 54.38); groove(54.38, 82.4, { hats16: true });
  [54.38, 61.13, 67.87, 75.13].forEach((x) => { downlift(x - 1.0, 1.0, 0.1); crash(x, 0.22); });
  // babak 4 — transformasi (breakdown + build)
  groove(82.4, 86.27, { drums: false });
  pad(82.4, 6.0, [N.C3, N.G3, N.E4, N.B4], 0.03, 1800);
  riser(86.3, 2.1, 0.28);
  for (let x = 87.4; x < 88.4; x += BEAT / 4) clap(x, 0.08 + (x - 87.4) * 0.22);
  // babak 5 — final
  hit(88.4, 1.0); groove(88.4, 92.27, { hats16: true });
  pad(92.27, 4.1, [N.C2, N.C3, N.G3, N.E4, N.G4, N.D5], 0.045, 2400);
  bell(92.27, N.C5, 0.07); bell(92.6, N.G5, 0.05, 0.3); bell(93.0, N.E5 * 2, 0.04, -0.3);
  tone(92.27, N.C2, 3.5, { vol: 0.3, a: 0.01 });

  /* ---------- SFX (waktu scene t → warpInv) ---------- */
  TW = warpInv; BUS = sfxBus;
  const whoosh = (t, d = 0.6, v = 0.22) => noise(t, d, { f0: 300, f1: 3200, q: 0.8, vol: v, a: d * 0.55 });
  const click = (t, v = 0.25) => { tone(t, 2400, 0.03, { type: "square", vol: v * 0.3 }); noise(t, 0.04, { type: "highpass", f0: 4000, f1: 6000, vol: v }); };
  const ping = (t, hi = 1568, v = 0.12, p = 0) => { tone(t, hi, 0.35, { vol: v, p }); tone(t + 0.07, hi * 1.5, 0.4, { vol: v * 0.7, p }); };
  for (let s = 0.5; s < 24; s += 1) tone(s, 1800, 0.02, { type: "square", vol: 0.025 });
  for (let i = 0; i < 14; i++) click(2.9 + i * 0.085 + (i % 3) * 0.01, 0.12);
  ping(5.5, 1318, 0.14);
  [6.6, 11.55, 15.95, 20.05].forEach((t) => whoosh(t, 0.7, 0.3));
  whoosh(1.5, 0.9, 0.16);
  noise(9.0, 0.9, { f0: 2400, f1: 900, q: 0.6, vol: 0.18, a: 0.05 });
  tone(9.9, 220, 0.5, { type: "triangle", vol: 0.1, f1: 180 });
  WIN_T.forEach((t, i) => { tone(t, 600 + i * 40, 0.08, { type: "triangle", vol: 0.12 }); click(t + 0.02, 0.1); });
  POP_T.forEach((t) => tone(t, 520, 0.12, { type: "triangle", vol: 0.1, f1: 700 }));
  CAL_T.forEach((t) => { for (let i = 0; i < 5; i++) click(t - 0.4 + i * 0.07, 0.1); tone(t, 880, 0.1, { vol: 0.08 }); });
  whoosh(24.15, 1.2, 0.35);
  NOTIF_T.forEach((t, i) => ping(t, [1568, 1760, 1318, 2093][i % 4], 0.08, ((i * 37) % 10) / 10 - 0.5));
  [24.75, 26.25, 27.75].forEach((t) => noise(t, 0.25, { type: "highpass", f0: 2000, f1: 5000, vol: 0.12 }));
  noise(32.8, 2.0, { f0: 1200, f1: 8000, q: 2, vol: 0.07, a: 0.4 });
  tone(32.8, 880, 2.0, { vol: 0.04, f1: 1760, a: 0.3 });
  whoosh(36.9, 0.6, 0.2);
  tone(37.5, 659.25, 0.5, { type: "triangle", vol: 0.15 }); tone(37.75, 783.99, 0.5, { type: "triangle", vol: 0.15 });
  whoosh(37.95, 0.45, 0.18);
  for (let i = 0; i < 11; i++) click(39.45 + i * 0.045, 0.06);
  [41.65, 41.93, 42.21].forEach((t, i) => { tone(t, [784, 988, 1175][i], 0.18, { vol: 0.1 }); click(t, 0.08); });
  whoosh(43.4, 1.0, 0.32);
  CH.forEach((c, i) => {
    whoosh(c.b - 0.4, 0.55, 0.26);                       // zoom-through
    c.shots.slice(1).forEach(([, at]) => whoosh(at - 0.15, 0.4, 0.12));
    c.clicks.forEach((ck) => click(ck, 0.26));
    c.rings.forEach(([a]) => tone(a, 1318, 0.25, { vol: 0.06 }));
    tone(c.a + 0.75, 330, 0.18, { type: "triangle", vol: 0.08 });                 // coret masalah
    whoosh(c.a + 1.5, 0.5, 0.12);                        // judul terbang
  });
  noise(79.3, 2.9, { f0: 500, f1: 5000, q: 1, vol: 0.07, a: 1.2 });
  baEls.forEach((e, i) => { tone(e.T + 0.2, [523.25, 587.33, 659.25, 783.99, 880][i], 0.6, { vol: 0.09, type: "triangle" }); click(e.T + 0.2, 0.06); });
  [85.1, 85.94].forEach((t) => whoosh(t - 0.1, 0.4, 0.1));

  /* ---------- VOICE OVER + ducking musik ---------- */
  const duck = musicBus.gain; duck.setValueAtTime(1, 0);
  for (const [id, b64] of Object.entries(voB64)) {
    const at = VO_T[id]; if (at === undefined) continue;
    const bin = atob(b64); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const buf = await ctx.decodeAudioData(u8.buffer);
    const s = ctx.createBufferSource(); s.buffer = buf;
    const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 85;
    const pres = ctx.createBiquadFilter(); pres.type = "peaking"; pres.frequency.value = 3200; pres.gain.value = 3; pres.Q.value = 0.8;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 3.5; comp.attack.value = 0.005; comp.release.value = 0.15;
    s.connect(hp); hp.connect(pres); pres.connect(comp); comp.connect(voBus);
    const vs = ctx.createGain(); vs.gain.value = 0.12; comp.connect(vs); vs.connect(verb);
    s.start(at);
    duck.setTargetAtTime(0.38, Math.max(0, at - 0.15), 0.06);
    duck.setTargetAtTime(1, at + buf.duration + 0.05, 0.25);
  }
  return await ctx.startRendering();
}
