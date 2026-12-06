/* =====================================================================
   SCENE 04/05 — DEMO ASLI, FULL-SCREEN (screenshot nyata akun demo)
   App memenuhi layar 1920×1080; kamera zoom/pan langsung di UI,
   judul tiap bab muncul besar di tengah lalu "terbang" jadi caption.
   ===================================================================== */
const s5 = div(stage, {}, "", "scene");
const KF = 1920 / 2880;
const shotWrap = div(s5, { position: "absolute", inset: "0", perspective: "2200px", perspectiveOrigin: "50% 30%" });
const shotLayer = div(shotWrap, { position: "absolute", inset: "0", transformOrigin: "50% 50%", overflow: "hidden" });
const IMGS = {};
["tugas", "tugas-detail", "dashboard", "notif", "myfile", "upload", "jadwal", "jadwal-grid", "jadwal-detail", "landing", "focus", "wrapped"].forEach((n) => {
  const im = el("img", { position: "absolute", left: "0", top: "0", width: "2880px", height: "1620px", transformOrigin: "0 0", opacity: 0, willChange: "transform,opacity" }, "", shotLayer);
  im.src = `assets/app-dark/${n}.png`;
  IMGS[n] = im;
});
const uiLayer = div(shotLayer, { position: "absolute", inset: "0", pointerEvents: "none" });
const ring = div(uiLayer, { position: "absolute", border: `4px solid ${C.glow}`, borderRadius: "22px", boxShadow: `0 0 0 10px rgba(56,189,248,.14), 0 0 60px rgba(56,189,248,.5)`, opacity: 0 });
const ringLabel = div(uiLayer, { position: "absolute", padding: "12px 22px", borderRadius: "999px", background: C.cobalt, color: "#fff", fontWeight: "700", fontSize: "26px", whiteSpace: "nowrap", boxShadow: "0 14px 40px rgba(37,99,235,.55)", opacity: 0 });
const ripple = div(uiLayer, { position: "absolute", width: "120px", height: "120px", marginLeft: "-60px", marginTop: "-60px", borderRadius: "50%", border: `4px solid ${C.glow}`, opacity: 0 });
const cursor = div(uiLayer, { position: "absolute", left: "0", top: "0", width: "50px", height: "50px", filter: "drop-shadow(0 8px 14px rgba(0,0,0,.55))" }, `<svg width="50" height="50" viewBox="0 0 24 24"><path d="M3 2l7 19 2.5-7.5L20 11z" fill="#fff" stroke="#0B1530" stroke-width="1.2" stroke-linejoin="round"/></svg>`);
const shotSheen = div(shotLayer, { position: "absolute", inset: "0", pointerEvents: "none", background: "linear-gradient(110deg, transparent 38%, rgba(147,197,253,.10) 50%, transparent 62%)", backgroundSize: "320% 100%" });
// lapisan teks di atas app
const introDim = div(s5, { position: "absolute", inset: "0", background: "radial-gradient(ellipse at 50% 45%, rgba(4,7,17,.55), rgba(4,7,17,.88))", opacity: 0 });
const capScrim = div(s5, { position: "absolute", inset: "0", pointerEvents: "none", background: "radial-gradient(1250px 640px at 0% 100%, rgba(4,7,17,.95), rgba(4,7,17,.7) 42%, transparent 74%), linear-gradient(180deg, rgba(4,7,17,.7), transparent 170px)", opacity: 0 });
const capPanel = div(s5, { position: "absolute", left: "70px", top: "600px", width: "760px", height: "420px", borderRadius: "30px", background: "rgba(10,17,36,.72)", border: "1px solid rgba(148,180,255,.18)", boxShadow: "0 30px 80px rgba(2,6,23,.6), inset 0 1px 0 rgba(255,255,255,.06)", backdropFilter: "blur(20px)", opacity: 0 });
const demoTop = div(s5, { position: "absolute", left: "70px", top: "52px", display: "flex", alignItems: "center", gap: "14px" }, `${logoSvg(38, "D")}<span style="font-size:28px">${wordmark(28)}</span><span class="mono" style="margin-left:14px;font-size:16px;color:${C.body};letter-spacing:.16em">PRODUCT DEMO</span>`);
const navBar = div(s5, { position: "absolute", right: "70px", top: "60px", display: "flex", gap: "10px", alignItems: "center" });
const flashBlue = div(s5, { position: "absolute", inset: "0", background: "radial-gradient(circle at 50% 50%, rgba(191,219,254,.9), rgba(56,189,248,.35) 40%, transparent 75%)", opacity: 0, pointerEvents: "none" });

const CH = [
  { a: 44.0, b: 51.0, n: "01", prob: "Notes everywhere", title: "Tasks,", accent: "organized.", nav: "Tugas",
    benefit: "Tugas, subtugas, progres, dan deadline dalam satu daftar — langsung tahu harus mulai dari mana.", chips: ["Subtugas", "Progres %", "Kesulitan", "Lampiran"],
    shots: [["tugas", 44.0], ["tugas-detail", 47.15]],
    view: [[44.0, 1440, 810, 1], [45.6, 1440, 810, 1.08], [46.5, 1150, 1250, 1.6], [47.15, 1150, 1250, 1.6], [47.16, 2342, 820, 1.4], [48.2, 2342, 1040, 1.85], [51.0, 2342, 1090, 2.0]],
    cursor: [[45.9, 2300, 560], [46.5, 880, 1392], [46.9, 880, 1392], [48.0, 2150, 1180], [51.0, 2250, 1260]], clicks: [46.9],
    rings: [[46.05, 46.85, 575, 1320, 2840, 1460, "Deadline terdekat di atas"], [48.3, 50.6, 1860, 800, 2840, 1290, "Progres otomatis dari subtugas"]] },
  { a: 51.0, b: 57.5, n: "02", prob: "Missed deadlines", title: "Deadlines,", accent: "on track.", nav: "Deadline",
    benefit: "Dashboard merangkum tugas aktif, terlambat, dan deadline 7 hari. Pengingat H-3 & H-1 masuk ke lonceng notifikasi.", chips: ["Dashboard", "Pengingat H-3 / H-1", "Notifikasi"],
    shots: [["dashboard", 51.0], ["notif", 54.3]],
    view: [[51.0, 1440, 810, 1], [52.6, 1440, 810, 1.06], [53.3, 1705, 1180, 1.5], [53.9, 1705, 1180, 1.55], [54.3, 2100, 700, 1.35], [55.2, 2440, 640, 1.85], [57.5, 2440, 660, 1.95]],
    cursor: [[52.9, 1600, 700], [53.3, 1230, 1260], [53.9, 2685, 82], [54.15, 2685, 82], [55.4, 2300, 760], [57.5, 2360, 800]], clicks: [54.15],
    rings: [[53.1, 53.9, 580, 1135, 2835, 1420, "1 terlambat · 5 deadline minggu ini"], [55.3, 57.1, 2045, 372, 2840, 1004, "Pengingat otomatis"]] },
  { a: 57.5, b: 64.0, n: "03", prob: "Files scattered", title: "Files,", accent: "in order.", nav: "My File",
    benefit: "Upload sekali, tandai matkul & tipe dokumen. Lampiran tugas ikut masuk dan bisa tersalin ke folder Academic Tracker di Google Drive.", chips: ["Tag matkul", "Lampiran tugas", "Google Drive"],
    shots: [["myfile", 57.5], ["upload", 60.75]],
    view: [[57.5, 1440, 810, 1], [59.1, 1440, 810, 1.06], [59.8, 1180, 1020, 1.45], [60.3, 2250, 600, 1.2], [60.75, 2250, 600, 1.2], [60.76, 2342, 900, 1.45], [61.7, 2342, 1060, 1.85], [64.0, 2342, 1110, 1.95]],
    cursor: [[59.4, 1700, 700], [59.9, 900, 1060], [60.35, 2706, 293], [60.6, 2706, 293], [61.9, 1985, 882], [62.9, 1950, 1235], [64.0, 2000, 1260]], clicks: [60.6, 61.95],
    rings: [[59.75, 60.3, 605, 790, 1660, 1480, "Folder Drive per semester & matkul"], [62.0, 63.7, 1865, 770, 2830, 1460, "Tag matkul & tipe dokumen"]] },
  { a: 64.0, b: 71.0, n: "04", prob: "Nothing connected", title: "Schedule,", accent: "in sync.", nav: "Jadwal",
    benefit: "Grid mingguan dengan deteksi bentrok dan pengingat sebelum kelas. Sinkron ke Google Calendar atau ekspor .ics.", chips: ["Deteksi bentrok", "Google Calendar", "Ekspor .ics"],
    shots: [["jadwal", 64.0], ["jadwal-grid", 66.1], ["jadwal-detail", 68.5]],
    view: [[64.0, 1440, 810, 1], [65.5, 1440, 810, 1.05], [66.1, 2250, 460, 1.5], [66.11, 1700, 760, 1.05], [66.9, 2280, 420, 1.45], [67.8, 2050, 520, 1.35], [68.5, 2050, 520, 1.35], [68.51, 2342, 820, 1.45], [69.4, 2400, 1000, 1.85], [71.0, 2400, 1010, 1.95]],
    cursor: [[65.7, 1700, 800], [66.3, 2200, 650], [67.1, 2610, 300], [68.1, 1761, 525], [68.4, 1761, 525], [69.6, 2465, 1012], [71.0, 2440, 1040]], clicks: [68.4],
    rings: [[66.95, 67.9, 2400, 175, 2810, 490, "Bentrok terdeteksi"], [69.5, 70.7, 2003, 924, 2812, 1100, "Sinkron Google Calendar"]] },
  { a: 71.0, b: 78.0, n: "05", prob: "Complex setup", title: "Ready,", accent: "from day one.", nav: "Siap pakai",
    benefit: "Masuk dengan SSO UI — tanpa membangun database atau template sendiri. Plus Focus Timer dan Semester Wrapped.", chips: ["Masuk SSO UI", "Focus Timer", "Semester Wrapped"],
    shots: [["landing", 71.0], ["focus", 74.2], ["wrapped", 76.2]],
    view: [[71.0, 1440, 810, 1], [72.6, 1440, 810, 1.08], [73.4, 1240, 1300, 1.7], [74.2, 1240, 1380, 1.95], [74.21, 1440, 810, 1.0], [75.1, 1350, 1100, 1.35], [76.2, 1380, 1120, 1.4], [76.21, 1440, 810, 1.0], [78.0, 1000, 960, 1.3]],
    cursor: [[72.9, 1900, 900], [73.6, 1240, 1425], [74.2, 1240, 1425]], clicks: [],
    rings: [[73.3, 74.15, 965, 1372, 1500, 1478, "Tanpa password baru"]] },
];
CH.forEach((c, i) => {
  const g = div(s5, { position: "absolute", inset: "0", pointerEvents: "none" });
  c.eyebrow = div(g, { position: "absolute", left: "0", right: "0", top: "300px", textAlign: "center", fontSize: "24px", letterSpacing: ".3em", color: C.glow, fontWeight: "600" }, `<span class="mono">${c.n} / 05</span>`);
  c.probEl = div(g, { position: "absolute", left: "50%", top: "350px", transform: "translateX(-50%)", display: "inline-flex", alignItems: "center", gap: "12px", padding: "12px 26px", borderRadius: "999px", background: "rgba(225,29,72,.16)", border: "1px solid rgba(251,113,133,.45)", color: C.roseL, fontSize: "30px", fontWeight: "600", whiteSpace: "nowrap" }, `${ic.x}<span>${c.prob}</span>`);
  c.strike = div(c.probEl, { position: "absolute", left: "58px", right: "24px", top: "50%", height: "3px", background: C.roseL, transformOrigin: "0 50%", transform: "scaleX(0)" });
  c.titleEl = words(g, `${c.title} <span class="serif grad" style="font-size:1.1em;padding-right:.08em">${c.accent}</span>`, { position: "absolute", left: "112px", top: "668px", fontSize: "78px", fontWeight: "800", letterSpacing: "-0.04em", lineHeight: "1", color: C.strong, whiteSpace: "nowrap", transformOrigin: "0 0" });
  c.capEye = div(g, { position: "absolute", left: "112px", top: "632px", fontSize: "17px", letterSpacing: ".22em", color: C.glow, fontWeight: "600" }, `<span class="mono">${c.n} / 05</span> · ${c.nav.toUpperCase()}`);
  c.benEl = div(g, { position: "absolute", left: "112px", top: "770px", width: "680px", fontSize: "25px", lineHeight: "1.5", color: "#C3CCE3", fontWeight: "500" }, c.benefit);
  const chipRow = div(g, { position: "absolute", left: "112px", top: "900px", width: "700px", display: "flex", flexWrap: "wrap" });
  c.chipEls = c.chips.map((t) => el("span", { display: "inline-flex", alignItems: "center", gap: "8px", padding: "9px 16px", borderRadius: "999px", border: "1px solid rgba(96,165,250,.4)", background: "rgba(37,99,235,.2)", color: C.sky, fontSize: "18px", fontWeight: "600", margin: "0 10px 10px 0" }, `${ic.check}${t}`, chipRow));
  c.g = g;
  c.viewT = track(c.view);
  c.curT = track(c.cursor, EASE);
  const pill = div(navBar, { display: "flex", alignItems: "center", gap: "8px", padding: "8px 14px", borderRadius: "999px", fontSize: "16px", fontWeight: "600", border: "1px solid rgba(148,180,255,.16)", background: "rgba(10,17,36,.6)", color: C.body }, `<span class="mono" style="color:${C.subtle}">${c.n}</span>${c.nav}`);
  c.pill = pill;
});
