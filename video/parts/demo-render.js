  /* --- SCENE 05 demo (full-screen) --- */
  const s5On = t >= 43.5 && t < 78.7;
  show(s5, s5On);
  if (s5On) {
    const enter = E(t, 43.5, 1.2);
    const exit = E(t, 77.75, 0.75, EIN);
    s5.style.opacity = Math.min(P(t, 43.5, 43.8), 1 - exit * 0.999);
    const ci = CH.findIndex((c) => t < c.b);
    const c = CH[ci < 0 ? CH.length - 1 : ci];
    // transisi zoom-through antar bab (dan keluar ke scene 06)
    let zs = 1, zb = 0, zbright = 1;
    CH.forEach((ch, i) => {
      const bnd = ch.b;
      if (i < CH.length - 1 || true) {
        const pre = P(t, bnd - 0.38, bnd), post = P(t, bnd, bnd + 0.45);
        if (t > bnd - 0.38 && t < bnd) { const k = EIN(pre); zs *= 1 + k * 0.32; zb += k * 22; zbright += k * 0.6; }
        if (i < CH.length - 1 && t >= bnd && t < bnd + 0.45) { const k = 1 - EASE(post); zs *= 1 + k * 0.18; zb += k * 18; zbright += k * 0.4; }
      }
    });
    // masuk dari scene 03: "mendarat" ke dalam app
    const land = enter;
    const beat = groovePulse(T);
    const panelK = E(t, c.a + 1.55, 0.7);        // 0 = intro di tengah, 1 = caption di kiri bawah
    const introK = E(t, c.a + 0.05, 0.45) * (1 - panelK);
    shotWrap.style.transform = `translateY(${(1 - land) * 260}px) rotateX(${(1 - land) * 38}deg) scale(${lerp(0.72, 1, land)})`;
    shotLayer.style.transform = `scale(${zs * (1 + beat * 0.006)})`;
    const blurAmt = zb + introK * 9 + (1 - land) * 6;
    shotLayer.style.filter = `${blurAmt > 0.1 ? `blur(${blurAmt}px)` : ""} brightness(${zbright * (1 - introK * 0.15)})`.trim() || "none";
    shotSheen.style.backgroundPosition = `${(1 - E(t, c.a + 1.6, 1.4)) * 140 + 100}% 0`;
    fx(flashBlue, { o: CH.reduce((m, ch) => Math.max(m, (t > ch.b - 0.1 && t < ch.b + 0.35) ? 0.55 * (1 - P(t, ch.b - 0.1, ch.b + 0.35)) : 0), 0) });
    // kamera di dalam screenshot — fokus digeser ke kanan saat caption tampil
    let active = c.shots[0][0];
    c.shots.forEach(([n, at]) => { if (t >= at) active = n; });
    const [cx, cy, z] = c.viewT(t);
    const sc = KF * z;
    const aimX = lerp(960, 1220, panelK), aimY = lerp(540, 470, panelK);
    const tx = clamp(aimX - cx * sc, 1920 - 2880 * sc, 0), ty = clamp(aimY - cy * sc, 1080 - 1620 * sc, 0);
    Object.entries(IMGS).forEach(([n, im]) => {
      let o = 0;
      CH.forEach((ch) => ch.shots.forEach(([sn, at], j) => {
        if (sn !== n) return;
        const end = j < ch.shots.length - 1 ? ch.shots[j + 1][1] : ch.b;
        const fin = j === 0 ? 1 : E(t, at, 0.3);
        const fout = t >= end ? (j < ch.shots.length - 1 ? 1 - E(t, end, 0.3) : 0) : 1;
        if (t >= at - 0.001 && (t < end + 0.35)) o = Math.max(o, fin * fout);
      }));
      im.style.display = o > 0.001 ? "block" : "none";
      im.style.opacity = o;
      im.style.transform = `translate(${tx}px, ${ty}px) scale(${sc})`;
    });
    const toS = (sx, sy) => [sx * sc + tx, sy * sc + ty];
    // kursor + klik
    const [ux, uy] = c.curT(t);
    const [px, py] = toS(ux, uy);
    const c0 = c.cursor[0][0], c1 = c.cursor[c.cursor.length - 1][0];
    let press = 0;
    c.clicks.forEach((ck) => { if (t >= ck && t < ck + 0.25) press = Math.sin(P(t, ck, ck + 0.25) * Math.PI); });
    fx(cursor, { o: t > c0 - 0.3 && t < c1 + 0.4 ? Math.min(E(t, c0 - 0.3, 0.3), 1 - E(t, c1, 0.4)) : 0, x: px - 9, y: py - 6, s: 1 - press * 0.2 });
    let rp = 0, rpx = 0, rpy = 0;
    c.clicks.forEach((ck) => { if (t >= ck && t < ck + 0.6) { rp = P(t, ck, ck + 0.6); [rpx, rpy] = toS(...c.curT(ck)); } });
    ripple.style.left = rpx + "px"; ripple.style.top = rpy + "px";
    fx(ripple, { o: rp > 0 ? 1 - rp : 0, s: 0.3 + rp * 1.5 });
    // sorotan
    let rgOn = false;
    c.rings.forEach(([a, b, x1, y1, x2, y2, label]) => {
      if (t < a || t > b + 0.3) return;
      rgOn = true;
      const k = E(t, a, 0.45, BACK) * (1 - E(t, b, 0.3));
      const [p1x, p1y] = toS(x1, y1), [p2x, p2y] = toS(x2, y2);
      const pad = (1 - k) * 40;
      S(ring, { left: p1x - pad + "px", top: p1y - pad + "px", width: p2x - p1x + pad * 2 + "px", height: p2y - p1y + pad * 2 + "px" });
      ring.style.opacity = clamp(k);
      ringLabel.textContent = label;
      const ly = p1y - 72 < 120 ? p2y + 18 : p1y - 72;
      S(ringLabel, { left: clamp(p1x, 860, 1920 - 40 - label.length * 14) + "px", top: ly + "px" });
      fx(ringLabel, { o: clamp(k), y: (1 - clamp(k)) * 14 });
    });
    if (!rgOn) { ring.style.opacity = 0; ringLabel.style.opacity = 0; }
    // teks bab: intro besar di tengah → caption kiri bawah
    capScrim.style.opacity = Math.max(...CH.map((ch) => (t > ch.a && t < ch.b + 0.2) ? E(t, ch.a + 1.5, 0.6) * (1 - E(t, ch.b - 0.4, 0.4)) : 0));
    introDim.style.opacity = Math.max(...CH.map((ch) => (t > ch.a - 0.05 && t < ch.b) ? E(t, ch.a, 0.35) * (1 - E(t, ch.a + 1.5, 0.6)) : 0));
    const pk = Math.max(...CH.map((ch) => (t > ch.a && t < ch.b + 0.2) ? E(t, ch.a + 1.6, 0.6, BACK) * (1 - E(t, ch.b - 0.4, 0.4, EIN)) : 0));
    fx(capPanel, { o: clamp(pk), y: (1 - clamp(pk)) * 40, s: 0.96 + 0.04 * clamp(pk) });
    CH.forEach((ch) => {
      const on = t > ch.a - 0.1 && t < ch.b + 0.1;
      ch.g.style.display = on ? "block" : "none";
      if (!on) return;
      const out = ch.b - 0.42;
      const o = 1 - E(t, out, 0.38, EIN);
      const pkk = E(t, ch.a + 1.55, 0.7);
      const introOut = 1 - E(t, ch.a + 1.35, 0.35);
      fx(ch.eyebrow, { o: E(t, ch.a + 0.05, 0.4) * introOut, y: (1 - E(t, ch.a, 0.5)) * 20, b: (1 - E(t, ch.a, 0.4)) * 6 });
      const pin = E(t, ch.a + 0.15, 0.45, BACK);
      ch.probEl.style.opacity = P(t, ch.a + 0.15, ch.a + 0.3) * introOut;
      ch.probEl.style.transform = `translateX(-50%) translateY(${(1 - pin) * 24 - (1 - introOut) * 20}px) scale(${0.85 + 0.15 * pin})`;
      ch.strike.style.transform = `scaleX(${E(t, ch.a + 0.75, 0.35)})`;
      // judul: dari tengah (besar) ke kiri bawah
      const big = 1.45;
      const ix = 960 - (ch.tw * big) / 2 - 112, iy = 470 - (ch.th * big) / 2 - 668;
      ch.titleEl.style.transform = `translate(${lerp(ix, 0, pkk)}px, ${lerp(iy, 0, pkk) + (1 - o) * 30}px) scale(${lerp(big, 1, pkk)})`;
      revealWords(ch.titleEl, t, ch.a + 0.4, 0.12, 0.55, out);
      fx(ch.capEye, { o: E(t, ch.a + 1.9, 0.4) * o, x: (1 - E(t, ch.a + 1.9, 0.5)) * -14 });
      fx(ch.benEl, { o: E(t, ch.a + 2.0, 0.55) * o, y: (1 - E(t, ch.a + 2.0, 0.6)) * 20, b: (1 - E(t, ch.a + 2.0, 0.5)) * 6 });
      ch.chipEls.forEach((ce, j) => { const k = E(t, ch.a + 2.3 + j * 0.13, 0.45, BACK); fx(ce, { o: P(t, ch.a + 2.3 + j * 0.13, ch.a + 2.45 + j * 0.13) * o, s: 0.6 + 0.4 * k, y: (1 - k) * 10 }); });
    });
    const topK = E(t, 44.6, 0.6) * (1 - exit);
    fx(demoTop, { o: topK, y: (1 - topK) * -20 });
    fx(navBar, { o: topK, y: (1 - topK) * -20 });
    CH.forEach((ch) => {
      const act = t >= ch.a && t < ch.b;
      S(ch.pill, { background: act ? C.cobalt : "rgba(10,17,36,.6)", color: act ? "#fff" : C.body, borderColor: act ? "rgba(147,197,253,.6)" : "rgba(148,180,255,.16)", boxShadow: act ? "0 8px 24px rgba(37,99,235,.5)" : "none" });
    });
  }
